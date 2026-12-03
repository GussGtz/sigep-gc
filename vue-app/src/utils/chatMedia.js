/* ══════════════════════════════════════════════════════════════
   Utilidades de archivos para el chat: compresión de fotos,
   miniaturas de video, formatos y detección de enlaces/emojis.
   ══════════════════════════════════════════════════════════════ */

const MB = 1024 * 1024

// Deben coincidir con los límites del backend (routes/chat.js)
export const LIMITES = {
  imagen:    10 * MB,
  gif:       15 * MB,
  video:     25 * MB,
  audio:     10 * MB,
  documento: 20 * MB,
}

export function tipoDeArchivo(file) {
  const mime = (file.type || '').toLowerCase()
  if (mime === 'image/gif') return 'gif'
  if (/^image\/(jpeg|png|webp|avif|heic|heif)$/.test(mime)) return 'imagen'
  if (mime.startsWith('video/')) return 'video'
  if (mime.startsWith('audio/')) return 'audio'
  return 'documento'
}

export function formatBytes(bytes) {
  if (!bytes && bytes !== 0) return ''
  if (bytes < 1024) return `${bytes} B`
  if (bytes < MB) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / MB).toFixed(bytes < 10 * MB ? 1 : 0)} MB`
}

export function formatDuration(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00'
  const s = Math.round(seconds)
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const r = String(s % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${r}` : `${m}:${r}`
}

export function extension(nombre = '') {
  const m = /\.([a-z0-9]{1,6})$/i.exec(nombre)
  return m ? m[1].toUpperCase() : ''
}

// ── Imágenes ──────────────────────────────────────────────────────────────
function canvasToBlob(canvas, type, quality) {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality))
}

async function cargarImagen(file) {
  if ('createImageBitmap' in window) {
    try { return await createImageBitmap(file, { imageOrientation: 'from-image' }) } catch { /* sigue */ }
  }
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.decoding = 'async'
    img.src = url
    await img.decode()
    return img
  } finally {
    URL.revokeObjectURL(url)
  }
}

function dibujar(src, maxLado) {
  const w = src.width, h = src.height
  const escala = Math.min(1, maxLado / Math.max(w, h))
  const canvas = document.createElement('canvas')
  canvas.width  = Math.max(1, Math.round(w * escala))
  canvas.height = Math.max(1, Math.round(h * escala))
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#fff' // PNG con transparencia → fondo blanco en JPEG
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(src, 0, 0, canvas.width, canvas.height)
  return canvas
}

/**
 * Prepara una foto para enviar: la reduce a 1920 px y la comprime a JPEG
 * (como WhatsApp). Devuelve también una miniatura para la galería.
 */
export async function prepararImagen(file) {
  const img = await cargarImagen(file)
  const ancho = img.width, alto = img.height
  let blob = file
  // Solo se recomprime si vale la pena (grande o en formato pesado)
  if (file.size > 400 * 1024 || Math.max(ancho, alto) > 1920 || /heic|heif|png|avif/i.test(file.type)) {
    const out = await canvasToBlob(dibujar(img, 1920), 'image/jpeg', 0.82)
    if (out && out.size < file.size) blob = new File([out], renombrar(file.name, 'jpg'), { type: 'image/jpeg' })
  }
  const thumb = await canvasToBlob(dibujar(img, 480), 'image/jpeg', 0.72)
  img.close?.()
  const escala = Math.min(1, 1920 / Math.max(ancho, alto))
  return { blob, thumb, ancho: Math.round(ancho * escala), alto: Math.round(alto * escala) }
}

/** Miniatura de un GIF (primer cuadro) y sus dimensiones; el GIF se envía tal cual. */
export async function prepararGif(file) {
  const img = await cargarImagen(file)
  const thumb = await canvasToBlob(dibujar(img, 480), 'image/jpeg', 0.72)
  const out = { blob: file, thumb, ancho: img.width, alto: img.height }
  img.close?.()
  return out
}

/**
 * Duración, dimensiones y un cuadro del video como miniatura.
 * Robusto ante videos sin duración en sus metadatos (p. ej. .webm grabados en el navegador).
 */
export function prepararVideo(file) {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file)
    const video = document.createElement('video')
    video.preload = 'auto'
    video.muted = true
    video.playsInline = true
    let thumb = null
    let listo = false
    let saltoFinal = false

    const duracion = () => (Number.isFinite(video.duration) && video.duration > 0 ? video.duration : null)
    const terminar = () => {
      if (listo) return
      listo = true
      clearTimeout(timeout)
      resolve({ blob: file, thumb, ancho: video.videoWidth || null, alto: video.videoHeight || null, duracion: duracion() })
      video.removeAttribute('src')
      video.load()
      URL.revokeObjectURL(url)
    }
    const timeout = setTimeout(terminar, 10000)

    // 1) Primer cuadro en cuanto hay datos
    video.onloadeddata = async () => {
      try { thumb = await canvasToBlob(dibujar(video, 480), 'image/jpeg', 0.72) } catch { /* sin miniatura */ }
      if (duracion()) {
        // 2) Si se puede, un cuadro un poco más adelante (suele verse mejor que el negro inicial)
        video.currentTime = Math.min(0.5, duracion() / 4)
      } else {
        // 2b) Sin duración: saltar al final obliga al navegador a calcularla
        video.currentTime = 1e101
      }
    }
    video.onseeked = async () => {
      if (!duracion()) return
      if (!saltoFinal && video.currentTime >= duracion() - 0.01) {
        // Ya se conoce la duración: volver a un cuadro representativo
        saltoFinal = true
        video.currentTime = Math.min(0.5, duracion() / 4)
        return
      }
      try { thumb = await canvasToBlob(dibujar(video, 480), 'image/jpeg', 0.72) || thumb } catch { /* conserva el primero */ }
      terminar()
    }
    video.onerror = terminar
    video.src = url
  })
}

function renombrar(nombre = 'foto', ext) {
  return nombre.replace(/\.[^.]+$/, '') + '.' + ext
}

// ── Texto ─────────────────────────────────────────────────────────────────
const URL_RE = /(https?:\/\/[^\s<>"']+[^\s<>"'.,;:!?)\]])/gi

/** Parte un texto en trozos de texto y enlaces (para pintarlos sin v-html). */
export function partirEnlaces(texto = '') {
  const partes = []
  let ultimo = 0
  for (const m of texto.matchAll(URL_RE)) {
    if (m.index > ultimo) partes.push({ t: texto.slice(ultimo, m.index) })
    partes.push({ url: m[0] })
    ultimo = m.index + m[0].length
  }
  if (ultimo < texto.length) partes.push({ t: texto.slice(ultimo) })
  return partes
}

export function extraerEnlaces(texto = '') {
  return [...texto.matchAll(URL_RE)].map(m => m[0])
}

export function dominio(url) {
  try { return new URL(url).hostname.replace(/^www\./, '') } catch { return url }
}

/** true si el mensaje son solo 1–3 emojis (se muestran en grande, como en WhatsApp). */
export function soloEmojis(texto = '') {
  const t = texto.trim()
  if (!t || t.length > 24) return false
  const sinEmojis = t.replace(/\p{Extended_Pictographic}|\p{Emoji_Modifier}|\p{Emoji_Component}|‍|️/gu, '').trim()
  if (sinEmojis) return false
  const n = [...new Intl.Segmenter('es', { granularity: 'grapheme' }).segment(t)].filter(s => s.segment.trim()).length
  return n > 0 && n <= 3
}

/** Texto corto para la lista de chats y notificaciones. */
export function resumenMensaje(msg) {
  if (msg?.eliminado) return '🚫 Se eliminó este mensaje'
  const tipo = msg?.tipo || 'texto'
  const texto = (msg?.mensaje || '').trim()
  if (tipo === 'texto') return texto
  if (tipo === 'audio' && msg.archivo?.nota_voz) return '🎤 Nota de voz'
  if (tipo === 'documento') return `📄 ${msg.archivo?.nombre || 'Documento'}`
  const base = { imagen: '📷 Foto', gif: '🎞️ GIF', video: '🎥 Video', audio: '🎵 Audio' }[tipo] || 'Archivo'
  return texto ? `${base} · ${texto}` : base
}
