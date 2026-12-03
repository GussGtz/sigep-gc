import { ref, computed } from 'vue'
import { defineStore } from 'pinia'
import axios from 'axios'
import { useAuthStore } from './auth.js'
import { resumenMensaje } from '../utils/chatMedia.js'

const API = import.meta.env.VITE_API_URL || '/api'

export const useChatStore = defineStore('chat', () => {
  // Estado
  const contactos            = ref([])          // usuarios con unread_count y último mensaje
  const conversaciones       = ref({})          // { userId: [ mensaje, ... ] }
  const conversacionActiva   = ref(null)        // userId del contacto abierto

  // ── Total no leídos (para badge global) ───────────────────────────────────
  const unreadTotal = computed(() =>
    contactos.value.reduce((acc, c) => acc + (c.unread_count || 0), 0)
  )

  // Inserta o reemplaza un mensaje (evita duplicados entre WebSocket y HTTP,
  // y sustituye el mensaje "subiendo…" por el definitivo usando client_id)
  function upsert(userId, msg) {
    if (!conversaciones.value[userId]) conversaciones.value[userId] = []
    const lista = conversaciones.value[userId]
    let i = msg.id != null ? lista.findIndex(m => m.id === msg.id) : -1
    if (i === -1 && msg.client_id) i = lista.findIndex(m => m._cid === msg.client_id)
    if (i === -1) {
      lista.push(msg)
    } else {
      const previo = lista[i]
      // Conserva la vista previa local (evita parpadeo al cambiar a la URL del servidor)
      lista[i] = { ...msg, _localUrl: previo._localUrl, _localThumb: previo._localThumb }
    }
  }

  function actualizarPreview(userId, msg) {
    const c = contactos.value.find(u => u.id === userId)
    if (!c) return false
    c.ultimo_mensaje = resumenMensaje(msg)
    c.ultimo_tipo    = msg.tipo || 'texto'
    c.ultimo_at      = msg.created_at
    c.ultimo_de      = msg.de_usuario_id
    return true
  }

  // ── Contactos ─────────────────────────────────────────────────────────────
  async function fetchContactos() {
    try {
      const { data } = await axios.get(`${API}/chat/contactos`)
      contactos.value = data
    } catch (err) {
      console.error('[chat] fetchContactos', err.message)
    }
  }

  // ── Conversación con un usuario ───────────────────────────────────────────
  async function fetchConversacion(userId) {
    conversacionActiva.value = userId
    try {
      const { data } = await axios.get(`${API}/chat/conversacion/${userId}`)
      // Conserva los envíos que siguen en curso o fallaron
      const pendientes = (conversaciones.value[userId] || []).filter(m => m._estado)
      conversaciones.value = { ...conversaciones.value, [userId]: [...data, ...pendientes] }

      await axios.patch(`${API}/chat/leer/${userId}`)
      const c = contactos.value.find(u => u.id === userId)
      if (c) c.unread_count = 0
    } catch (err) {
      console.error('[chat] fetchConversacion', err.message)
    }
  }

  // ── Recibir mensaje vía WebSocket ─────────────────────────────────────────
  function recibirMensaje(msg) {
    const from = msg.de_usuario_id
    if (conversaciones.value[from]) upsert(from, msg)

    if (conversacionActiva.value !== from) {
      const c = contactos.value.find(u => u.id === from)
      if (c) c.unread_count = (c.unread_count || 0) + 1
    } else {
      axios.patch(`${API}/chat/leer/${from}`).catch(() => {})
    }
    if (!actualizarPreview(from, msg)) fetchContactos()
  }

  // ── Confirmación de envío (chat_sent vía WS) ──────────────────────────────
  function confirmarEnviado(msg) {
    const to = msg.para_usuario_id
    upsert(to, msg)
    actualizarPreview(to, msg)
  }

  // ── El otro usuario leyó nuestros mensajes (palomitas azules) ─────────────
  function marcarLeidosPor(evt) {
    const otro = evt?.por_usuario_id
    const lista = conversaciones.value[otro]
    if (!lista) return
    lista.forEach(m => { if (m.para_usuario_id === otro) m.leido = true })
  }

  // ── Enviar texto (por WebSocket) ──────────────────────────────────────────
  function enviarMensaje(wsStore, paraId, texto) {
    if (!texto?.trim()) return
    wsStore.send({
      type:            'chat_message',
      para_usuario_id: paraId,
      mensaje:         texto.trim()
    })
  }

  // ── Enviar archivo (por HTTP, con progreso y mensaje optimista) ───────────
  // item: { blob, tipo, nombre, caption, thumb, ancho, alto, duracion, notaVoz }
  async function enviarArchivo(paraId, item) {
    const auth = useAuthStore()
    const cid  = `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`
    const localUrl   = URL.createObjectURL(item.blob)
    const localThumb = item.thumb ? URL.createObjectURL(item.thumb) : null

    const pendiente = {
      id: null,
      _cid: cid,
      _estado: 'subiendo',
      _progreso: 0,
      _item: item,
      _localUrl: localUrl,
      _localThumb: localThumb,
      de_usuario_id: auth.user?.id,
      para_usuario_id: paraId,
      mensaje: item.caption || '',
      tipo: item.tipo,
      leido: false,
      created_at: new Date().toISOString(),
      archivo: {
        url: localUrl, thumb_url: localThumb, nombre: item.nombre, mime: item.blob.type,
        tamano: item.blob.size, ancho: item.ancho, alto: item.alto, duracion: item.duracion,
        nota_voz: !!item.notaVoz,
      },
    }
    upsert(paraId, pendiente)
    actualizarPreview(paraId, pendiente)
    await subir(paraId, cid)
  }

  async function subir(paraId, cid) {
    const buscar = () => (conversaciones.value[paraId] || []).find(m => m._cid === cid)
    const msg = buscar()
    if (!msg) return
    const item = msg._item
    msg._estado = 'subiendo'
    msg._progreso = 0
    msg._error = null

    const fd = new FormData()
    fd.append('para_usuario_id', paraId)
    fd.append('client_id', cid)
    if (item.caption)  fd.append('mensaje', item.caption)
    if (item.ancho)    fd.append('ancho', item.ancho)
    if (item.alto)     fd.append('alto', item.alto)
    if (item.duracion) fd.append('duracion', item.duracion)
    if (item.notaVoz)  fd.append('nota_voz', '1')
    fd.append('archivo', item.blob, item.nombre || 'archivo')
    if (item.thumb) fd.append('miniatura', item.thumb, 'miniatura.jpg')

    try {
      const { data } = await axios.post(`${API}/chat/archivo`, fd, {
        onUploadProgress: (e) => {
          const m = buscar()
          if (m && e.total) m._progreso = Math.min(0.99, e.loaded / e.total)
        },
      })
      upsert(paraId, data)
      actualizarPreview(paraId, data)
    } catch (err) {
      const m = buscar()
      if (m) {
        m._estado = 'error'
        m._error = err.response?.data?.message || 'No se pudo enviar. Toca para reintentar.'
      }
    }
  }

  function reintentar(paraId, cid) { return subir(paraId, cid) }

  function descartar(paraId, cid) {
    const lista = conversaciones.value[paraId] || []
    const i = lista.findIndex(m => m._cid === cid)
    if (i === -1) return
    const [m] = lista.splice(i, 1)
    if (m._localUrl) URL.revokeObjectURL(m._localUrl)
    if (m._localThumb) URL.revokeObjectURL(m._localThumb)
  }

  // ── Multimedia, documentos y enlaces compartidos ──────────────────────────
  async function fetchMedia(userId, tipo) {
    const { data } = await axios.get(`${API}/chat/media/${userId}`, { params: { tipo } })
    return data
  }

  // ── Vaciar conversación con un usuario (elimina en BD) ────────────────────
  async function limpiarConversacion(userId) {
    await axios.delete(`${API}/chat/conversacion/${userId}`)
    conversaciones.value = { ...conversaciones.value, [userId]: [] }
    const c = contactos.value.find(u => u.id === userId)
    if (c) { c.ultimo_mensaje = null; c.ultimo_at = null; c.ultimo_tipo = null; c.unread_count = 0 }
  }

  // ── Vaciar todas las conversaciones del usuario actual ─────────────────────
  async function limpiarTodas() {
    await axios.delete(`${API}/chat/todas`)
    conversaciones.value     = {}
    conversacionActiva.value = null
    contactos.value.forEach(c => { c.ultimo_mensaje = null; c.ultimo_at = null; c.ultimo_tipo = null; c.unread_count = 0 })
  }

  // ── Limpiar al logout ──────────────────────────────────────────────────────
  function clear() {
    contactos.value          = []
    conversaciones.value     = {}
    conversacionActiva.value = null
  }

  return {
    contactos,
    conversaciones,
    conversacionActiva,
    unreadTotal,
    fetchContactos,
    fetchConversacion,
    recibirMensaje,
    confirmarEnviado,
    marcarLeidosPor,
    enviarMensaje,
    enviarArchivo,
    reintentar,
    descartar,
    fetchMedia,
    limpiarConversacion,
    limpiarTodas,
    clear
  }
})
