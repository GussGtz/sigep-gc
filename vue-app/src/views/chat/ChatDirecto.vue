<template>
  <!--
    Mensajes directos — estilo mensajería (WhatsApp / Telegram) con el lenguaje visual de Tarseo.
      · Móvil (< md): una vista a la vez (lista ↔ conversación), con BottomNav en la lista.
      · Escritorio (≥ md): dos paneles, lista a la izquierda y conversación a la derecha.
  -->
  <div class="chat-root h-[100dvh] flex bg-surface overflow-hidden">

    <!-- ══════════ PANEL: LISTA DE CONVERSACIONES ══════════ -->
    <aside
      class="flex-col w-full md:w-[340px] lg:w-[380px] md:flex-shrink-0 bg-white md:border-r border-black/[0.06]"
      :class="contactoActivo ? 'hidden md:flex' : 'flex'">

      <!-- Encabezado -->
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
          <!-- Menú de la lista -->
          <div class="relative">
            <button @click="menu = menu === 'lista' ? null : 'lista'" class="icon-btn flex"
              aria-label="Más opciones" :aria-expanded="menu === 'lista'">
              <MoreVertical class="w-5 h-5" :stroke-width="2" />
            </button>
            <Transition name="pop">
              <div v-if="menu === 'lista'" class="dropdown right-0">
                <button class="dropdown-item text-red-600" :disabled="!chat.contactos.length"
                  @click="menu = null; showConfirmVaciarTodo = true">
                  <Trash2 class="w-4 h-4" :stroke-width="2" /> Vaciar todo el historial
                </button>
              </div>
            </Transition>
          </div>
        </div>

        <!-- Búsqueda -->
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

      <!-- Lista -->
      <div class="flex-1 overflow-y-auto pb-nav md:pb-2">
        <!-- Cargando -->
        <template v-if="loadingContactos && !chat.contactos.length">
          <div v-for="n in 7" :key="n" class="flex items-center gap-3 px-4 py-3">
            <div class="w-12 h-12 rounded-full skeleton"></div>
            <div class="flex-1 space-y-2">
              <div class="h-3 w-2/5 rounded skeleton"></div>
              <div class="h-3 w-4/5 rounded skeleton"></div>
            </div>
          </div>
        </template>

        <!-- Sin contactos / sin resultados -->
        <div v-else-if="!contactosOrdenados.length" class="px-8 py-16 text-center">
          <div class="w-14 h-14 mx-auto mb-4 rounded-2xl bg-steel-50 text-steel-600 grid place-items-center">
            <component :is="busqueda ? SearchX : Users" class="w-7 h-7" :stroke-width="1.75" />
          </div>
          <p class="text-sm font-semibold text-ink-800">{{ busqueda ? 'Sin resultados' : 'Aún no hay contactos' }}</p>
          <p class="text-xs text-ink-400 mt-1">
            {{ busqueda ? `No encontramos a nadie con “${busqueda}”.` : 'Cuando haya más usuarios activos aparecerán aquí.' }}
          </p>
        </div>

        <!-- Conversaciones -->
        <ul v-else role="list">
          <li v-for="c in contactosOrdenados" :key="c.id">
            <button @click="abrirConversacion(c)"
              class="contact-row group"
              :class="{ active: contactoActivo?.id === c.id }"
              :aria-current="contactoActivo?.id === c.id ? 'true' : undefined">
              <span class="avatar w-12 h-12 text-[15px]" :class="avatarColor(c.role_id)">
                {{ iniciales(c.nombre) }}
              </span>
              <span class="flex-1 min-w-0 py-3 border-b border-black/[0.05] group-last:border-transparent">
                <span class="flex items-baseline justify-between gap-2">
                  <span class="text-[15px] truncate" :class="c.unread_count ? 'font-bold text-ink-900' : 'font-semibold text-ink-800'">
                    {{ c.nombre }}
                  </span>
                  <span v-if="c.ultimo_at" class="text-[11px] flex-shrink-0"
                    :class="c.unread_count ? 'text-steel-600 font-semibold' : 'text-ink-400'">
                    {{ formatListTime(c.ultimo_at) }}
                  </span>
                </span>
                <span class="flex items-center justify-between gap-2 mt-0.5">
                  <span class="text-[13px] truncate" :class="c.unread_count ? 'text-ink-700 font-medium' : 'text-ink-400'">
                    <template v-if="c.ultimo_mensaje">{{ c.ultimo_mensaje }}</template>
                    <span v-else class="text-ink-400">{{ rolLabel(c) }}</span>
                  </span>
                  <span v-if="c.unread_count > 0" class="unread-badge">
                    {{ c.unread_count > 99 ? '99+' : c.unread_count }}
                  </span>
                </span>
              </span>
            </button>
          </li>
        </ul>
      </div>
    </aside>

    <!-- ══════════ PANEL: CONVERSACIÓN ══════════ -->
    <section class="flex-1 min-w-0 flex-col relative"
      :class="contactoActivo ? 'flex' : 'hidden md:flex'">

      <!-- Estado vacío (escritorio, sin conversación abierta) -->
      <div v-if="!contactoActivo" class="flex-1 grid place-items-center chat-wallpaper">
        <div class="text-center px-8 max-w-sm">
          <img src="/brand/tarseo-mark.png" alt="" class="w-24 h-24 mx-auto mb-5 opacity-90 select-none" draggable="false" />
          <h2 class="text-lg font-bold text-ink-900">Mensajes de tu equipo</h2>
          <p class="text-sm text-ink-400 mt-1.5 leading-relaxed">
            Elige una conversación para coordinar pedidos, producción y entregas en tiempo real.
          </p>
        </div>
      </div>

      <template v-else>
        <!-- Encabezado de la conversación -->
        <header class="chat-header flex-shrink-0 bg-white border-b border-black/[0.06]">
          <div class="h-14 flex items-center gap-2 px-2">
            <button @click="cerrarConversacion" class="icon-btn flex md:hidden" aria-label="Volver a la lista">
              <ChevronLeft class="w-5 h-5" :stroke-width="2" />
            </button>
            <span class="avatar w-9 h-9 text-xs ml-1 md:ml-2" :class="avatarColor(contactoActivo.role_id)">
              {{ iniciales(contactoActivo.nombre) }}
            </span>
            <div class="flex-1 min-w-0 leading-tight">
              <p class="text-[15px] font-semibold text-ink-900 truncate">{{ contactoActivo.nombre }}</p>
              <p class="text-xs text-ink-400 truncate">{{ rolLabel(contactoActivo) }}</p>
            </div>
            <div class="relative">
              <button @click="menu = menu === 'conv' ? null : 'conv'" class="icon-btn flex"
                aria-label="Opciones de la conversación" :aria-expanded="menu === 'conv'">
                <MoreVertical class="w-5 h-5" :stroke-width="2" />
              </button>
              <Transition name="pop">
                <div v-if="menu === 'conv'" class="dropdown right-0">
                  <button class="dropdown-item text-red-600" :disabled="!mensajesActuales.length"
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

            <!-- Cargando -->
            <div v-if="loadingConv && !mensajesActuales.length" class="space-y-3 py-2">
              <div v-for="(w, n) in [52, 38, 64, 30, 46]" :key="n" class="flex" :class="n % 2 ? 'justify-end' : 'justify-start'">
                <div class="h-9 rounded-2xl skeleton" :style="{ width: `${w}%` }"></div>
              </div>
            </div>

            <!-- Conversación vacía -->
            <div v-else-if="!mensajesActuales.length" class="py-16 text-center">
              <span class="avatar w-16 h-16 text-xl mx-auto mb-4" :class="avatarColor(contactoActivo.role_id)">
                {{ iniciales(contactoActivo.nombre) }}
              </span>
              <p class="text-sm font-semibold text-ink-800">Empieza la conversación con {{ primerNombre(contactoActivo.nombre) }}</p>
              <p class="text-xs text-ink-400 mt-1">Los mensajes llegan al instante.</p>
            </div>

            <!-- Mensajes agrupados -->
            <TransitionGroup v-else :key="contactoActivo.id" name="msg" tag="div" class="flex flex-col">
              <template v-for="item in itemsConversacion" :key="item.key">
                <!-- Separador de fecha -->
                <div v-if="item.tipo === 'fecha'" class="sticky top-1 z-10 flex justify-center my-3">
                  <span class="date-pill">{{ item.label }}</span>
                </div>

                <!-- Burbuja -->
                <div v-else class="flex items-end gap-2"
                  :class="[item.propio ? 'justify-end' : 'justify-start', item.inicioGrupo ? 'mt-2' : 'mt-0.5']">
                  <!-- Avatar solo en el último mensaje del grupo (otros) -->
                  <span v-if="!item.propio" class="w-7 flex-shrink-0 hidden sm:block">
                    <span v-if="item.finGrupo" class="avatar w-7 h-7 text-[10px]"
                      :class="avatarColor(item.msg.de_role_id || contactoActivo.role_id)">
                      {{ iniciales(item.msg.de_nombre || contactoActivo.nombre) }}
                    </span>
                  </span>

                  <div class="bubble" :class="[item.propio ? 'bubble-own' : 'bubble-other', { tail: item.finGrupo }]">
                    <span class="whitespace-pre-wrap break-words">{{ item.msg.mensaje }}</span>
                    <!-- espacio reservado para que la hora no tape el texto -->
                    <span class="inline-block" :class="item.propio ? 'w-[62px]' : 'w-[42px]'" aria-hidden="true"></span>
                    <span class="bubble-meta">
                      {{ formatHour(item.msg.created_at) }}
                      <template v-if="item.propio">
                        <CheckCheck v-if="item.msg.leido" class="w-3.5 h-3.5 text-[#9BE3FF]" :stroke-width="2.4" aria-label="Leído" />
                        <Check v-else class="w-3.5 h-3.5 opacity-80" :stroke-width="2.4" aria-label="Enviado" />
                      </template>
                    </span>
                  </div>
                </div>
              </template>
            </TransitionGroup>
          </div>
        </div>

        <!-- Botón ir al final -->
        <Transition name="pop">
          <button v-if="showScrollBtn" @click="scrollToBottom(true)"
            class="absolute right-4 sm:right-6 bottom-24 w-10 h-10 rounded-full bg-white shadow-float border border-black/[0.06]
                   grid place-items-center text-ink-600 hover:text-steel-600 transition-colors"
            aria-label="Ir al último mensaje">
            <ChevronDown class="w-5 h-5" :stroke-width="2" />
            <span v-if="nuevosSinVer" class="unread-badge absolute -top-1.5 -right-1.5">{{ nuevosSinVer }}</span>
          </button>
        </Transition>

        <!-- Redactor -->
        <footer class="flex-shrink-0 bg-white/95 backdrop-blur border-t border-black/[0.06] px-3 sm:px-6 lg:px-10 pt-2.5 pb-input-bar">
          <div class="max-w-3xl mx-auto flex items-end gap-2">
            <div class="composer flex-1">
              <textarea
                ref="textareaRef"
                v-model="texto"
                rows="1"
                :placeholder="`Mensaje para ${primerNombre(contactoActivo.nombre)}`"
                aria-label="Escribe un mensaje"
                @keydown.enter.exact.prevent="enviar"
                @input="autoResize"
                class="w-full resize-none bg-transparent text-[15px] text-ink-900 placeholder-ink-400 leading-snug
                       focus:outline-none max-h-36 overflow-y-auto py-[11px]"
              ></textarea>
            </div>
            <button @click="enviar" :disabled="!texto.trim()" class="send-btn" aria-label="Enviar mensaje">
              <SendHorizontal class="w-5 h-5" :stroke-width="2.2" />
            </button>
          </div>
          <p class="hidden md:block max-w-3xl mx-auto text-[11px] text-ink-300 mt-1.5 pl-4">
            Enter para enviar · Shift + Enter para nueva línea
          </p>
        </footer>
      </template>
    </section>

    <!-- Cierra menús al hacer clic fuera -->
    <div v-if="menu" class="fixed inset-0 z-30" @click="menu = null" aria-hidden="true"></div>

    <!-- Navegación inferior (móvil, solo en la lista) -->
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
              Se eliminarán todos los mensajes con
              <strong class="text-ink-800">{{ contactoActivo?.nombre }}</strong>.
              Esta acción no se puede deshacer.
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
              Se eliminarán <strong class="text-ink-800">todos tus mensajes</strong> enviados y recibidos con todos los contactos. Esta acción no se puede deshacer.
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
  ChevronLeft, ChevronDown, Trash2, Search, SearchX, XCircle, SendHorizontal, MessageCircle,
  MoreVertical, Check, CheckCheck, Users,
} from 'lucide-vue-next'
import { useRouter }           from 'vue-router'
import { useAuthStore }        from '../../stores/auth.js'
import { useChatStore }        from '../../stores/chat.js'
import { useWebSocketStore }   from '../../stores/websocket.js'
import { fuzzyFilter }         from '../../utils/fuzzy.js'
import BottomNav               from '../../components/shared/BottomNav.vue'

const router  = useRouter()
const auth    = useAuthStore()
const chat    = useChatStore()
const wsStore = useWebSocketStore()
const toast   = inject('toast', { add: () => {} })

const busqueda          = ref('')
const texto             = ref('')
const messagesContainer = ref(null)
const textareaRef       = ref(null)
const contactoActivo    = ref(null)
const menu              = ref(null)   // 'lista' | 'conv' | null
const loadingContactos  = ref(true)
const loadingConv       = ref(false)
const showScrollBtn     = ref(false)
const nuevosSinVer      = ref(0)

// ── Navegación ─────────────────────────────────────────────────────────────
function volverAtras() {
  const u = auth.user
  if (u?.role_id === 1)                    router.push('/admin')
  else if (u?.role_id === 3)               router.push('/conductor')
  else if (u?.departamento === 'ventas')   router.push('/ventas')
  else if (u?.departamento === 'produccion')   router.push('/produccion')
  else if (u?.departamento === 'contabilidad') router.push('/contabilidad')
  else router.push('/')
}

function cerrarConversacion() {
  contactoActivo.value = null
  chat.conversacionActiva = null
}

// ── Lista: filtrada y ordenada (no leídos y más recientes primero) ──────────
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

// Mensajes + separadores de fecha, con agrupación de mensajes consecutivos
// del mismo autor (menos de 5 min entre ellos), como en WhatsApp/Telegram.
const GRUPO_MS = 5 * 60 * 1000
const itemsConversacion = computed(() => {
  const out  = []
  const msgs = mensajesActuales.value
  let diaPrevio = null
  msgs.forEach((msg, i) => {
    const fecha = new Date(msg.created_at)
    const dia   = fecha.toDateString()
    if (dia !== diaPrevio) {
      out.push({ tipo: 'fecha', key: `d-${dia}`, label: fechaLabel(msg.created_at) })
      diaPrevio = dia
    }
    const prev = msgs[i - 1]
    const next = msgs[i + 1]
    const mismoGrupo = (a, b) => a && b && a.de_usuario_id === b.de_usuario_id
      && Math.abs(new Date(b.created_at) - new Date(a.created_at)) < GRUPO_MS
      && new Date(a.created_at).toDateString() === new Date(b.created_at).toDateString()
    out.push({
      tipo: 'msg',
      key: `m-${msg.id ?? i}`,
      msg,
      propio: esPropio(msg),
      inicioGrupo: !mismoGrupo(prev, msg),
      finGrupo:    !mismoGrupo(msg, next),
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

// Nuevo mensaje: baja solo si el usuario ya estaba al final o si lo envió él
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
  contactoActivo.value = contacto
  texto.value = ''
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
  // En escritorio, el cursor va directo al redactor
  if (window.matchMedia('(min-width: 768px)').matches) textareaRef.value?.focus()
}

// ── Enviar ─────────────────────────────────────────────────────────────────
function enviar() {
  if (!texto.value.trim() || !contactoActivo.value) return
  chat.enviarMensaje(wsStore, contactoActivo.value.id, texto.value)
  texto.value = ''
  nextTick(() => {
    if (textareaRef.value) textareaRef.value.style.height = 'auto'
    textareaRef.value?.focus()
  })
}

function autoResize(e) {
  const el = e.target
  el.style.height = 'auto'
  el.style.height = Math.min(el.scrollHeight, 144) + 'px'
}

// ── Helpers visuales ───────────────────────────────────────────────────────
function esPropio(msg) {
  return msg.de_usuario_id === auth.user?.id
}

function iniciales(nombre) {
  return (nombre || '?').trim().split(/\s+/).map(w => w[0]).join('').toUpperCase().slice(0, 2)
}

function primerNombre(nombre) {
  return (nombre || '').trim().split(/\s+/)[0] || ''
}

// Mismos colores por rol que el resto del sistema
function avatarColor(roleId) {
  return {
    1: 'bg-ink-900',
    2: 'bg-steel-600',
    3: 'bg-emerald-600',
  }[roleId] || 'bg-ink-400'
}

function rolLabel(c) {
  if (c.role_id === 1) return 'Administrador'
  if (c.role_id === 3) return 'Conductor'
  const deptos = { ventas: 'Ventas', produccion: 'Producción', contabilidad: 'Contabilidad' }
  if (c.departamento) return deptos[c.departamento] || c.departamento.charAt(0).toUpperCase() + c.departamento.slice(1)
  return 'Colaborador'
}

// Hora en la lista: hoy → 14:32, ayer → Ayer, esta semana → lunes, antes → 12/11/26
function formatListTime(ts) {
  if (!ts) return ''
  const d = new Date(ts)
  const hoy = new Date()
  const ayer = new Date(); ayer.setDate(hoy.getDate() - 1)
  if (d.toDateString() === hoy.toDateString())  return formatHour(ts)
  if (d.toDateString() === ayer.toDateString()) return 'Ayer'
  if ((hoy - d) / 86400000 < 7) return d.toLocaleDateString('es', { weekday: 'long' })
  return d.toLocaleDateString('es', { day: '2-digit', month: '2-digit', year: '2-digit' })
}

function formatHour(ts) {
  if (!ts) return ''
  return new Date(ts).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' })
}

function fechaLabel(ts) {
  if (!ts) return ''
  const d    = new Date(ts)
  const hoy  = new Date()
  const ayer = new Date(); ayer.setDate(hoy.getDate() - 1)
  if (d.toDateString() === hoy.toDateString())  return 'Hoy'
  if (d.toDateString() === ayer.toDateString()) return 'Ayer'
  const opts = { weekday: 'long', day: 'numeric', month: 'long' }
  if (d.getFullYear() !== hoy.getFullYear()) opts.year = 'numeric'
  return d.toLocaleDateString('es', opts)
}

// ── Vaciar conversaciones ──────────────────────────────────────────────────
const showConfirmVaciarChat = ref(false)
const showConfirmVaciarTodo = ref(false)

async function vaciarEsteChat() {
  if (!contactoActivo.value) return
  try {
    await chat.limpiarConversacion(contactoActivo.value.id)
    toast.add({ type: 'success', message: 'Conversación eliminada' })
  } catch {
    toast.add({ type: 'error', message: 'No se pudo vaciar la conversación' })
  } finally {
    showConfirmVaciarChat.value = false
  }
}

async function vaciarTodoElChat() {
  try {
    await chat.limpiarTodas()
    contactoActivo.value = null
    toast.add({ type: 'success', title: 'Mensajes eliminados', message: 'Se eliminó todo el historial de mensajes.' })
  } catch {
    toast.add({ type: 'error', message: 'No se pudo eliminar el historial' })
  } finally {
    showConfirmVaciarTodo.value = false
  }
}

// ── Teclado: Esc cierra menús o la conversación ────────────────────────────
function onKeydown(e) {
  if (e.key !== 'Escape') return
  if (menu.value) menu.value = null
  else if (showConfirmVaciarChat.value) showConfirmVaciarChat.value = false
  else if (showConfirmVaciarTodo.value) showConfirmVaciarTodo.value = false
  else if (contactoActivo.value) cerrarConversacion()
}

onMounted(async () => {
  window.addEventListener('keydown', onKeydown)
  try {
    await chat.fetchContactos()
  } finally {
    loadingContactos.value = false
  }
})
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
  chat.conversacionActiva = null
})
</script>

<style scoped>
/* Encabezados: respetan la barra de estado en iPhone/Android instalada */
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

/* ── Búsqueda ── */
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

/* ── Fila de contacto ── */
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

/* ── Fondo de la conversación: punteado sutil en el tono del sistema ── */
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
  text-transform: capitalize;
}

/* ── Burbujas ── */
.bubble {
  position: relative;
  max-width: min(78%, 560px);
  padding: 7px 10px 7px 12px;
  border-radius: 18px;
  font-size: 15px;
  line-height: 1.38;
  box-shadow: 0 1px 1.5px rgba(0, 0, 0, .07);
}
.bubble-own   { background: #0D89CB; color: #fff; }
.bubble-other { background: #fff;    color: #111114; }
/* Esquina "cola" solo en el último mensaje del grupo */
.bubble-own.tail   { border-bottom-right-radius: 6px; }
.bubble-other.tail { border-bottom-left-radius: 6px; }

.bubble-meta {
  position: absolute;
  right: 10px;
  bottom: 5px;
  display: inline-flex;
  align-items: center;
  gap: 3px;
  font-size: 11px;
  line-height: 1;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
.bubble-own .bubble-meta   { color: rgba(255, 255, 255, .78); }
.bubble-other .bubble-meta { color: #8a8a95; }

/* ── Redactor ── */
.composer {
  display: flex;
  align-items: flex-end;
  min-height: 44px;
  padding: 0 16px;
  border-radius: 22px;
  background: #f4f4f6;
  border: 1px solid transparent;
  transition: border-color .2s, background-color .2s, box-shadow .2s;
}
.composer:focus-within {
  background: #fff;
  border-color: #0D89CB;
  box-shadow: 0 0 0 3px rgba(13, 137, 203, .12);
}
.send-btn {
  width: 44px;
  height: 44px;
  flex-shrink: 0;
  display: grid;
  place-items: center;
  border-radius: 999px;
  color: #fff;
  background: linear-gradient(135deg, #0F8ACB 0%, #00659C 100%);
  box-shadow: 0 4px 12px -2px rgba(13, 137, 203, .45);
  transition: transform .2s cubic-bezier(.34, 1.56, .64, 1), opacity .2s, box-shadow .2s;
}
.send-btn:hover:not(:disabled) { transform: scale(1.06); }
.send-btn:active:not(:disabled) { transform: scale(.94); }
.send-btn:disabled { opacity: .35; box-shadow: none; transform: scale(.9); cursor: default; }
.send-btn:focus-visible { outline: none; box-shadow: 0 0 0 4px rgba(13, 137, 203, .3); }

/* ── Menú desplegable ── */
.dropdown {
  position: absolute;
  top: calc(100% + 4px);
  z-index: 40;
  min-width: 230px;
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
  text-align: left;
  transition: background-color .15s;
}
.dropdown-item:hover:not(:disabled) { background: #fef2f2; }
.dropdown-item:disabled { opacity: .4; cursor: not-allowed; }

/* ── Esqueletos de carga ── */
.skeleton {
  background: linear-gradient(90deg, #eeeef1 0%, #f7f7f9 50%, #eeeef1 100%);
  background-size: 200% 100%;
  animation: shimmer 1.3s ease-in-out infinite;
}
@keyframes shimmer { from { background-position: 200% 0; } to { background-position: -200% 0; } }

/* ── Animaciones ── */
.msg-enter-active { transition: opacity .22s ease, transform .28s cubic-bezier(.16, 1, .3, 1); }
.msg-enter-from   { opacity: 0; transform: translateY(8px) scale(.98); }

.pop-enter-active, .pop-leave-active { transition: opacity .15s ease, transform .18s cubic-bezier(.16, 1, .3, 1); }
.pop-enter-from, .pop-leave-to       { opacity: 0; transform: scale(.94); }

@media (prefers-reduced-motion: reduce) {
  .msg-enter-active, .pop-enter-active, .pop-leave-active, .send-btn { transition: none; }
  .skeleton { animation: none; }
}
</style>
