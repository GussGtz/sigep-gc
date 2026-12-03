<template>
  <!--
    Mensajes directos — estilo mensajería (WhatsApp / Telegram) con el lenguaje visual de Tarseo.
      · Móvil (< md): una vista a la vez (lista ↔ conversación), con BottomNav en la lista.
      · Escritorio (≥ md): lista a la izquierda, conversación al centro y, opcionalmente,
        el panel de información (multimedia, documentos y enlaces) a la derecha.
  -->
  <div class="chat-root h-[100dvh] flex bg-surface overflow-hidden">

    <!-- ══════════ PANEL: LISTA DE CONVERSACIONES ══════════ -->
    <aside
      class="flex-col w-full md:w-[320px] lg:w-[360px] md:flex-shrink-0 bg-white md:border-r border-black/[0.06]"
      :class="contactoActivo ? 'hidden md:flex' : 'flex'">

      <header class="chat-header flex-shrink-0 bg-white border-b border-black/[0.06]">
        <div class="h-14 flex items-center gap-1 px-2">
          <button @click="volverAtras" class="icon-btn flex" aria-label="Volver al inicio">
            <ChevronLeft class="w-5 h-5" :stroke-width="2" />
          </button>
          <h1 class="flex-1 text-[17px] font-bold text-ink-900 tracking-tight pl-1">Mensajes</h1>
          <span v-if="chat.unreadTotal > 0"
            class="px-2 h-5 min-w-[20px] rounded-full text-[11px] font-bold bg-steel-600 text-white flex items-center justify-center">
            {{ chat.unreadTotal > 99 ? '99+' : chat.unreadTotal }}
          </span>
          <div class="relative">
            <button @click="menu = menu === 'lista' ? null : 'lista'" class="icon-btn flex"
              aria-label="Más opciones" :aria-expanded="menu === 'lista'">
              <MoreVertical class="w-5 h-5" :stroke-width="2" />
            </button>
            <Transition name="pop">
              <div v-if="menu === 'lista'" class="dropdown right-0">
                <button class="dropdown-item danger" :disabled="!chat.contactos.length"
                  @click="menu = null; showConfirmVaciarTodo = true">
                  <Trash2 class="w-4 h-4" :stroke-width="2" /> Vaciar todo el historial
                </button>
              </div>
            </Transition>
          </div>
        </div>

        <div class="px-3 pb-3">
          <label class="search-field">
            <Search class="w-4 h-4 text-ink-400 flex-shrink-0" :stroke-width="2" />
            <input v-model="busqueda" type="search" placeholder="Buscar persona o área"
              class="flex-1 min-w-0 bg-transparent text-sm text-ink-900 placeholder-ink-400 focus:outline-none"
              aria-label="Buscar conversación" />
            <button v-if="busqueda" @click="busqueda = ''" class="text-ink-400 hover:text-ink-700" aria-label="Limpiar búsqueda">
              <XCircle class="w-4 h-4" :stroke-width="2" />
            </button>
          </label>
        </div>
      </header>

      <div class="flex-1 overflow-y-auto pb-nav md:pb-2">
        <template v-if="loadingContactos && !chat.contactos.length">
          <div v-for="n in 7" :key="n" class="flex items-center gap-3 px-4 py-3">
            <div class="w-12 h-12 rounded-full skeleton"></div>
            <div class="flex-1 space-y-2">
              <div class="h-3 w-2/5 rounded skeleton"></div>
              <div class="h-3 w-4/5 rounded skeleton"></div>
            </div>
          </div>
        </template>

        <div v-else-if="!contactosOrdenados.length" class="px-8 py-16 text-center">
          <div class="w-14 h-14 mx-auto mb-4 rounded-2xl bg-steel-50 text-steel-600 grid place-items-center">
            <component :is="busqueda ? SearchX : Users" class="w-7 h-7" :stroke-width="1.75" />
          </div>
          <p class="text-sm font-semibold text-ink-800">{{ busqueda ? 'Sin resultados' : 'Aún no hay contactos' }}</p>
          <p class="text-xs text-ink-400 mt-1">
            {{ busqueda ? `No encontramos a nadie con “${busqueda}”.` : 'Cuando haya más usuarios activos aparecerán aquí.' }}
          </p>
        </div>

        <ul v-else role="list">
          <li v-for="c in contactosOrdenados" :key="c.id">
            <button @click="abrirConversacion(c)" class="contact-row group"
              :class="{ active: contactoActivo?.id === c.id }"
              :aria-current="contactoActivo?.id === c.id ? 'true' : undefined">
              <span class="avatar w-12 h-12 text-[15px]" :class="avatarColor(c.role_id)">{{ iniciales(c.nombre) }}</span>
              <span class="flex-1 min-w-0 py-3 border-b border-black/[0.05] group-last:border-transparent">
                <span class="flex items-baseline justify-between gap-2">
                  <span class="text-[15px] truncate" :class="c.unread_count ? 'font-bold text-ink-900' : 'font-semibold text-ink-800'">{{ c.nombre }}</span>
                  <span v-if="c.ultimo_at" class="text-[11px] flex-shrink-0"
                    :class="c.unread_count ? 'text-steel-600 font-semibold' : 'text-ink-400'">{{ formatListTime(c.ultimo_at) }}</span>
                </span>
                <span class="flex items-center justify-between gap-2 mt-0.5">
                  <span class="flex items-center gap-1 min-w-0 text-[13px]" :class="c.unread_count ? 'text-ink-700 font-medium' : 'text-ink-400'">
                    <template v-if="c.ultimo_mensaje">
                      <CheckCheck v-if="c.ultimo_de === auth.user?.id" class="w-3.5 h-3.5 flex-shrink-0 text-ink-300" :stroke-width="2.4" />
                      <span class="truncate">{{ c.ultimo_mensaje }}</span>
                    </template>
                    <span v-else class="truncate">{{ rolLabel(c) }}</span>
                  </span>
                  <span v-if="c.unread_count > 0" class="unread-badge">{{ c.unread_count > 99 ? '99+' : c.unread_count }}</span>
                </span>
              </span>
            </button>
          </li>
        </ul>
      </div>
    </aside>

    <!-- ══════════ PANEL: CONVERSACIÓN ══════════ -->
    <section class="flex-1 min-w-0 relative" :class="contactoActivo ? 'flex' : 'hidden md:flex'">

      <div v-if="!contactoActivo" class="flex-1 grid place-items-center chat-wallpaper">
        <div class="text-center px-8 max-w-sm">
          <img src="/brand/tarseo-mark.png" alt="" class="w-24 h-24 mx-auto mb-5 opacity-90 select-none" draggable="false" />
          <h2 class="text-lg font-bold text-ink-900">Mensajes de tu equipo</h2>
          <p class="text-sm text-ink-400 mt-1.5 leading-relaxed">
            Elige una conversación para coordinar pedidos, producción y entregas. Puedes enviar fotos, videos,
            notas de voz y documentos.
          </p>
        </div>
      </div>

      <template v-else>
        <!-- Columna de la conversación -->
        <div class="flex-1 min-w-0 flex flex-col relative"
          @dragenter.prevent="onDragEnter" @dragover.prevent @dragleave="onDragLeave" @drop.prevent="onDrop">

          <header class="chat-header flex-shrink-0 bg-white border-b border-black/[0.06]">
            <div class="h-14 flex items-center gap-1 px-2">
              <button @click="cerrarConversacion" class="icon-btn flex md:hidden" aria-label="Volver a la lista">
                <ChevronLeft class="w-5 h-5" :stroke-width="2" />
              </button>
              <button class="flex-1 min-w-0 flex items-center gap-3 h-11 pl-1 md:pl-2 pr-2 rounded-xl text-left hover:bg-ink-50 transition-colors"
                @click="panelAbierto = !panelAbierto" aria-label="Ver información y archivos del chat">
                <span class="avatar w-9 h-9 text-xs" :class="avatarColor(contactoActivo.role_id)">{{ iniciales(contactoActivo.nombre) }}</span>
                <span class="min-w-0 leading-tight">
                  <span class="block text-[15px] font-semibold text-ink-900 truncate">{{ contactoActivo.nombre }}</span>
                  <span class="block text-xs text-ink-400 truncate">{{ rolLabel(contactoActivo) }} · toca para ver archivos</span>
                </span>
              </button>
              <button class="icon-btn hidden sm:flex" :class="{ 'text-steel-600 bg-steel-50': panelAbierto }"
                @click="panelAbierto = !panelAbierto" aria-label="Multimedia, documentos y enlaces">
                <Images class="w-5 h-5" :stroke-width="2" />
              </button>
              <div class="relative">
                <button @click="menu = menu === 'conv' ? null : 'conv'" class="icon-btn flex"
                  aria-label="Opciones de la conversación" :aria-expanded="menu === 'conv'">
                  <MoreVertical class="w-5 h-5" :stroke-width="2" />
                </button>
                <Transition name="pop">
                  <div v-if="menu === 'conv'" class="dropdown right-0">
                    <button class="dropdown-item" @click="menu = null; panelAbierto = true">
                      <Images class="w-4 h-4" :stroke-width="2" /> Multimedia, documentos y enlaces
                    </button>
                    <button class="dropdown-item danger" :disabled="!mensajesActuales.length"
                      @click="menu = null; showConfirmVaciarChat = true">
                      <Trash2 class="w-4 h-4" :stroke-width="2" /> Vaciar conversación
                    </button>
                  </div>
                </Transition>
              </div>
            </div>
          </header>

          <!-- Mensajes -->
          <div ref="messagesContainer" @scroll.passive="onScroll"
            class="flex-1 overflow-y-auto chat-wallpaper px-3 sm:px-6 lg:px-10 py-4">
            <div class="max-w-3xl mx-auto">
              <div v-if="loadingConv && !mensajesActuales.length" class="space-y-3 py-2">
                <div v-for="(w, n) in [52, 38, 64, 30, 46]" :key="n" class="flex" :class="n % 2 ? 'justify-end' : 'justify-start'">
                  <div class="h-9 rounded-2xl skeleton" :style="{ width: `${w}%` }"></div>
                </div>
              </div>

              <div v-else-if="!mensajesActuales.length" class="py-16 text-center">
                <span class="avatar w-16 h-16 text-xl mx-auto mb-4" :class="avatarColor(contactoActivo.role_id)">{{ iniciales(contactoActivo.nombre) }}</span>
                <p class="text-sm font-semibold text-ink-800">Empieza la conversación con {{ primerNombre(contactoActivo.nombre) }}</p>
                <p class="text-xs text-ink-400 mt-1">Envía un mensaje, una foto, un documento o una nota de voz.</p>
              </div>

              <TransitionGroup v-else :key="contactoActivo.id" name="msg" tag="div" class="flex flex-col">
                <template v-for="item in itemsConversacion" :key="item.key">
                  <div v-if="item.tipo === 'fecha'" class="sticky top-1 z-10 flex justify-center my-3">
                    <span class="date-pill">{{ item.label }}</span>
                  </div>
                  <div v-else class="msg-row flex items-end gap-2"
                    :class="[item.propio ? 'justify-end' : 'justify-start', item.inicioGrupo ? 'mt-2' : 'mt-0.5',
                             { 'is-selected': acciones?.msg === item.msg }]"
                    @contextmenu="abrirAcciones(item.msg, $event, item.propio)"
                    @touchstart.passive="lpInicio(item.msg, $event, item.propio)" @touchmove.passive="lpCancelar"
                    @touchend="lpFin" @touchcancel="lpCancelar" @click.capture="tragarClick">
                    <span v-if="!item.propio" class="w-7 flex-shrink-0 hidden sm:block">
                      <span v-if="item.finGrupo" class="avatar w-7 h-7 text-[10px]"
                        :class="avatarColor(item.msg.de_role_id || contactoActivo.role_id)">
                        {{ iniciales(item.msg.de_nombre || contactoActivo.nombre) }}
                      </span>
                    </span>
                    <div class="flex-1 min-w-0 flex flex-col" :class="item.propio ? 'items-end' : 'items-start'">
                      <div class="flex items-center gap-1 max-w-full" :class="item.propio ? 'flex-row-reverse' : ''">
                        <MessageBubble :msg="item.msg" :propio="item.propio" :fin-grupo="item.finGrupo"
                          @open="abrirVisor" @retry="m => chat.reintentar(contactoActivo.id, m._cid)"
                          @discard="m => chat.descartar(contactoActivo.id, m._cid)" />
                        <!-- Opciones (aparece al pasar el cursor) -->
                        <button v-if="item.msg.id && !item.msg._estado" class="msg-more" aria-label="Opciones del mensaje"
                          @click.stop="abrirAcciones(item.msg, $event, item.propio)">
                          <ChevronDown class="w-4 h-4" :stroke-width="2.4" />
                        </button>
                      </div>
                    </div>
                  </div>
                </template>
              </TransitionGroup>
            </div>
          </div>

          <Transition name="pop">
            <button v-if="showScrollBtn" @click="scrollToBottom(true)"
              class="absolute right-4 sm:right-6 bottom-24 z-20 w-10 h-10 rounded-full bg-white shadow-float border border-black/[0.06]
                     grid place-items-center text-ink-600 hover:text-steel-600 transition-colors"
              aria-label="Ir al último mensaje">
              <ChevronDown class="w-5 h-5" :stroke-width="2" />
              <span v-if="nuevosSinVer" class="unread-badge absolute -top-1.5 -right-1.5">{{ nuevosSinVer }}</span>
            </button>
          </Transition>

          <ChatComposer ref="composerRef" :key="contactoActivo.id"
            :placeholder="`Mensaje para ${primerNombre(contactoActivo.nombre)}`"
            @send-text="enviarTexto" @files="agregarArchivos" @voice="enviarNotaVoz"
            @error="msg => toast.add({ type: 'error', message: msg })" />

          <!-- Soltar archivos -->
          <Transition name="fade">
            <div v-if="arrastrando" class="drop-zone">
              <div class="drop-card">
                <UploadCloud class="w-10 h-10 text-steel-600" :stroke-width="1.6" />
                <p class="text-base font-semibold text-ink-900 mt-3">Suelta para enviar a {{ primerNombre(contactoActivo.nombre) }}</p>
                <p class="text-xs text-ink-400 mt-1">Fotos, videos, GIFs y documentos</p>
              </div>
            </div>
          </Transition>

          <!-- Vista previa de adjuntos -->
          <AttachmentPreview v-if="adjuntos.length" :items="adjuntos" :destinatario="contactoActivo.nombre"
            @send="enviarAdjuntos" @cancel="cancelarAdjuntos" @remove="quitarAdjunto" @add-more="inputMasRef?.click()" />
          <input ref="inputMasRef" type="file" multiple class="hidden" @change="e => { agregarArchivos([...e.target.files]); e.target.value = '' }" />
        </div>

        <!-- Panel de información: multimedia, documentos y enlaces -->
        <Transition name="panel">
          <aside v-if="panelAbierto" class="info-panel">
            <MediaPanel :contacto="contactoActivo" :me-id="auth.user?.id" :version="mensajesActuales.length"
              @close="panelAbierto = false" @open="({ items, index }) => abrirVisorCon(items, index)" />
          </aside>
        </Transition>
      </template>
    </section>

    <!-- Acciones de un mensaje y confirmación de eliminar -->
    <MessageMenu v-if="acciones" :msg="acciones.msg" :anchor="acciones.anchor" :sheet="acciones.sheet"
      @close="acciones = null" @copy="copiarMensaje" @download="descargarMensaje" @delete="m => (porEliminar = m)" />
    <DeleteMessageDialog v-if="porEliminar" :msg="porEliminar" :ocupado="eliminando"
      @close="porEliminar = null" @confirm="confirmarEliminar" />

    <!-- Visor de fotos y videos -->
    <MediaViewer v-if="visor" :items="visor.items" :start="visor.index" @close="visor = null" />

    <div v-if="menu" class="fixed inset-0 z-30" @click="menu = null" aria-hidden="true"></div>

    <BottomNav v-if="!contactoActivo" />

    <!-- ══ CONFIRMAR: vaciar esta conversación ══ -->
    <Teleport to="body">
      <Transition name="modal">
        <div v-if="showConfirmVaciarChat"
          class="fixed inset-0 bg-black/40 z-[80] flex items-end sm:items-center justify-center p-4"
          @mousedown.self="showConfirmVaciarChat = false">
          <div class="bg-white rounded-2xl shadow-modal w-full max-w-sm p-6 text-center" role="alertdialog" aria-modal="true" @click.stop>
            <div class="w-14 h-14 bg-red-50 rounded-2xl flex items-center justify-center mx-auto mb-4">
              <MessageCircle class="w-7 h-7 text-red-500" :stroke-width="1.75" />
            </div>
            <h3 class="font-bold text-ink-900 text-lg mb-1">Vaciar conversación</h3>
            <p class="text-sm text-ink-500 mb-6">
              Se quitarán de tu vista todos los mensajes y archivos con
              <strong class="text-ink-800">{{ contactoActivo?.nombre }}</strong>.
              La otra persona conservará su historial.
            </p>
            <div class="flex gap-3">
              <button @click="showConfirmVaciarChat = false" class="btn-secondary flex-1 justify-center">Cancelar</button>
              <button @click="vaciarEsteChat" class="flex-1 bg-red-600 text-white rounded-xl py-2.5 text-sm font-semibold hover:bg-red-700 transition-colors">
                Vaciar chat
              </button>
            </div>
          </div>
        </div>
      </Transition>
    </Teleport>

    <!-- ══ CONFIRMAR: vaciar todo el historial ══ -->
    <Teleport to="body">
      <Transition name="modal">
        <div v-if="showConfirmVaciarTodo"
          class="fixed inset-0 bg-black/40 z-[80] flex items-end sm:items-center justify-center p-4"
          @mousedown.self="showConfirmVaciarTodo = false">
          <div class="bg-white rounded-2xl shadow-modal w-full max-w-sm p-6 text-center" role="alertdialog" aria-modal="true" @click.stop>
            <div class="w-14 h-14 bg-red-50 rounded-2xl flex items-center justify-center mx-auto mb-4">
              <Trash2 class="w-7 h-7 text-red-500" :stroke-width="1.75" />
            </div>
            <h3 class="font-bold text-ink-900 text-lg mb-1">Vaciar todo el historial</h3>
            <p class="text-sm text-ink-500 mb-6">
              Se quitarán de tu vista <strong class="text-ink-800">todas tus conversaciones</strong>. Las demás personas conservarán su historial. Esta acción no se puede deshacer.
            </p>
            <div class="flex gap-3">
              <button @click="showConfirmVaciarTodo = false" class="btn-secondary flex-1 justify-center">Cancelar</button>
              <button @click="vaciarTodoElChat" class="flex-1 bg-red-600 text-white rounded-xl py-2.5 text-sm font-semibold hover:bg-red-700 transition-colors">
                Vaciar todo
              </button>
            </div>
          </div>
        </div>
      </Transition>
    </Teleport>
  </div>
</template>

<script setup>
import { ref, computed, watch, nextTick, onMounted, onBeforeUnmount, inject } from 'vue'
import {
  ChevronLeft, ChevronDown, Trash2, Search, SearchX, XCircle, MessageCircle,
  MoreVertical, CheckCheck, Users, Images, UploadCloud,
} from 'lucide-vue-next'
import { useRouter }           from 'vue-router'
import { useAuthStore }        from '../../stores/auth.js'
import { useChatStore }        from '../../stores/chat.js'
import { useWebSocketStore }   from '../../stores/websocket.js'
import { fuzzyFilter }         from '../../utils/fuzzy.js'
import {
  LIMITES, tipoDeArchivo, prepararImagen, prepararGif, prepararVideo, formatBytes,
} from '../../utils/chatMedia.js'
import BottomNav         from '../../components/shared/BottomNav.vue'
import MessageBubble     from '../../components/chat/MessageBubble.vue'
import ChatComposer      from '../../components/chat/ChatComposer.vue'
import AttachmentPreview from '../../components/chat/AttachmentPreview.vue'
import MediaViewer       from '../../components/chat/MediaViewer.vue'
import MediaPanel        from '../../components/chat/MediaPanel.vue'
import MessageMenu       from '../../components/chat/MessageMenu.vue'
import DeleteMessageDialog from '../../components/chat/DeleteMessageDialog.vue'

const router  = useRouter()
const auth    = useAuthStore()
const chat    = useChatStore()
const wsStore = useWebSocketStore()
const toast   = inject('toast', { add: () => {} })

const busqueda          = ref('')
const messagesContainer = ref(null)
const composerRef       = ref(null)
const inputMasRef       = ref(null)
const contactoActivo    = ref(null)
const menu              = ref(null)   // 'lista' | 'conv' | null
const loadingContactos  = ref(true)
const loadingConv       = ref(false)
const showScrollBtn     = ref(false)
const nuevosSinVer      = ref(0)
const panelAbierto      = ref(false)
const visor             = ref(null)   // { items, index }
const adjuntos          = ref([])
const arrastrando       = ref(false)

// ── Navegación ─────────────────────────────────────────────────────────────
function volverAtras() {
  const u = auth.user
  if (u?.role_id === 1)                        router.push('/admin')
  else if (u?.role_id === 3)                   router.push('/conductor')
  else if (u?.departamento === 'ventas')       router.push('/ventas')
  else if (u?.departamento === 'produccion')   router.push('/produccion')
  else if (u?.departamento === 'contabilidad') router.push('/contabilidad')
  else router.push('/')
}

function cerrarConversacion() {
  cancelarAdjuntos()
  contactoActivo.value = null
  panelAbierto.value = false
  chat.conversacionActiva = null
}

// ── Lista ordenada ─────────────────────────────────────────────────────────
const contactosOrdenados = computed(() => {
  const lista = fuzzyFilter(chat.contactos, busqueda.value, ['nombre', 'email', 'departamento'])
  if (busqueda.value) return lista
  return [...lista].sort((a, b) => {
    const ta = a.ultimo_at ? new Date(a.ultimo_at).getTime() : 0
    const tb = b.ultimo_at ? new Date(b.ultimo_at).getTime() : 0
    if (tb !== ta) return tb - ta
    return (a.nombre || '').localeCompare(b.nombre || '', 'es')
  })
})

// ── Conversación activa ────────────────────────────────────────────────────
const mensajesActuales = computed(() => {
  if (!contactoActivo.value) return []
  return chat.conversaciones[contactoActivo.value.id] || []
})

const GRUPO_MS = 5 * 60 * 1000
const itemsConversacion = computed(() => {
  const out  = []
  const msgs = mensajesActuales.value
  let diaPrevio = null
  msgs.forEach((msg, i) => {
    const dia = new Date(msg.created_at).toDateString()
    if (dia !== diaPrevio) {
      out.push({ tipo: 'fecha', key: `d-${dia}`, label: fechaLabel(msg.created_at) })
      diaPrevio = dia
    }
    const mismoGrupo = (a, b) => a && b && a.de_usuario_id === b.de_usuario_id
      && Math.abs(new Date(b.created_at) - new Date(a.created_at)) < GRUPO_MS
      && new Date(a.created_at).toDateString() === new Date(b.created_at).toDateString()
    out.push({
      tipo: 'msg',
      key: msg._cid ? `p-${msg._cid}` : `m-${msg.id ?? i}`,
      msg,
      propio: esPropio(msg),
      inicioGrupo: !mismoGrupo(msgs[i - 1], msg),
      finGrupo:    !mismoGrupo(msg, msgs[i + 1]),
    })
  })
  return out
})

// ── Scroll ─────────────────────────────────────────────────────────────────
function cercaDelFinal() {
  const el = messagesContainer.value
  return !el || el.scrollHeight - el.scrollTop - el.clientHeight < 120
}
function onScroll() {
  const cerca = cercaDelFinal()
  showScrollBtn.value = !cerca
  if (cerca) nuevosSinVer.value = 0
}
function scrollToBottom(smooth = false) {
  const el = messagesContainer.value
  if (!el) return
  el.scrollTo({ top: el.scrollHeight, behavior: smooth ? 'smooth' : 'auto' })
  nuevosSinVer.value = 0
}

watch(() => mensajesActuales.value.length, async (len, prevLen) => {
  const estabaAbajo = cercaDelFinal()
  await nextTick()
  const ultimo = mensajesActuales.value[len - 1]
  if (!prevLen || estabaAbajo || (ultimo && esPropio(ultimo))) {
    scrollToBottom(!!prevLen)
  } else if (len > prevLen) {
    nuevosSinVer.value += len - prevLen
    showScrollBtn.value = true
  }
})

// ── Abrir conversación ─────────────────────────────────────────────────────
async function abrirConversacion(contacto) {
  if (contactoActivo.value?.id === contacto.id) return
  cancelarAdjuntos()
  contactoActivo.value = contacto
  showScrollBtn.value = false
  nuevosSinVer.value = 0
  loadingConv.value = true
  try {
    await chat.fetchConversacion(contacto.id)
  } finally {
    loadingConv.value = false
  }
  await nextTick()
  scrollToBottom()
  if (window.matchMedia('(min-width: 768px)').matches) composerRef.value?.focus()
}

// ── Enviar texto ───────────────────────────────────────────────────────────
function enviarTexto(texto) {
  if (!texto.trim() || !contactoActivo.value) return
  if (wsStore.connected === false) {
    toast.add({ type: 'error', message: 'Sin conexión en tiempo real. Reintentando…' })
  }
  chat.enviarMensaje(wsStore, contactoActivo.value.id, texto)
}

// ── Adjuntos: validar, preparar (comprimir / miniaturas) y previsualizar ────
let seq = 0
function agregarArchivos(files) {
  for (const file of files) {
    const tipo = tipoDeArchivo(file)
    if (file.size > LIMITES[tipo]) {
      toast.add({ type: 'error', title: 'Archivo demasiado grande', message: `${file.name} pesa ${formatBytes(file.size)}. El máximo para este tipo es ${formatBytes(LIMITES[tipo])}.` })
      continue
    }
    const visual = ['imagen', 'gif', 'video'].includes(tipo)
    const item = {
      key: `a${++seq}`, file, tipo, nombre: file.name || 'archivo', caption: '',
      url: visual ? URL.createObjectURL(file) : null,
      thumbUrl: null,
      preparando: visual, blob: file, thumb: null, ancho: null, alto: null, duracion: null,
    }
    adjuntos.value.push(item)
    if (visual) preparar(item)
  }
}

async function preparar(item) {
  const it = adjuntos.value.find(a => a.key === item.key)
  if (!it) return
  try {
    const fn = { imagen: prepararImagen, gif: prepararGif, video: prepararVideo }[it.tipo]
    const r = await fn(it.file)
    Object.assign(it, { blob: r.blob, thumb: r.thumb, ancho: r.ancho, alto: r.alto, duracion: r.duracion ?? null })
    if (r.thumb) it.thumbUrl = URL.createObjectURL(r.thumb)
    else if (it.tipo !== 'video') it.thumbUrl = it.url
  } catch {
    // Si no se pudo procesar (formato raro), se envía como documento
    it.tipo = 'documento'
    it.thumbUrl = null
  } finally {
    it.preparando = false
  }
}

function liberar(it) {
  if (it.url) URL.revokeObjectURL(it.url)
  if (it.thumbUrl && it.thumbUrl !== it.url) URL.revokeObjectURL(it.thumbUrl)
}
function quitarAdjunto(i) {
  const [it] = adjuntos.value.splice(i, 1)
  if (it) liberar(it)
}
function cancelarAdjuntos() {
  adjuntos.value.forEach(liberar)
  adjuntos.value = []
}

async function enviarAdjuntos() {
  const paraId = contactoActivo.value?.id
  if (!paraId) return
  const lista = adjuntos.value
  adjuntos.value = []
  await nextTick()
  scrollToBottom()
  // En orden, uno por mensaje (como WhatsApp)
  for (const it of lista) {
    const envio = chat.enviarArchivo(paraId, {
      blob: it.blob, tipo: it.tipo, nombre: it.blob?.name || it.nombre, caption: it.caption?.trim(),
      thumb: it.thumb, ancho: it.ancho, alto: it.alto, duracion: it.duracion,
    })
    liberar(it)
    await envio
  }
}

function enviarNotaVoz({ blob, duracion }) {
  if (!contactoActivo.value) return
  chat.enviarArchivo(contactoActivo.value.id, { blob, tipo: 'audio', nombre: blob.name, duracion, notaVoz: true })
}

// ── Arrastrar y soltar ─────────────────────────────────────────────────────
let profundidadDrag = 0
function onDragEnter(e) {
  if (![...(e.dataTransfer?.types || [])].includes('Files')) return
  profundidadDrag++
  arrastrando.value = true
}
function onDragLeave() {
  profundidadDrag = Math.max(0, profundidadDrag - 1)
  if (!profundidadDrag) arrastrando.value = false
}
function onDrop(e) {
  profundidadDrag = 0
  arrastrando.value = false
  const files = [...(e.dataTransfer?.files || [])]
  if (files.length) agregarArchivos(files)
}

// ── Acciones sobre un mensaje: copiar, descargar, eliminar ─────────────────
const acciones    = ref(null)   // { msg, anchor, sheet }
const porEliminar = ref(null)
const eliminando  = ref(false)
const esTactil    = window.matchMedia('(hover: none)').matches

function abrirAcciones(msg, e, propio) {
  if (!msg.id || msg._estado) return
  e?.preventDefault?.()
  if (esTactil || e?.type === 'touchstart') {
    acciones.value = { msg, sheet: true }
    return
  }
  // Ancla: el botón de opciones o el punto del clic derecho
  let anchor
  if (e?.type === 'contextmenu') {
    anchor = { x: e.clientX, y: e.clientY, yTop: e.clientY, right: false }
  } else {
    const r = e.currentTarget.getBoundingClientRect()
    anchor = { x: propio ? r.right : r.left, y: r.bottom, yTop: r.top, right: propio }
  }
  acciones.value = { msg, anchor, sheet: false }
}

// Mantener presionado (celular) → hoja de acciones
let lpTimer = null, lpDisparado = false, lpPos = null
function lpInicio(msg, e, propio) {
  lpCancelar()
  lpDisparado = false
  lpPos = { x: e.touches[0].clientX, y: e.touches[0].clientY }
  lpTimer = setTimeout(() => {
    lpDisparado = true
    navigator.vibrate?.(12)
    abrirAcciones(msg, { type: 'touchstart' }, propio)
  }, 450)
}
function lpCancelar(e) {
  if (e?.touches && lpPos) {
    const t = e.touches[0]
    if (Math.abs(t.clientX - lpPos.x) < 8 && Math.abs(t.clientY - lpPos.y) < 8) return
  }
  clearTimeout(lpTimer)
  lpTimer = null
}
function lpFin() { clearTimeout(lpTimer); lpTimer = null }
// Evita que la pulsación larga además abra la foto o el enlace
function tragarClick(e) {
  if (lpDisparado) { e.stopPropagation(); e.preventDefault(); lpDisparado = false }
}

async function copiarMensaje(msg) {
  try {
    await navigator.clipboard.writeText(msg.mensaje || '')
    toast.add({ type: 'success', message: 'Texto copiado' })
  } catch {
    toast.add({ type: 'error', message: 'No se pudo copiar' })
  }
}
function descargarMensaje(msg) {
  const u = msg.archivo?.url
  if (!u) return
  const a = document.createElement('a')
  a.href = u.startsWith('blob:') ? u : `${u}${u.includes('?') ? '&' : '?'}dl=1`
  a.download = msg.archivo?.nombre || ''
  a.rel = 'noopener'
  document.body.appendChild(a)
  a.click()
  a.remove()
}

async function confirmarEliminar(para) {
  const msg = porEliminar.value
  if (!msg || !contactoActivo.value) return
  eliminando.value = true
  try {
    await chat.eliminarMensaje(contactoActivo.value.id, msg, para)
    porEliminar.value = null
    toast.add({ type: 'success', message: para === 'todos' ? 'Mensaje eliminado para todos' : 'Mensaje eliminado para ti' })
  } catch (err) {
    toast.add({ type: 'error', message: err.message })
  } finally {
    eliminando.value = false
  }
}

// ── Visor ──────────────────────────────────────────────────────────────────
function abrirVisor(msg) {
  const items = mensajesActuales.value
    .filter(m => ['imagen', 'gif', 'video'].includes(m.tipo) && m.archivo && !m._estado && !m.eliminado)
    .map(m => ({ ...m, propio: esPropio(m), de_nombre: m.de_nombre || (esPropio(m) ? auth.user?.nombre : contactoActivo.value?.nombre) }))
  const index = items.findIndex(m => (m.id && m.id === msg.id))
  abrirVisorCon(items, Math.max(0, index))
}
function abrirVisorCon(items, index) {
  if (items.length) visor.value = { items, index }
}

// ── Helpers ────────────────────────────────────────────────────────────────
function esPropio(msg) { return msg.de_usuario_id === auth.user?.id }
function iniciales(nombre) { return (nombre || '?').trim().split(/\s+/).map(w => w[0]).join('').toUpperCase().slice(0, 2) }
function primerNombre(nombre) { return (nombre || '').trim().split(/\s+/)[0] || '' }
function avatarColor(roleId) { return { 1: 'bg-ink-900', 2: 'bg-steel-600', 3: 'bg-emerald-600' }[roleId] || 'bg-ink-400' }
function rolLabel(c) {
  if (c.role_id === 1) return 'Administrador'
  if (c.role_id === 3) return 'Conductor'
  const deptos = { ventas: 'Ventas', produccion: 'Producción', contabilidad: 'Contabilidad' }
  if (c.departamento) return deptos[c.departamento] || c.departamento.charAt(0).toUpperCase() + c.departamento.slice(1)
  return 'Colaborador'
}
function formatHour(ts) { return ts ? new Date(ts).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' }) : '' }
function formatListTime(ts) {
  if (!ts) return ''
  const d = new Date(ts), hoy = new Date()
  const ayer = new Date(); ayer.setDate(hoy.getDate() - 1)
  if (d.toDateString() === hoy.toDateString())  return formatHour(ts)
  if (d.toDateString() === ayer.toDateString()) return 'Ayer'
  if ((hoy - d) / 86400000 < 7) return d.toLocaleDateString('es', { weekday: 'long' })
  return d.toLocaleDateString('es', { day: '2-digit', month: '2-digit', year: '2-digit' })
}
function fechaLabel(ts) {
  if (!ts) return ''
  const d = new Date(ts), hoy = new Date()
  const ayer = new Date(); ayer.setDate(hoy.getDate() - 1)
  if (d.toDateString() === hoy.toDateString())  return 'Hoy'
  if (d.toDateString() === ayer.toDateString()) return 'Ayer'
  const opts = { weekday: 'long', day: 'numeric', month: 'long' }
  if (d.getFullYear() !== hoy.getFullYear()) opts.year = 'numeric'
  return d.toLocaleDateString('es', opts)
}

// ── Vaciar ─────────────────────────────────────────────────────────────────
const showConfirmVaciarChat = ref(false)
const showConfirmVaciarTodo = ref(false)

async function vaciarEsteChat() {
  if (!contactoActivo.value) return
  try {
    await chat.limpiarConversacion(contactoActivo.value.id)
    panelAbierto.value = false
    toast.add({ type: 'success', message: 'Chat vaciado' })
  } catch {
    toast.add({ type: 'error', message: 'No se pudo vaciar la conversación' })
  } finally {
    showConfirmVaciarChat.value = false
  }
}
async function vaciarTodoElChat() {
  try {
    await chat.limpiarTodas()
    cerrarConversacion()
    toast.add({ type: 'success', title: 'Mensajes eliminados', message: 'Se eliminó todo el historial de mensajes.' })
  } catch {
    toast.add({ type: 'error', message: 'No se pudo eliminar el historial' })
  } finally {
    showConfirmVaciarTodo.value = false
  }
}

// ── Teclado: Esc cierra lo que esté encima ─────────────────────────────────
function onKeydown(e) {
  if (e.key !== 'Escape') return
  if (visor.value || adjuntos.value.length || acciones.value || porEliminar.value) return // lo manejan sus propios componentes
  if (menu.value) menu.value = null
  else if (showConfirmVaciarChat.value) showConfirmVaciarChat.value = false
  else if (showConfirmVaciarTodo.value) showConfirmVaciarTodo.value = false
  else if (panelAbierto.value) panelAbierto.value = false
  else if (contactoActivo.value) cerrarConversacion()
}

onMounted(async () => {
  window.addEventListener('keydown', onKeydown)
  try { await chat.fetchContactos() } finally { loadingContactos.value = false }
})
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
  cancelarAdjuntos()
  chat.conversacionActiva = null
})
</script>

<style scoped>
.chat-header { padding-top: env(safe-area-inset-top); }

/* Sin "display" aquí: así las clases responsive (md:hidden) siguen funcionando */
.icon-btn {
  width: 40px;
  height: 40px;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  border-radius: 12px;
  color: #65656f;
  transition: background-color .15s, color .15s;
}
.icon-btn:hover { background: #f7f7f8; color: #111114; }
.icon-btn:focus-visible { outline: none; box-shadow: 0 0 0 3px rgba(13, 137, 203, .3); }

.search-field {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 40px;
  padding: 0 12px;
  border-radius: 12px;
  background: #f4f4f6;
  border: 1px solid transparent;
  transition: border-color .2s, background-color .2s, box-shadow .2s;
}
.search-field:focus-within {
  background: #fff;
  border-color: #0D89CB;
  box-shadow: 0 0 0 3px rgba(13, 137, 203, .12);
}
.search-field input::-webkit-search-cancel-button { display: none; }

.contact-row {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 0 12px 0 14px;
  text-align: left;
  position: relative;
  transition: background-color .15s;
}
.contact-row:hover { background: #f8f8f9; }
.contact-row:focus-visible { outline: none; background: #f1f7fc; }
.contact-row.active { background: #EBF5FB; }
.contact-row.active::before {
  content: '';
  position: absolute;
  left: 0; top: 10px; bottom: 10px;
  width: 3px;
  border-radius: 0 3px 3px 0;
  background: #0D89CB;
}

.avatar {
  display: grid;
  place-items: center;
  flex-shrink: 0;
  border-radius: 999px;
  color: #fff;
  font-weight: 700;
  letter-spacing: .02em;
}
.unread-badge {
  min-width: 20px;
  height: 20px;
  padding: 0 6px;
  display: inline-grid;
  place-items: center;
  flex-shrink: 0;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 700;
  color: #fff;
  background: #0D89CB;
}

.chat-wallpaper {
  background-color: #F3F5F7;
  background-image: radial-gradient(rgba(13, 137, 203, .07) 1px, transparent 1.2px);
  background-size: 18px 18px;
}
.date-pill {
  padding: 4px 12px;
  border-radius: 999px;
  font-size: 11.5px;
  font-weight: 600;
  color: #4a4a53;
  background: rgba(255, 255, 255, .92);
  box-shadow: 0 1px 2px rgba(0, 0, 0, .06);
  backdrop-filter: blur(6px);
}
.date-pill::first-letter { text-transform: uppercase; }

/* Panel de información: columna a la derecha en pantallas grandes, encima en el resto */
.info-panel {
  position: absolute;
  inset: 0;
  z-index: 45;
  background: #fff;
}
@media (min-width: 1280px) {
  .info-panel {
    position: relative;
    inset: auto;
    width: 360px;
    flex-shrink: 0;
    border-left: 1px solid rgba(0, 0, 0, .06);
  }
}

.drop-zone {
  position: absolute;
  inset: 0;
  z-index: 40;
  display: grid;
  place-items: center;
  padding: 24px;
  background: rgba(235, 245, 251, .86);
  backdrop-filter: blur(2px);
}
.drop-card {
  width: 100%;
  max-width: 420px;
  padding: 36px 24px;
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  border-radius: 20px;
  border: 2px dashed #0D89CB;
  background: #fff;
  pointer-events: none;
}

.dropdown {
  position: absolute;
  top: calc(100% + 4px);
  z-index: 40;
  min-width: 250px;
  padding: 6px;
  border-radius: 14px;
  background: #fff;
  border: 1px solid rgba(0, 0, 0, .06);
  box-shadow: 0 12px 32px rgba(0, 0, 0, .12);
  transform-origin: top right;
}
.dropdown-item {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  border-radius: 10px;
  font-size: 14px;
  font-weight: 500;
  color: #333339;
  text-align: left;
  transition: background-color .15s;
}
.dropdown-item:hover:not(:disabled) { background: #f4f6f8; }
.dropdown-item.danger { color: #dc2626; }
.dropdown-item.danger:hover:not(:disabled) { background: #fef2f2; }
.dropdown-item:disabled { opacity: .4; cursor: not-allowed; }

/* Botón de opciones del mensaje: visible al pasar el cursor (oculto en táctil) */
.msg-more {
  width: 28px;
  height: 28px;
  flex-shrink: 0;
  display: grid;
  place-items: center;
  border-radius: 999px;
  color: #65656f;
  background: #fff;
  box-shadow: 0 1px 3px rgba(0, 0, 0, .12);
  opacity: 0;
  transform: scale(.85);
  transition: opacity .12s, transform .12s;
}
.msg-row:hover .msg-more, .msg-more:focus-visible, .msg-row.is-selected .msg-more { opacity: 1; transform: scale(1); }
.msg-more:hover { color: #0D89CB; }
@media (hover: none) { .msg-more { display: none; } }
.msg-row.is-selected { background: rgba(13, 137, 203, .08); border-radius: 12px; }
.msg-row { -webkit-touch-callout: none; transition: background-color .15s; }

.skeleton {
  background: linear-gradient(90deg, #eeeef1 0%, #f7f7f9 50%, #eeeef1 100%);
  background-size: 200% 100%;
  animation: shimmer 1.3s ease-in-out infinite;
}
@keyframes shimmer { from { background-position: 200% 0; } to { background-position: -200% 0; } }

.msg-enter-active { transition: opacity .22s ease, transform .28s cubic-bezier(.16, 1, .3, 1); }
.msg-enter-from   { opacity: 0; transform: translateY(8px) scale(.98); }
.pop-enter-active, .pop-leave-active { transition: opacity .15s ease, transform .18s cubic-bezier(.16, 1, .3, 1); }
.pop-enter-from, .pop-leave-to       { opacity: 0; transform: scale(.94); }
.fade-enter-active, .fade-leave-active { transition: opacity .15s ease; }
.fade-enter-from, .fade-leave-to       { opacity: 0; }
.panel-enter-active, .panel-leave-active { transition: transform .26s cubic-bezier(.16, 1, .3, 1), opacity .2s ease; }
.panel-enter-from, .panel-leave-to       { transform: translateX(24px); opacity: 0; }

@media (prefers-reduced-motion: reduce) {
  .msg-enter-active, .pop-enter-active, .pop-leave-active, .panel-enter-active, .panel-leave-active { transition: none; }
  .skeleton { animation: none; }
}
</style>
