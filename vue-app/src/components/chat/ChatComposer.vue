<template>
  <footer class="composer-bar flex-shrink-0 bg-white border-t border-black/[0.06] px-2 sm:px-6 lg:px-10 pt-2.5 pb-input-bar">
    <div class="max-w-3xl mx-auto relative">

      <!-- Selector de emojis -->
      <Transition name="pop">
        <div v-if="emojiAbierto" class="emoji-pop" ref="emojiPopRef">
          <div v-if="emojiCargando" class="h-full grid place-items-center text-ink-400">
            <Loader2 class="w-6 h-6 animate-spin" :stroke-width="2" />
          </div>
          <div ref="emojiHost" class="h-full"></div>
        </div>
      </Transition>

      <!-- Menú de adjuntos -->
      <Transition name="pop">
        <div v-if="adjAbierto" class="attach-pop" role="menu">
          <button class="attach-item" role="menuitem" @click="elegir('media')">
            <span class="attach-ico bg-violet-500"><Images class="w-5 h-5" :stroke-width="2" /></span>
            <span><b>Fotos y videos</b><small>Incluye GIFs · hasta 25 MB</small></span>
          </button>
          <button v-if="esMovil" class="attach-item" role="menuitem" @click="elegir('camara')">
            <span class="attach-ico bg-rose-500"><Camera class="w-5 h-5" :stroke-width="2" /></span>
            <span><b>Cámara</b><small>Toma una foto ahora</small></span>
          </button>
          <button class="attach-item" role="menuitem" @click="elegir('doc')">
            <span class="attach-ico bg-steel-600"><FileText class="w-5 h-5" :stroke-width="2" /></span>
            <span><b>Documento</b><small>PDF, Excel, planos… · hasta 20 MB</small></span>
          </button>
        </div>
      </Transition>

      <!-- ── Grabando nota de voz ── -->
      <div v-if="grabando" class="flex items-center gap-2 h-[44px]">
        <button type="button" class="icon-round text-red-500 hover:bg-red-50" @click="cancelarGrabacion" aria-label="Descartar nota de voz">
          <Trash2 class="w-5 h-5" :stroke-width="2" />
        </button>
        <div class="flex-1 flex items-center gap-3 h-full px-4 rounded-full bg-ink-50">
          <span class="rec-dot"></span>
          <span class="text-[15px] font-medium text-ink-800 tabular-nums">{{ formatDuration(segundos) }}</span>
          <span class="text-sm text-ink-400 truncate">Grabando nota de voz…</span>
        </div>
        <button type="button" class="send-btn" @click="detenerGrabacion(true)" aria-label="Enviar nota de voz">
          <SendHorizontal class="w-5 h-5" :stroke-width="2.2" />
        </button>
      </div>

      <!-- ── Normal ── -->
      <div v-else class="flex items-end gap-1.5 sm:gap-2">
        <div class="composer flex-1">
          <button type="button" class="icon-inline" :class="{ on: emojiAbierto }" @click="toggleEmoji" aria-label="Emojis" :aria-expanded="emojiAbierto">
            <Smile class="w-[22px] h-[22px]" :stroke-width="1.9" />
          </button>
          <textarea
            ref="textareaRef"
            v-model="texto"
            rows="1"
            :placeholder="placeholder"
            aria-label="Escribe un mensaje"
            @keydown.enter.exact="onEnter"
            @input="autoResize"
            @paste="onPaste"
            class="flex-1 min-w-0 resize-none bg-transparent text-[15px] text-ink-900 placeholder-ink-400 leading-snug
                   focus:outline-none max-h-36 overflow-y-auto py-[11px]"
          ></textarea>
          <button type="button" class="icon-inline" :class="{ on: adjAbierto }" @click="toggleAdj" aria-label="Adjuntar archivo" :aria-expanded="adjAbierto">
            <Paperclip class="w-[21px] h-[21px] -rotate-45" :stroke-width="1.9" />
          </button>
        </div>

        <Transition name="swap" mode="out-in">
          <button v-if="texto.trim()" key="send" type="button" class="send-btn" @click="enviarTexto" aria-label="Enviar mensaje">
            <SendHorizontal class="w-5 h-5" :stroke-width="2.2" />
          </button>
          <button v-else key="mic" type="button" class="send-btn" @click="iniciarGrabacion" :disabled="!puedeGrabar"
            :aria-label="puedeGrabar ? 'Grabar nota de voz' : 'Tu navegador no permite grabar audio'">
            <Mic class="w-5 h-5" :stroke-width="2.2" />
          </button>
        </Transition>
      </div>

      <p class="hidden md:block text-[11px] text-ink-300 mt-1.5 pl-4">
        Enter para enviar · Shift + Enter para nueva línea · Arrastra o pega archivos para adjuntarlos
      </p>
    </div>

    <!-- Entradas de archivo ocultas -->
    <input ref="inMedia" type="file" accept="image/*,video/*" multiple class="hidden" @change="onFiles" />
    <input ref="inCam"   type="file" accept="image/*" capture="environment" class="hidden" @change="onFiles" />
    <input ref="inDoc"   type="file" multiple class="hidden" @change="onFiles" />

    <!-- Cerrar popovers al tocar fuera -->
    <div v-if="emojiAbierto || adjAbierto" class="fixed inset-0 z-[35]" @click="cerrarPops" aria-hidden="true"></div>
  </footer>
</template>

<script setup>
import { ref, computed, nextTick, onBeforeUnmount } from 'vue'
import { Smile, Paperclip, SendHorizontal, Mic, Trash2, Images, Camera, FileText, Loader2 } from 'lucide-vue-next'
import { formatDuration } from '../../utils/chatMedia.js'

const props = defineProps({
  placeholder: { type: String, default: 'Escribe un mensaje' },
})
const emit = defineEmits(['send-text', 'files', 'voice', 'error'])

const texto        = ref('')
const textareaRef  = ref(null)
const emojiAbierto = ref(false)
const emojiCargando = ref(false)
const emojiHost    = ref(null)
const adjAbierto   = ref(false)
const inMedia = ref(null), inCam = ref(null), inDoc = ref(null)
const esMovil = window.matchMedia('(pointer: coarse)').matches
const puedeGrabar = computed(() => !!(navigator.mediaDevices?.getUserMedia && window.MediaRecorder))

defineExpose({ focus: () => textareaRef.value?.focus(), clear: () => { texto.value = '' } })

// ── Texto ─────────────────────────────────────────────────────────────────
function onEnter(e) {
  if (esMovil) return // en móvil Enter hace salto de línea (como WhatsApp)
  e.preventDefault()
  enviarTexto()
}
function enviarTexto() {
  if (!texto.value.trim()) return
  emit('send-text', texto.value)
  texto.value = ''
  nextTick(() => {
    if (textareaRef.value) textareaRef.value.style.height = 'auto'
    textareaRef.value?.focus()
  })
}
function autoResize(e) {
  const el = e.target || textareaRef.value
  el.style.height = 'auto'
  el.style.height = Math.min(el.scrollHeight, 144) + 'px'
}
function onPaste(e) {
  const files = [...(e.clipboardData?.files || [])]
  if (files.length) {
    e.preventDefault()
    emit('files', files)
  }
}

// ── Emojis (emoji-picker-element, carga diferida y en español) ────────────
let picker = null
async function toggleEmoji() {
  adjAbierto.value = false
  emojiAbierto.value = !emojiAbierto.value
  if (!emojiAbierto.value) return
  await nextTick()
  if (!picker) {
    emojiCargando.value = true
    try {
      const [{ Picker }, { default: es }, { default: dataSource }] = await Promise.all([
        import('emoji-picker-element'),
        import('emoji-picker-element/i18n/es'),
        // Datos en español de México, servidos por Tarseo (sin depender de un CDN externo)
        import('emoji-picker-element-data/es-mx/cldr/data.json?url'),
      ])
      picker = new Picker({ locale: 'es-mx', i18n: es, dataSource })
      picker.classList.add('light', 'tarseo-emoji')
      picker.addEventListener('emoji-click', (ev) => insertarEmoji(ev.detail.unicode))
    } catch {
      emit('error', 'No se pudieron cargar los emojis.')
      emojiAbierto.value = false
      return
    } finally {
      emojiCargando.value = false
    }
  }
  emojiHost.value?.appendChild(picker)
}
function insertarEmoji(emoji) {
  const el = textareaRef.value
  if (!el || !emoji) return
  const ini = el.selectionStart ?? texto.value.length
  const fin = el.selectionEnd ?? texto.value.length
  texto.value = texto.value.slice(0, ini) + emoji + texto.value.slice(fin)
  nextTick(() => {
    const pos = ini + emoji.length
    el.setSelectionRange(pos, pos)
    if (!esMovil) el.focus()
    autoResize({ target: el })
  })
}

// ── Adjuntos ──────────────────────────────────────────────────────────────
function toggleAdj() { emojiAbierto.value = false; adjAbierto.value = !adjAbierto.value }
function cerrarPops() { emojiAbierto.value = false; adjAbierto.value = false }
function elegir(tipo) {
  adjAbierto.value = false
  ;({ media: inMedia, camara: inCam, doc: inDoc })[tipo].value?.click()
}
function onFiles(e) {
  const files = [...(e.target.files || [])]
  e.target.value = '' // permite volver a elegir el mismo archivo
  if (files.length) emit('files', files)
}

// ── Notas de voz ──────────────────────────────────────────────────────────
const grabando = ref(false)
const segundos = ref(0)
let recorder = null, stream = null, trozos = [], timer = null, inicio = 0, enviarAlTerminar = false
const MAX_SEG = 300

function mimeAudio() {
  const opciones = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm', 'audio/ogg;codecs=opus']
  return opciones.find(t => window.MediaRecorder?.isTypeSupported?.(t)) || ''
}

async function iniciarGrabacion() {
  cerrarPops()
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
  } catch {
    emit('error', 'Permite el acceso al micrófono para grabar notas de voz.')
    return
  }
  const mime = mimeAudio()
  recorder = new MediaRecorder(stream, mime ? { mimeType: mime, audioBitsPerSecond: 32000 } : undefined)
  trozos = []
  recorder.ondataavailable = (e) => { if (e.data?.size) trozos.push(e.data) }
  recorder.onstop = () => {
    const dur = (Date.now() - inicio) / 1000
    stream?.getTracks().forEach(t => t.stop())
    stream = null
    if (enviarAlTerminar && dur >= 0.7 && trozos.length) {
      const tipo = recorder.mimeType || mime || 'audio/webm'
      const ext = tipo.includes('mp4') ? 'm4a' : tipo.includes('ogg') ? 'ogg' : 'webm'
      emit('voice', { blob: new File(trozos, `nota-de-voz.${ext}`, { type: tipo.split(';')[0] }), duracion: dur })
    }
    trozos = []
  }
  inicio = Date.now()
  segundos.value = 0
  recorder.start(250)
  grabando.value = true
  timer = setInterval(() => {
    segundos.value = (Date.now() - inicio) / 1000
    if (segundos.value >= MAX_SEG) detenerGrabacion(true)
  }, 200)
}
function detenerGrabacion(enviar) {
  enviarAlTerminar = enviar
  clearInterval(timer)
  grabando.value = false
  if (recorder && recorder.state !== 'inactive') recorder.stop()
}
function cancelarGrabacion() { detenerGrabacion(false) }

onBeforeUnmount(() => {
  if (grabando.value) detenerGrabacion(false)
  stream?.getTracks().forEach(t => t.stop())
})
</script>

<style scoped>
.composer {
  display: flex;
  align-items: flex-end;
  min-height: 44px;
  padding: 0 4px;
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
.icon-inline {
  width: 38px;
  height: 42px;
  flex-shrink: 0;
  display: grid;
  place-items: center;
  border-radius: 999px;
  color: #8a8a95;
  transition: color .15s;
}
.icon-inline:hover, .icon-inline.on { color: #0D89CB; }
.icon-round {
  width: 44px;
  height: 44px;
  flex-shrink: 0;
  display: grid;
  place-items: center;
  border-radius: 999px;
  transition: background-color .15s;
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
  transition: transform .2s cubic-bezier(.34, 1.56, .64, 1), opacity .2s;
}
.send-btn:hover:not(:disabled)  { transform: scale(1.06); }
.send-btn:active:not(:disabled) { transform: scale(.94); }
.send-btn:disabled { opacity: .35; box-shadow: none; cursor: not-allowed; }
.send-btn:focus-visible { outline: none; box-shadow: 0 0 0 4px rgba(13, 137, 203, .3); }

.rec-dot {
  width: 10px;
  height: 10px;
  flex-shrink: 0;
  border-radius: 999px;
  background: #ef4444;
  animation: rec 1.2s ease-in-out infinite;
}
@keyframes rec { 50% { opacity: .25; } }

/* Popovers */
.emoji-pop, .attach-pop {
  position: absolute;
  bottom: calc(100% + 10px);
  z-index: 40;
  border-radius: 18px;
  background: #fff;
  border: 1px solid rgba(0, 0, 0, .06);
  box-shadow: 0 16px 40px rgba(0, 0, 0, .14);
  overflow: hidden;
  transform-origin: bottom left;
}
.emoji-pop { left: 0; width: min(360px, calc(100vw - 16px)); height: 380px; }
.attach-pop { right: 52px; width: 270px; padding: 6px; transform-origin: bottom right; }
.attach-item {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 9px 10px;
  border-radius: 12px;
  text-align: left;
  transition: background-color .15s;
}
.attach-item:hover { background: #f5f7f9; }
.attach-item b { display: block; font-size: 14px; font-weight: 600; color: #111114; }
.attach-item small { display: block; font-size: 12px; color: #8a8a95; }
.attach-ico {
  width: 40px;
  height: 40px;
  flex-shrink: 0;
  display: grid;
  place-items: center;
  border-radius: 999px;
  color: #fff;
}

:deep(emoji-picker.tarseo-emoji) {
  width: 100%;
  height: 100%;
  --border-size: 0;
  --background: #fff;
  --input-border-radius: 10px;
  --input-border-color: #e3e3e7;
  --input-font-size: 14px;
  --indicator-color: #0D89CB;
  --outline-color: rgba(13, 137, 203, .4);
  --button-active-background: #EBF5FB;
  --button-hover-background: #f4f4f6;
  --category-font-color: #65656f;
  --emoji-size: 1.45rem;
  --num-columns: 8;
}

.pop-enter-active, .pop-leave-active { transition: opacity .15s ease, transform .2s cubic-bezier(.16, 1, .3, 1); }
.pop-enter-from, .pop-leave-to       { opacity: 0; transform: translateY(6px) scale(.97); }
.swap-enter-active, .swap-leave-active { transition: transform .14s ease, opacity .14s ease; }
.swap-enter-from, .swap-leave-to       { transform: scale(.6); opacity: 0; }

@media (prefers-reduced-motion: reduce) {
  .pop-enter-active, .pop-leave-active, .swap-enter-active, .swap-leave-active { transition: none; }
  .rec-dot { animation: none; }
}
</style>
