const http    = require('http');
const path    = require('path');
const express = require('express');
const cors    = require('cors');
const jwt     = require('jsonwebtoken');
const { WebSocketServer } = require('ws');
require('dotenv').config({ path: path.join(__dirname, '.env') });

const app  = express();
const pool = require('./config/db.js');

// ═══════════════════════════════════════
// Web Push (PWA Push Notifications)
// ═══════════════════════════════════════
const webpush = require('web-push');
if (process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY) {
  webpush.setVapidDetails(
    `mailto:${process.env.VAPID_EMAIL || 'admin@glasscaribe.com'}`,
    process.env.VAPID_PUBLIC_KEY,
    process.env.VAPID_PRIVATE_KEY
  );
}

/**
 * Envía una push notification a todas las suscripciones activas de un usuario.
 * Limpia automáticamente suscripciones expiradas (HTTP 410).
 * @param {number} userId
 * @param {{ title: string, body: string, url?: string }} payload
 */
async function sendPushToUser(userId, payload) {
  if (!process.env.VAPID_PUBLIC_KEY) return; // push no configurado
  try {
    const { rows } = await pool.query(
      'SELECT endpoint, subscription FROM push_subscriptions WHERE user_id = $1',
      [userId]
    );
    for (const row of rows) {
      webpush.sendNotification(row.subscription, JSON.stringify(payload)).catch(async (err) => {
        if (err.statusCode === 410 || err.statusCode === 404) {
          // Suscripción expirada — eliminar
          await pool.query('DELETE FROM push_subscriptions WHERE endpoint = $1', [row.endpoint]);
        }
      });
    }
  } catch (err) {
    console.error('[push] sendPushToUser:', err.message);
  }
}
// Exponer globalmente para que los controllers puedan usarlo
global.sendPushToUser = sendPushToUser;

// ═══════════════════════════════════════
// Middlewares globales
// ═══════════════════════════════════════
app.use(cors());
app.use(express.json({ limit: '10mb' })); // limite ampliado para fotos base64

// ═══════════════════════════════════════
// Registro de clientes WebSocket
// Estructura: Map<userId, Set<WebSocket>>
// ═══════════════════════════════════════
const clients = new Map();

function sendToUser(userId, data) {
  const sockets = clients.get(userId);
  if (!sockets) return;
  const payload = JSON.stringify(data);
  for (const ws of sockets) {
    if (ws.readyState === 1) ws.send(payload);
  }
}

function broadcastToAdmins(data) {
  const payload = JSON.stringify(data);
  for (const [, sockets] of clients) {
    for (const ws of sockets) {
      if (ws._roleId === 1 && ws.readyState === 1) ws.send(payload);
    }
  }
}

function broadcastToAll(data) {
  const payload = JSON.stringify(data);
  for (const [, sockets] of clients) {
    for (const ws of sockets) {
      if (ws.readyState === 1) ws.send(payload);
    }
  }
}

function broadcastToRole(roleId, data) {
  const payload = JSON.stringify(data);
  for (const [, sockets] of clients) {
    for (const ws of sockets) {
      if (ws._roleId === roleId && ws.readyState === 1) ws.send(payload);
    }
  }
}

// ── Exponer globalmente para que routes/controllers puedan emitir eventos WS ──
global.broadcastToAdmins = broadcastToAdmins;
global.broadcastToAll    = broadcastToAll;
global.broadcastToRole   = broadcastToRole;
global.sendToUser        = sendToUser;

// ═══════════════════════════════════════
// Auto-crear tablas nuevas al arrancar
// ═══════════════════════════════════════
async function initDB() {
  try {
    // Tabla de comentarios (chat multi-mensaje por pedido)
    await pool.query(`
      CREATE TABLE IF NOT EXISTS comentarios (
        id              SERIAL PRIMARY KEY,
        pedido_id       INTEGER NOT NULL REFERENCES pedidos(id) ON DELETE CASCADE,
        area            VARCHAR(50)  NOT NULL DEFAULT 'admin',
        usuario_id      INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
        usuario_nombre  VARCHAR(200) NOT NULL DEFAULT 'Sistema',
        usuario_rol     INTEGER      DEFAULT 2,
        mensaje         TEXT         NOT NULL,
        created_at      TIMESTAMP    DEFAULT NOW()
      )
    `);

    // Tabla de notificaciones (persistentes, cross-user)
    await pool.query(`
      CREATE TABLE IF NOT EXISTS notificaciones (
        id                SERIAL PRIMARY KEY,
        tipo              VARCHAR(50)  NOT NULL,
        mensaje           TEXT         NOT NULL,
        pedido_id         INTEGER REFERENCES pedidos(id) ON DELETE CASCADE,
        pedido_numero     VARCHAR(100),
        creado_por        INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
        creado_por_nombre VARCHAR(200),
        para_roles        INTEGER[]    DEFAULT '{1,2,3}',
        leidas_por        INTEGER[]    DEFAULT '{}',
        created_at        TIMESTAMP    DEFAULT NOW()
      )
    `);

    // ── Nuevas columnas en pedidos (idempotente) ──
    const alteraciones = [
      `ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS alto              DECIMAL(10,2) DEFAULT NULL`,
      `ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS ancho             DECIMAL(10,2) DEFAULT NULL`,
      `ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS cantidad          INTEGER       DEFAULT 1`,
      `ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS metros_cuadrados  DECIMAL(10,4) DEFAULT NULL`,
      `ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS prioridad         VARCHAR(20)   DEFAULT 'bajo'`,
      `ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS especificaciones  TEXT          DEFAULT NULL`,
      `ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS cliente_nombre    VARCHAR(200)  DEFAULT NULL`,
      `ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS direccion_entrega TEXT          DEFAULT NULL`,
      `ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS merma_m2          DECIMAL(10,4) DEFAULT NULL`,
      `ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS merma_descripcion TEXT          DEFAULT NULL`,
      // Foto de entrega (puede ser grande, base64 JPEG comprimido ~150KB)
      `ALTER TABLE entregas ADD COLUMN IF NOT EXISTS foto_base64 TEXT DEFAULT NULL`,
      // Turno activo del conductor (persiste entre sesiones)
      `ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS en_turno BOOLEAN DEFAULT false`,
      // Referencia al material de inventario usado en el pedido
      `ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS inventario_id INTEGER REFERENCES inventario_vidrio(id) ON DELETE SET NULL`,
      `ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS precio            DECIMAL(12,2) DEFAULT NULL`,
      `ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS total_piezas     INTEGER       DEFAULT NULL`,
      `ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS documento_nombre VARCHAR(255)  DEFAULT NULL`,
      `ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS documento_base64 TEXT          DEFAULT NULL`,
    ];
    for (const sql of alteraciones) {
      await pool.query(sql);
    }

    // ── Inventario de vidrio ──
    await pool.query(`
      CREATE TABLE IF NOT EXISTS inventario_vidrio (
        id              SERIAL PRIMARY KEY,
        tipo            VARCHAR(100) NOT NULL,
        color           VARCHAR(50)  DEFAULT 'Incoloro',
        espesor_mm      DECIMAL(5,2) NOT NULL,
        stock_m2        DECIMAL(10,4) DEFAULT 0,
        stock_minimo_m2 DECIMAL(10,4) DEFAULT 5,
        precio_m2       DECIMAL(10,2) DEFAULT NULL,
        updated_at      TIMESTAMP DEFAULT NOW()
      )
    `);

    // ── Historial de movimientos de inventario ──
    await pool.query(`
      CREATE TABLE IF NOT EXISTS movimientos_inventario (
        id                SERIAL PRIMARY KEY,
        inventario_id     INTEGER REFERENCES inventario_vidrio(id) ON DELETE CASCADE,
        tipo              VARCHAR(20) NOT NULL,
        m2                DECIMAL(10,4) NOT NULL,
        descripcion       TEXT,
        creado_por        INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
        creado_por_nombre VARCHAR(200),
        created_at        TIMESTAMP DEFAULT NOW()
      )
    `);

    // ── Chat 1-a-1 ──
    await pool.query(`
      CREATE TABLE IF NOT EXISTS mensajes_directos (
        id              SERIAL PRIMARY KEY,
        de_usuario_id   INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
        para_usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
        mensaje         TEXT    NOT NULL,
        leido           BOOLEAN DEFAULT FALSE,
        created_at      TIMESTAMP DEFAULT NOW()
      )
    `);

    // ── Chat: archivos adjuntos (fotos, videos, GIFs, notas de voz, documentos) ──
    await pool.query(`
      CREATE TABLE IF NOT EXISTS chat_archivos (
        id          SERIAL PRIMARY KEY,
        subido_por  INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
        mime        VARCHAR(120) NOT NULL,
        nombre      VARCHAR(255),
        tamano      INTEGER NOT NULL,
        datos       BYTEA NOT NULL,
        miniatura   BYTEA,
        created_at  TIMESTAMP DEFAULT NOW()
      )
    `);
    for (const sql of [
      `ALTER TABLE mensajes_directos ADD COLUMN IF NOT EXISTS tipo       VARCHAR(20) NOT NULL DEFAULT 'texto'`,
      `ALTER TABLE mensajes_directos ADD COLUMN IF NOT EXISTS archivo_id INTEGER REFERENCES chat_archivos(id) ON DELETE SET NULL`,
      `ALTER TABLE mensajes_directos ADD COLUMN IF NOT EXISTS meta       JSONB`,
      `CREATE INDEX IF NOT EXISTS idx_mensajes_par     ON mensajes_directos (de_usuario_id, para_usuario_id, created_at DESC)`,
      `CREATE INDEX IF NOT EXISTS idx_mensajes_archivo ON mensajes_directos (archivo_id) WHERE archivo_id IS NOT NULL`,
      // "Eliminar para todos" (dentro del primer minuto)
      `ALTER TABLE mensajes_directos ADD COLUMN IF NOT EXISTS eliminado    BOOLEAN NOT NULL DEFAULT FALSE`,
      `ALTER TABLE mensajes_directos ADD COLUMN IF NOT EXISTS eliminado_at TIMESTAMP`,
      // "Eliminar para mí": cada usuario oculta mensajes solo en su vista
      `CREATE TABLE IF NOT EXISTS chat_ocultos (
         usuario_id  INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
         mensaje_id  INTEGER NOT NULL REFERENCES mensajes_directos(id) ON DELETE CASCADE,
         created_at  TIMESTAMP DEFAULT NOW(),
         PRIMARY KEY (usuario_id, mensaje_id)
       )`,
    ]) {
      await pool.query(sql);
    }

    // ── GPS - posición actual por conductor (UPSERT) ──
    await pool.query(`
      CREATE TABLE IF NOT EXISTS conductor_ubicaciones (
        conductor_id  INTEGER PRIMARY KEY REFERENCES usuarios(id) ON DELETE CASCADE,
        lat           DOUBLE PRECISION NOT NULL,
        lng           DOUBLE PRECISION NOT NULL,
        pedido_id     INTEGER REFERENCES pedidos(id) ON DELETE SET NULL,
        updated_at    TIMESTAMP DEFAULT NOW()
      )
    `);

    // ── Push Notifications — suscripciones de usuarios (PWA) ──
    await pool.query(`
      CREATE TABLE IF NOT EXISTS push_subscriptions (
        id           SERIAL PRIMARY KEY,
        user_id      INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
        endpoint     TEXT NOT NULL UNIQUE,
        subscription JSONB NOT NULL,
        created_at   TIMESTAMP DEFAULT NOW()
      )
    `);

    // ── Recuperación de contraseña ──
    await pool.query(`
      CREATE TABLE IF NOT EXISTS password_resets (
        id         SERIAL PRIMARY KEY,
        email      VARCHAR(255) NOT NULL,
        token      VARCHAR(255) NOT NULL UNIQUE,
        expires_at TIMESTAMP   NOT NULL,
        created_at TIMESTAMP   DEFAULT NOW()
      )
    `);

    // ── Catálogo de tipos de vidrio (configurable desde el panel admin) ──
    await pool.query(`
      CREATE TABLE IF NOT EXISTS tipos_vidrio (
        id      SERIAL PRIMARY KEY,
        nombre  VARCHAR(100) NOT NULL UNIQUE,
        activo  BOOLEAN DEFAULT true,
        orden   INTEGER DEFAULT 0
      )
    `);

    // Seed inicial — solo si la tabla está vacía
    const { rows: tvCount } = await pool.query('SELECT COUNT(*) FROM tipos_vidrio');
    if (parseInt(tvCount[0].count) === 0) {
      const tiposBase = [
        'Float Claro','Float Bronce','Float Gris','Float Verde','Float Azul',
        'Templado','Templado Satinado','Laminado','Laminado Satinado','Monolítico',
        'Reflectivo Bronce','Reflectivo Azul','Reflectivo Gris','Reflectivo Verde',
        'Low-E','Insulado (Doble Panel)','Insulado Low-E',
        'Satinado / Sandblast','Espejo Claro','Espejo Bronce','Espejo Gris',
        'Vitrolite','Curvo / Doblado','Serigrafía','Armado'
      ];
      for (let i = 0; i < tiposBase.length; i++) {
        await pool.query(
          'INSERT INTO tipos_vidrio (nombre, orden) VALUES ($1, $2) ON CONFLICT (nombre) DO NOTHING',
          [tiposBase[i], i]
        );
      }
      console.log('✅ Tipos de vidrio sembrados:', tiposBase.length);
    }

    console.log('✅ Tablas verificadas / creadas correctamente');
  } catch (err) {
    console.error('⚠️  Error al inicializar tablas:', err.message);
  }
}

initDB();

// ═══════════════════════════════════════
// Health check (Render lo usa en /api/health)
// ═══════════════════════════════════════
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, ts: new Date().toISOString() });
});

// Ruta raíz solo en desarrollo (en prod la SPA la ocupa)
if (process.env.NODE_ENV !== 'production') {
  app.get('/', (_req, res) => {
    res.json({
      success: true,
      message: '✅ Tarseo API activa y funcionando 🚀',
      version: '2.0.0'
    });
  });
}

// ═══════════════════════════════════════
// Rutas principales
// ═══════════════════════════════════════
app.use('/api/auth',                 require('./routes/auth'));
app.use('/api/pedidos/importar-pdf', require('./routes/importPDF'));
app.use('/api/pedidos',              require('./routes/pedidos'));
app.use('/api/comentarios',    require('./routes/comentarios'));
app.use('/api/notificaciones', require('./routes/notificaciones'));
app.use('/api/entregas',       require('./routes/entregas'));
app.use('/api/usuarios',       require('./routes/usuarios'));
app.use('/api/inventario',     require('./routes/inventario'));
app.use('/api/chat',           require('./routes/chat'));
app.use('/api/gps',            require('./routes/gps'));
app.use('/api/push',           require('./routes/push'));
app.use('/api/tipos-vidrio',   require('./routes/tiposVidrio'));

// ═══════════════════════════════════════
// Descarga del APK del conductor
// GET /downloads/glass-caribe.apk
// ═══════════════════════════════════════
app.get('/downloads/glass-caribe.apk', (req, res) => {
  const apkPath = path.join(__dirname, 'public', 'glass-caribe.apk');
  res.setHeader('Content-Type', 'application/vnd.android.package-archive');
  res.setHeader('Content-Disposition', 'attachment; filename="tarseo.apk"');
  res.sendFile(apkPath, { root: '/' }, (err) => {
    if (err && !res.headersSent) {
      console.error('[APK] No se pudo servir el APK:', err.message);
      res.status(503).json({ success: false, message: 'APK temporalmente no disponible' });
    }
  });
});

// ═══════════════════════════════════════
// Frontend estático (solo en producción)
// El build de Vue queda en vue-app/dist/
// ═══════════════════════════════════════
if (process.env.NODE_ENV === 'production') {
  const distPath = path.join(__dirname, '..', 'vue-app', 'dist');
  app.use(express.static(distPath));
  // SPA fallback — Express 5 no acepta '*', usar app.use() sin path
  app.use((req, res) => {
    res.sendFile(path.join(distPath, 'index.html'));
  });
}

// ═══════════════════════════════════════
// Servidor HTTP + WebSocket
// ═══════════════════════════════════════
const server = http.createServer(app);

const wss = new WebSocketServer({ server, path: '/ws' });

wss.on('connection', (ws, req) => {
  // Autenticar via token en query string: ws://host/ws?token=JWT
  let user;
  try {
    const url   = new URL(req.url, `http://${req.headers.host}`);
    const token = url.searchParams.get('token');
    if (!token) throw new Error('No token');
    user = jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    ws.close(1008, 'Token inválido');
    return;
  }

  // Guardar metadata en el socket
  ws._userId  = user.id;
  ws._roleId  = user.role_id;
  ws._nombre  = user.nombre;

  // Registrar cliente
  if (!clients.has(user.id)) clients.set(user.id, new Set());
  clients.get(user.id).add(ws);

  console.log(`[WS] Conectado: ${user.nombre} (id=${user.id}, role=${user.role_id})`);

  ws.on('message', async (raw) => {
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }

    // ── location_update: conductor comparte posición ──
    if (msg.type === 'location_update') {
      if (user.role_id !== 3) return; // Solo conductores
      const { lat, lng, pedido_id } = msg;
      if (typeof lat !== 'number' || typeof lng !== 'number') return;

      try {
        await pool.query(
          `INSERT INTO conductor_ubicaciones (conductor_id, lat, lng, pedido_id, updated_at)
           VALUES ($1, $2, $3, $4, NOW())
           ON CONFLICT (conductor_id)
           DO UPDATE SET lat=$2, lng=$3, pedido_id=$4, updated_at=NOW()`,
          [user.id, lat, lng, pedido_id || null]
        );

        // Enviar a todos los admins conectados
        broadcastToAdmins({
          type:        'location_update',
          conductorId: user.id,
          nombre:      user.nombre,
          lat,
          lng,
          pedido_id:   pedido_id || null,
          updated_at:  new Date().toISOString()
        });
      } catch (err) {
        console.error('[WS GPS]', err.message);
      }
      return;
    }

    // ── stop_tracking: conductor finaliza turno → borrar del mapa en tiempo real ──
    if (msg.type === 'stop_tracking') {
      if (user.role_id !== 3) return;
      try {
        await pool.query(
          'DELETE FROM conductor_ubicaciones WHERE conductor_id = $1',
          [user.id]
        );
        broadcastToAdmins({ type: 'conductor_offline', conductorId: user.id });
      } catch (err) {
        console.error('[WS GPS stop]', err.message);
      }
      return;
    }

    // ── chat_message: mensaje directo entre usuarios ──
    if (msg.type === 'chat_message') {
      const { para_usuario_id, mensaje } = msg;
      if (!para_usuario_id || !mensaje?.trim()) return;

      try {
        const result = await pool.query(
          `INSERT INTO mensajes_directos (de_usuario_id, para_usuario_id, mensaje)
           VALUES ($1, $2, $3)
           RETURNING id, created_at`,
          [user.id, para_usuario_id, mensaje.trim()]
        );
        const row = result.rows[0];

        // Confirmar al emisor con el ID de BD
        if (ws.readyState === 1) {
          ws.send(JSON.stringify({
            type:           'chat_sent',
            id:             row.id,
            tipo:           'texto',
            leido:          false,
            de_usuario_id:  user.id,
            para_usuario_id,
            mensaje:        mensaje.trim(),
            created_at:     row.created_at
          }));
        }

        // Entregar al receptor si está conectado
        sendToUser(para_usuario_id, {
          type:            'chat_message',
          id:              row.id,
          de_usuario_id:   user.id,
          de_nombre:       user.nombre,
          de_role_id:      user.role_id,
          para_usuario_id,
          mensaje:         mensaje.trim(),
          created_at:      row.created_at
        });

        // Push notification al receptor (llega aunque la app esté en background/cerrada)
        sendPushToUser(para_usuario_id, {
          title: `${user.nombre}`,
          body:  mensaje.trim().length > 80 ? mensaje.trim().slice(0, 80) + '…' : mensaje.trim(),
          url:   '/chat',
          tag:   `chat-${user.id}`   // agrupa mensajes del mismo remitente
        });
      } catch (err) {
        console.error('[WS Chat]', err.message);
      }
      return;
    }
  });

  ws.on('close', () => {
    const set = clients.get(user.id);
    if (set) {
      set.delete(ws);
      if (set.size === 0) clients.delete(user.id);
    }
    console.log(`[WS] Desconectado: ${user.nombre}`);
  });

  ws.on('error', (err) => console.error(`[WS Error] ${user.nombre}:`, err.message));
});

// ═══════════════════════════════════════
// Puerto
// ═══════════════════════════════════════
const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`🚀 Tarseo API corriendo en puerto ${PORT}`);
  console.log(`📡 WebSocket activo en ws://localhost:${PORT}/ws`);

  // ── Keepalive: evita que Render free-tier duerma el servidor ────────────
  // Render duerme el servicio tras 15 min sin tráfico. Este ping cada 14 min
  // garantiza que el servidor SIEMPRE esté despierto → sin cold starts.
  // Solo corre en producción (Render setea RENDER_EXTERNAL_URL automáticamente).
  const SELF_URL = process.env.RENDER_EXTERNAL_URL;
  if (SELF_URL) {
    const https = require('https');
    setInterval(() => {
      https.get(`${SELF_URL}/api/health`, (res) => {
        console.log(`[Keepalive] Ping OK → ${res.statusCode}`);
      }).on('error', (err) => {
        console.warn('[Keepalive] Ping error:', err.message);
      });
    }, 14 * 60 * 1000); // cada 14 minutos
    console.log(`[Keepalive] Auto-ping activado → ${SELF_URL}/api/health`);
  }
});
