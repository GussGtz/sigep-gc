<template>
  <!-- Reproductor compacto para notas de voz y audios (estilo WhatsApp) -->
  <div class="audio" :class="{ own }">
    <button type="button" class="play" @click="toggle" :aria-label="playing ? 'Pausar' : 'Reproducir'">
      <Loader2 v-if="cargando" class="w-5 h-5 animate-spin" :stroke-width="2.2" />
      <Pause v-else-if="playing" class="w-5 h-5" fill="currentColor" :stroke-width="0" />
      <Play v-else class="w-5 h-5 ml-0.5" fill="currentColor" :stroke-width="0" />
    </button>

    <div class="flex-1 min-w-0">
      <!-- Barras tipo onda (decorativas y deterministas) con progreso -->
      <div class="wave" ref="waveRef" @click="seek" @keydown="teclado" role="slider" tabindex="0"
        :aria-valuemin="0" :aria-valuemax="Math.round(total)" :aria-valuenow="Math.round(actual)" aria-label="Posición del audio">
        <span v-for="(h, i) in barras" :key="i" class="bar"
          :class="{ on: (i + 0.5) / barras.length <= progreso }" :style="{ height: `${h}%` }"></span>
      </div>
      <div class="flex items-center justify-between mt-1 text-[11px] tabular-nums opacity-75">
        <span>{{ formatDuration(playing || actual ? actual : total) }}</span>
        <span v-if="notaVoz" class="inline-flex items-center gap-0.5"><Mic class="w-3 h-3" :stroke-width="2.4" /></span>
      </div>
    </div>

    <audio ref="audioRef" :src="src" preload="metadata"
      @loadedmetadata="onMeta" @durationchange="onMeta" @timeupdate="onTime"
      @ended="onEnded" @waiting="cargando = true" @playing="cargando = false"></audio>
  </div>
</template>

<script setup>
import { ref, computed, onBeforeUnmount } from 'vue'
import { Play, Pause, Mic, Loader2 } from 'lucide-vue-next'
import { formatDuration } from '../../utils/chatMedia.js'

const props = defineProps({
  src:      { type: String, required: true },
  duracion: { type: Number, default: null },
  notaVoz:  { type: Boolean, default: false },
  own:      { type: Boolean, default: false },
  seed:     { type: [Number, String], default: 1 },
})

const audioRef = ref(null)
const waveRef  = ref(null)
const playing  = ref(false)
const cargando = ref(false)
const actual   = ref(0)
const totalReal = ref(null)

const total    = computed(() => totalReal.value || props.duracion || 0)
const progreso = computed(() => (total.value ? actual.value / total.value : 0))

// Alturas pseudoaleatorias estables por mensaje
const barras = computed(() => {
  let x = String(props.seed).split('').reduce((a, c) => a * 31 + c.charCodeAt(0), 7) >>> 0
  return Array.from({ length: 32 }, () => {
    x = (x * 1103515245 + 12345) >>> 0
    return 25 + (x % 75)
  })
})

// Solo un audio sonando a la vez en toda la app
const BUS = (window.__tarseoAudioBus ||= new EventTarget())
function onOtroAudio(e) { if (e.detail !== audioRef.value) audioRef.value?.pause() }
BUS.addEventListener('play', onOtroAudio)
onBeforeUnmount(() => BUS.removeEventListener('play', onOtroAudio))

async function toggle() {
  const a = audioRef.value
  if (!a) return
  if (a.paused) {
    BUS.dispatchEvent(new CustomEvent('play', { detail: a }))
    cargando.value = true
    try { await a.play(); playing.value = true } catch { /* ignorado */ } finally { cargando.value = false }
  } else {
    a.pause()
    playing.value = false
  }
}
function onMeta() {
  const d = audioRef.value?.duration
  if (Number.isFinite(d) && d > 0) totalReal.value = d
}
function onTime() {
  actual.value = audioRef.value?.currentTime || 0
  if (audioRef.value?.paused) playing.value = false
}
function onEnded() { playing.value = false; actual.value = 0 }

function seek(e) {
  const a = audioRef.value
  if (!a || !total.value) return
  const r = waveRef.value.getBoundingClientRect()
  a.currentTime = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * total.value
  actual.value = a.currentTime
}
function teclado(e) {
  const a = audioRef.value
  if (!a) return
  if (e.key === 'ArrowRight') a.currentTime = Math.min(total.value, a.currentTime + 5)
  else if (e.key === 'ArrowLeft') a.currentTime = Math.max(0, a.currentTime - 5)
  else if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); toggle() }
}
</script>

<style scoped>
.audio {
  display: flex;
  align-items: center;
  gap: 10px;
  width: min(280px, 64vw);
  padding: 2px 0;
}
.play {
  width: 40px;
  height: 40px;
  flex-shrink: 0;
  display: grid;
  place-items: center;
  border-radius: 999px;
  color: #fff;
  background: #0D89CB;
  transition: transform .15s;
}
.play:active { transform: scale(.92); }
.own .play { background: #fff; color: #0D89CB; }

.wave {
  height: 26px;
  display: flex;
  align-items: center;
  gap: 2px;
  cursor: pointer;
  border-radius: 6px;
}
.wave:focus-visible { outline: none; box-shadow: 0 0 0 2px rgba(13, 137, 203, .35); }
.bar {
  flex: 1;
  min-width: 2px;
  border-radius: 2px;
  background: #c9ced6;
  transition: background-color .15s;
}
.bar.on { background: #0D89CB; }
.own .bar    { background: rgba(255, 255, 255, .4); }
.own .bar.on { background: #fff; }
</style>
