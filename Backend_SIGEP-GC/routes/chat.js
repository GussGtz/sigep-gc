const express = require('express')
const crypto  = require('crypto')
const multer  = require('multer')
const router  = express.Router()
const pool    = require('../config/db.js')
const { verifyToken } = require('../middlewares/authMiddleware.js')

/* ════════════════════════════════════════════════════════════════════════
   Archivos del chat (fotos, videos, GIFs, notas de voz y documentos)
   Se guardan en la tabla chat_archivos (BYTEA). Se sirven con URLs firmadas
   (HMAC con JWT_SECRET) para que <img>/<video> funcionen sin cabecera
   Authorization y nadie pueda adivinar archivos ajenos.
   ════════════════════════════════════════════════════════════════════════ */

const MB = 1024 * 1024
const LIMITES = {           // tamaño máximo por tipo
  imagen:    10 * MB,
  gif:       15 * MB,
  video:     25 * MB,
  audio:     10 * MB,
  documento: 20 * MB,
}
const MAX_UPLOAD = Math.max(...Object.values(LIMITES))

// Tipos que el navegador puede mostrar en línea sin riesgo (el resto se descarga)
const INLINE_SEGURO = /^(image\/(jpeg|png|webp|gif|avif)|video\/(mp4|webm|quicktime|ogg)|audio\/.+|application\/pdf)$/i

const upload = multer({
  storage: multer.memoryStorage(),
  limits:  { fileSize: MAX_UPLOAD, files: 2 },
})

function tipoDesdeMime(mime = '') {
  if (mime === 'image/gif') return 'gif'
  if (/^image\/(jpeg|png|webp|avif|heic|heif)$/i.test(mime)) return 'imagen'
  if (mime.startsWith('video/')) return 'video'
  if (mime.startsWith('audio/')) return 'audio'
  return 'documento'
}

// ── URLs firmadas ──────────────────────────────────────────────────────────
const DIA = 86400
function firma(id, exp, variante) {
  return crypto.createHmac('sha256', process.env.JWT_SECRET || 'dev')
    .update(`${id}.${exp}.${variante}`).digest('base64url').slice(0, 27)
}
function urlFirmada(id, variante = 'o') {
  // Caduca en 7 días; se redondea al día para que el navegador reutilice la caché
  const exp = (Math.floor(Date.now() / 1000 / DIA) + 8) * DIA
  return `/api/chat/archivo/${id}?v=${variante}&e=${exp}&s=${firma(id, exp, variante)}`
}

// Da forma al mensaje para el cliente (agrega URLs firmadas del archivo)
function formatearMensaje(row) {
  const m = { ...row }
  m.tipo = m.tipo || 'texto'
  m.eliminado = !!m.eliminado
  if (m.eliminado) {
    m.mensaje = ''
    m.archivo = null
    delete m.archivo_id
    delete m.meta
    return m
  }
  if (m.archivo_id) {
    const meta = m.meta || {}
    m.archivo = {
      id:        m.archivo_id,
      url:       urlFirmada(m.archivo_id, 'o'),
      thumb_url: meta.tiene_miniatura ? urlFirmada(m.archivo_id, 't') : null,
      nombre:    meta.nombre || null,
      mime:      meta.mime || null,
      tamano:    meta.tamano || null,
      ancho:     meta.ancho || null,
      alto:      meta.alto || null,
      duracion:  meta.duracion || null,
      nota_voz:  !!meta.nota_voz,
    }
  } else if (m.tipo !== 'texto') {
    m.archivo = null // el archivo ya no existe
  }
  delete m.meta
  return m
}

const ETIQUETA_TIPO = {
  imagen: '📷 Foto', gif: '🎞️ GIF', video: '🎥 Video', audio: '🎵 Audio', documento: '📄 Documento',
}
function resumenMensaje(tipo, texto, meta = {}, eliminado = false) {
  if (eliminado) return '🚫 Se eliminó este mensaje'
  if (!tipo || tipo === 'texto') return texto
  if (tipo === 'audio' && meta.nota_voz) return '🎤 Nota de voz'
  const base = ETIQUETA_TIPO[tipo] || 'Archivo'
  if (tipo === 'documento' && meta.nombre) return `📄 ${meta.nombre}`
  return texto ? `${base} · ${texto}` : base
}

// ─── GET /api/chat/contactos ────────────────────────────────────────────────
// Usuarios activos (excepto el propio) con no leídos y último mensaje
router.get('/contactos', verifyToken, async (req, res) => {
  try {
    const { rows } = await pool.query(`
      SELECT
        u.id,
        u.nombre,
        u.email,
        u.role_id,
        u.departamento,
        COALESCE(unread.cnt, 0)::int AS unread_count,
        last_msg.mensaje              AS ultimo_texto,
        last_msg.tipo                 AS ultimo_tipo,
        last_msg.meta                 AS ultimo_meta,
        last_msg.de_usuario_id        AS ultimo_de,
        last_msg.eliminado            AS ultimo_eliminado,
        last_msg.created_at           AS ultimo_at
      FROM usuarios u
      LEFT JOIN (
        SELECT de_usuario_id, COUNT(*) AS cnt
        FROM mensajes_directos
        WHERE para_usuario_id = $1 AND leido = FALSE AND eliminado = FALSE
          AND NOT EXISTS (SELECT 1 FROM chat_ocultos o WHERE o.usuario_id = $1 AND o.mensaje_id = mensajes_directos.id)
        GROUP BY de_usuario_id
      ) unread ON unread.de_usuario_id = u.id
      LEFT JOIN LATERAL (
        SELECT md.mensaje, md.tipo, md.meta, md.de_usuario_id, md.created_at, md.eliminado
        FROM mensajes_directos md
        WHERE ((md.de_usuario_id = u.id AND md.para_usuario_id = $1)
            OR (md.de_usuario_id = $1   AND md.para_usuario_id = u.id))
          AND NOT EXISTS (SELECT 1 FROM chat_ocultos o WHERE o.usuario_id = $1 AND o.mensaje_id = md.id)
        ORDER BY md.created_at DESC
        LIMIT 1
      ) last_msg ON TRUE
      WHERE u.id <> $1 AND u.activo IS NOT FALSE
      ORDER BY last_msg.created_at DESC NULLS LAST, u.nombre
    `, [req.user.id])

    res.json(rows.map(r => {
      const { ultimo_texto, ultimo_tipo, ultimo_meta, ultimo_eliminado, ...rest } = r
      return {
        ...rest,
        ultimo_tipo:    ultimo_tipo || (r.ultimo_at ? 'texto' : null),
        ultimo_mensaje: r.ultimo_at ? resumenMensaje(ultimo_tipo, ultimo_texto, ultimo_meta || {}, ultimo_eliminado) : null,
      }
    }))
  } catch (err) {
    console.error('[ERROR chat/contactos]', err.message)
    res.status(500).json({ message: 'Error al obtener contactos' })
  }
})

// ─── GET /api/chat/conversacion/:userId ─────────────────────────────────────
// Últimos 300 mensajes entre el usuario actual y userId, en orden cronológico
router.get('/conversacion/:userId', verifyToken, async (req, res) => {
  const otroId = parseInt(req.params.userId)
  if (isNaN(otroId)) return res.status(400).json({ message: 'userId inválido' })

  try {
    const { rows } = await pool.query(`
      SELECT * FROM (
        SELECT
          m.id, m.de_usuario_id, m.para_usuario_id, m.mensaje, m.leido, m.created_at,
          m.tipo, m.archivo_id, m.meta, m.eliminado,
          u.nombre AS de_nombre, u.role_id AS de_role_id
        FROM mensajes_directos m
        JOIN usuarios u ON u.id = m.de_usuario_id
        WHERE ((m.de_usuario_id = $1 AND m.para_usuario_id = $2)
            OR (m.de_usuario_id = $2 AND m.para_usuario_id = $1))
          AND NOT EXISTS (SELECT 1 FROM chat_ocultos o WHERE o.usuario_id = $1 AND o.mensaje_id = m.id)
        ORDER BY m.created_at DESC
        LIMIT 300
      ) t
      ORDER BY created_at ASC
    `, [req.user.id, otroId])

    res.json(rows.map(formatearMensaje))
  } catch (err) {
    console.error('[ERROR chat/conversacion]', err.message)
    res.status(500).json({ message: 'Error al obtener conversación' })
  }
})

// ─── GET /api/chat/media/:userId?tipo=multimedia|documentos|enlaces ─────────
// Todo lo compartido en la conversación (como "Multimedia, enlaces y docs")
router.get('/media/:userId', verifyToken, async (req, res) => {
  const otroId = parseInt(req.params.userId)
  if (isNaN(otroId)) return res.status(400).json({ message: 'userId inválido' })
  const filtro = req.query.tipo || 'multimedia'

  const condicion = {
    multimedia: `m.tipo IN ('imagen','gif','video')`,
    documentos: `(m.tipo = 'documento' OR (m.tipo = 'audio' AND COALESCE((m.meta->>'nota_voz')::boolean, false) = false))`,
    enlaces:    `m.mensaje ~* 'https?://'`,
  }[filtro]
  if (!condicion) return res.status(400).json({ message: 'tipo inválido' })

  try {
    const { rows } = await pool.query(`
      SELECT m.id, m.de_usuario_id, m.para_usuario_id, m.mensaje, m.created_at,
             m.tipo, m.archivo_id, m.meta, u.nombre AS de_nombre
      FROM mensajes_directos m
      JOIN usuarios u ON u.id = m.de_usuario_id
      WHERE ((m.de_usuario_id = $1 AND m.para_usuario_id = $2)
          OR (m.de_usuario_id = $2 AND m.para_usuario_id = $1))
        AND ${condicion}
        AND m.eliminado = FALSE
        AND NOT EXISTS (SELECT 1 FROM chat_ocultos o WHERE o.usuario_id = $1 AND o.mensaje_id = m.id)
        AND (m.tipo = 'texto' OR m.archivo_id IS NOT NULL OR $3 = 'enlaces')
      ORDER BY m.created_at DESC
      LIMIT 500
    `, [req.user.id, otroId, filtro])

    res.json(rows.map(formatearMensaje))
  } catch (err) {
    console.error('[ERROR chat/media]', err.message)
    res.status(500).json({ message: 'Error al obtener archivos' })
  }
})

// ─── POST /api/chat/archivo ──────────────────────────────────────────────────
// multipart: archivo (obligatorio), miniatura (opcional, JPEG),
//            para_usuario_id, mensaje (pie de foto), ancho, alto, duracion,
//            nota_voz, client_id (para reconciliar el envío optimista)
router.post('/archivo', verifyToken, (req, res, next) => {
  upload.fields([{ name: 'archivo', maxCount: 1 }, { name: 'miniatura', maxCount: 1 }])(req, res, (err) => {
    if (err?.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({ message: `El archivo supera el máximo de ${MAX_UPLOAD / MB} MB.` })
    }
    if (err) return res.status(400).json({ message: 'No se pudo leer el archivo.' })
    next()
  })
}, async (req, res) => {
  const archivo   = req.files?.archivo?.[0]
  const miniatura = req.files?.miniatura?.[0]
  const paraId    = parseInt(req.body.para_usuario_id)
  const caption   = String(req.body.mensaje || '').trim().slice(0, 4000)
  const clientId  = req.body.client_id ? String(req.body.client_id).slice(0, 64) : null

  if (!archivo)                         return res.status(400).json({ message: 'Falta el archivo.' })
  if (isNaN(paraId) || paraId === req.user.id) return res.status(400).json({ message: 'Destinatario inválido.' })

  const mime     = (archivo.mimetype || 'application/octet-stream').toLowerCase()
  const notaVoz  = req.body.nota_voz === '1' || req.body.nota_voz === 'true'
  const tipo     = notaVoz ? 'audio' : tipoDesdeMime(mime)
  if (archivo.size > LIMITES[tipo]) {
    return res.status(413).json({ message: `Este tipo de archivo admite hasta ${LIMITES[tipo] / MB} MB.` })
  }

  const num = (v) => { const n = parseFloat(v); return Number.isFinite(n) && n > 0 ? n : null }
  const nombre = (Buffer.from(archivo.originalname || 'archivo', 'latin1').toString('utf8') || 'archivo').slice(0, 200)
  const meta = {
    nombre, mime, tamano: archivo.size,
    ancho: num(req.body.ancho), alto: num(req.body.alto), duracion: num(req.body.duracion),
    nota_voz: notaVoz || undefined,
    tiene_miniatura: !!miniatura || undefined,
  }

  const client = await pool.connect()
  try {
    const { rows: destino } = await client.query(
      'SELECT id FROM usuarios WHERE id = $1 AND activo IS NOT FALSE', [paraId])
    if (!destino.length) return res.status(404).json({ message: 'El destinatario no existe.' })

    await client.query('BEGIN')
    const { rows: [arch] } = await client.query(
      `INSERT INTO chat_archivos (subido_por, mime, nombre, tamano, datos, miniatura)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
      [req.user.id, mime, nombre, archivo.size, archivo.buffer, miniatura ? miniatura.buffer : null])
    const { rows: [msg] } = await client.query(
      `INSERT INTO mensajes_directos (de_usuario_id, para_usuario_id, mensaje, tipo, archivo_id, meta)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING id, created_at, leido`,
      [req.user.id, paraId, caption, tipo, arch.id, meta])
    await client.query('COMMIT')

    const mensaje = formatearMensaje({
      id: msg.id, de_usuario_id: req.user.id, para_usuario_id: paraId, mensaje: caption,
      leido: msg.leido, created_at: msg.created_at, tipo, archivo_id: arch.id, meta,
      de_nombre: req.user.nombre, de_role_id: req.user.role_id,
    })

    // Tiempo real: al receptor y a los demás dispositivos del emisor
    global.sendToUser?.(paraId,      { type: 'chat_message', ...mensaje })
    global.sendToUser?.(req.user.id, { type: 'chat_sent', ...mensaje, client_id: clientId })

    global.sendPushToUser?.(paraId, {
      title: req.user.nombre,
      body:  resumenMensaje(tipo, caption, meta),
      url:   '/chat',
      tag:   `chat-${req.user.id}`,
    })

    res.status(201).json({ ...mensaje, client_id: clientId })
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {})
    console.error('[ERROR chat/archivo]', err.message)
    res.status(500).json({ message: 'No se pudo enviar el archivo.' })
  } finally {
    client.release()
  }
})

// ─── GET /api/chat/archivo/:id?v=o|t&e=&s= ──────────────────────────────────
// Sirve el archivo (o su miniatura) con soporte de Range para video/audio
router.get('/archivo/:id', async (req, res) => {
  const id       = parseInt(req.params.id)
  const variante = req.query.v === 't' ? 't' : 'o'
  const exp      = parseInt(req.query.e)
  const sig      = String(req.query.s || '')

  const esperado = firma(id, exp, variante)
  const valido = Number.isFinite(id) && Number.isFinite(exp) && exp * 1000 > Date.now()
    && sig.length === esperado.length
    && crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(esperado))
  if (!valido) return res.status(403).json({ message: 'Enlace no válido o vencido.' })

  try {
    const columna = variante === 't' ? 'miniatura' : 'datos'
    const { rows } = await pool.query(
      `SELECT mime, nombre, ${columna} AS datos FROM chat_archivos WHERE id = $1`, [id])
    if (!rows.length || !rows[0].datos) return res.status(404).json({ message: 'Archivo no encontrado.' })

    const { datos } = rows[0]
    const mime   = variante === 't' ? 'image/jpeg' : rows[0].mime
    const total  = datos.length
    const etag   = `"${id}-${variante}-${total}"`

    res.setHeader('Content-Type', mime)
    res.setHeader('Cache-Control', 'private, max-age=604800, immutable')
    res.setHeader('ETag', etag)
    res.setHeader('Accept-Ranges', 'bytes')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    // Aísla cualquier contenido servido (el visor de PDF de Chrome no admite sandbox)
    if (mime !== 'application/pdf') res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox")
    const disposicion = req.query.dl === '1' || !INLINE_SEGURO.test(mime) ? 'attachment' : 'inline'
    res.setHeader('Content-Disposition',
      `${disposicion}; filename*=UTF-8''${encodeURIComponent(rows[0].nombre || 'archivo')}`)

    if (req.headers['if-none-match'] === etag) return res.status(304).end()

    // Range (necesario para reproducir/adelantar video en Safari/iOS)
    const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '')
    if (range) {
      let inicio = range[1] === '' ? total - parseInt(range[2]) : parseInt(range[1])
      let fin    = range[1] !== '' && range[2] !== '' ? parseInt(range[2]) : total - 1
      if (isNaN(inicio) || inicio < 0) inicio = 0
      if (fin >= total) fin = total - 1
      if (inicio > fin) {
        res.setHeader('Content-Range', `bytes */${total}`)
        return res.status(416).end()
      }
      res.status(206)
      res.setHeader('Content-Range', `bytes ${inicio}-${fin}/${total}`)
      res.setHeader('Content-Length', fin - inicio + 1)
      return res.end(datos.subarray(inicio, fin + 1))
    }

    res.setHeader('Content-Length', total)
    res.end(datos)
  } catch (err) {
    console.error('[ERROR chat/archivo GET]', err.message)
    res.status(500).json({ message: 'Error al obtener el archivo.' })
  }
})

// ─── DELETE /api/chat/mensaje/:id?para=todos|mi ──────────────────────────────
//  · para=todos → solo el autor y dentro del primer minuto (como WhatsApp).
//                 Ambos ven "Se eliminó este mensaje" y se borra el archivo.
//  · para=mi    → cualquier participante, en cualquier momento; solo se oculta
//                 en su propia vista.
const VENTANA_ELIMINAR_SEG = 60
const MARGEN_RED_SEG       = 5   // tolerancia por latencia de red

router.delete('/mensaje/:id', verifyToken, async (req, res) => {
  const id   = parseInt(req.params.id)
  const para = req.query.para === 'todos' ? 'todos' : 'mi'
  if (isNaN(id)) return res.status(400).json({ message: 'Mensaje inválido' })

  try {
    const { rows } = await pool.query(`
      SELECT id, de_usuario_id, para_usuario_id, archivo_id, eliminado,
             EXTRACT(EPOCH FROM (NOW() - created_at)) AS edad_seg
      FROM mensajes_directos WHERE id = $1
    `, [id])
    const m = rows[0]
    if (!m || (m.de_usuario_id !== req.user.id && m.para_usuario_id !== req.user.id)) {
      return res.status(404).json({ message: 'El mensaje no existe.' })
    }

    if (para === 'mi') {
      await pool.query(
        `INSERT INTO chat_ocultos (usuario_id, mensaje_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
        [req.user.id, id])
      await purgarOcultosPorAmbos('m.id = $1', [id])
      // Sincroniza los demás dispositivos del mismo usuario
      global.sendToUser?.(req.user.id, { type: 'chat_hidden', id })
      return res.json({ ok: true, para })
    }

    // ── Eliminar para todos ──
    if (m.de_usuario_id !== req.user.id) {
      return res.status(403).json({ message: 'Solo puedes eliminar para todos tus propios mensajes.' })
    }
    if (m.eliminado) return res.json({ ok: true, para })
    if (Number(m.edad_seg) > VENTANA_ELIMINAR_SEG + MARGEN_RED_SEG) {
      return res.status(409).json({ message: 'Ya pasó el minuto para eliminar este mensaje para todos. Puedes eliminarlo solo para ti.' })
    }

    await pool.query(`
      UPDATE mensajes_directos
      SET eliminado = TRUE, eliminado_at = NOW(), mensaje = '', archivo_id = NULL, meta = NULL
      WHERE id = $1
    `, [id])
    if (m.archivo_id) await limpiarArchivosHuerfanos([m.archivo_id])

    const evento = { type: 'chat_deleted', id, de_usuario_id: m.de_usuario_id, para_usuario_id: m.para_usuario_id }
    global.sendToUser?.(m.para_usuario_id, evento)
    global.sendToUser?.(m.de_usuario_id, evento)
    res.json({ ok: true, para })
  } catch (err) {
    console.error('[ERROR delete chat/mensaje]', err.message)
    res.status(500).json({ message: 'No se pudo eliminar el mensaje.' })
  }
})

// ─── PATCH /api/chat/leer/:userId ────────────────────────────────────────────
// Marca como leídos los mensajes recibidos de userId y avisa al emisor
router.patch('/leer/:userId', verifyToken, async (req, res) => {
  const otroId = parseInt(req.params.userId)
  if (isNaN(otroId)) return res.status(400).json({ message: 'userId inválido' })

  try {
    const { rowCount } = await pool.query(`
      UPDATE mensajes_directos
      SET leido = TRUE
      WHERE para_usuario_id = $1 AND de_usuario_id = $2 AND leido = FALSE
    `, [req.user.id, otroId])

    // Palomitas azules en tiempo real para quien envió
    if (rowCount > 0) global.sendToUser?.(otroId, { type: 'chat_read', por_usuario_id: req.user.id })
    res.json({ ok: true })
  } catch (err) {
    console.error('[ERROR chat/leer]', err.message)
    res.status(500).json({ message: 'Error al marcar mensajes como leídos' })
  }
})

// Borra archivos que ya no usa ningún mensaje
async function limpiarArchivosHuerfanos(ids) {
  const lista = ids.filter(Boolean)
  if (!lista.length) return
  await pool.query(`
    DELETE FROM chat_archivos a
    WHERE a.id = ANY($1::int[])
      AND NOT EXISTS (SELECT 1 FROM mensajes_directos m WHERE m.archivo_id = a.id)
  `, [lista])
}

// Borra definitivamente los mensajes que ya eliminaron AMBOS participantes
// (o que fueron eliminados para todos y luego ocultados), junto con sus archivos.
async function purgarOcultosPorAmbos(filtroSql, params) {
  const { rows } = await pool.query(`
    DELETE FROM mensajes_directos m
    WHERE ${filtroSql}
      AND EXISTS (SELECT 1 FROM chat_ocultos o WHERE o.mensaje_id = m.id AND o.usuario_id = m.de_usuario_id)
      AND EXISTS (SELECT 1 FROM chat_ocultos o WHERE o.mensaje_id = m.id AND o.usuario_id = m.para_usuario_id)
    RETURNING archivo_id
  `, params)
  await limpiarArchivosHuerfanos(rows.map(r => r.archivo_id))
}

// ─── DELETE /api/chat/conversacion/:userId ───────────────────────────────────
// "Vaciar chat": oculta todos los mensajes SOLO para el usuario actual
// (la otra persona conserva su historial, como en WhatsApp)
router.delete('/conversacion/:userId', verifyToken, async (req, res) => {
  const otroId = parseInt(req.params.userId)
  if (isNaN(otroId)) return res.status(400).json({ message: 'userId inválido' })

  const par = `((m.de_usuario_id = $1 AND m.para_usuario_id = $2) OR (m.de_usuario_id = $2 AND m.para_usuario_id = $1))`
  try {
    const { rowCount } = await pool.query(`
      INSERT INTO chat_ocultos (usuario_id, mensaje_id)
      SELECT $1, m.id FROM mensajes_directos m WHERE ${par}
      ON CONFLICT DO NOTHING
    `, [req.user.id, otroId])
    await purgarOcultosPorAmbos(par, [req.user.id, otroId])

    res.json({ message: `Chat vaciado: ${rowCount} mensaje(s)` })
  } catch (err) {
    console.error('[ERROR delete chat/conversacion]', err.message)
    res.status(500).json({ message: 'Error al vaciar el chat' })
  }
})

// ─── DELETE /api/chat/todas ──────────────────────────────────────────────────
// Vacía todos los chats del usuario actual (solo en su vista)
router.delete('/todas', verifyToken, async (req, res) => {
  const propios = `(m.de_usuario_id = $1 OR m.para_usuario_id = $1)`
  try {
    const { rowCount } = await pool.query(`
      INSERT INTO chat_ocultos (usuario_id, mensaje_id)
      SELECT $1, m.id FROM mensajes_directos m WHERE ${propios}
      ON CONFLICT DO NOTHING
    `, [req.user.id])
    await purgarOcultosPorAmbos(propios, [req.user.id])

    res.json({ message: `Historial vaciado: ${rowCount} mensaje(s)` })
  } catch (err) {
    console.error('[ERROR delete chat/todas]', err.message)
    res.status(500).json({ message: 'Error al vaciar los chats' })
  }
})

module.exports = router
module.exports.formatearMensaje = formatearMensaje
