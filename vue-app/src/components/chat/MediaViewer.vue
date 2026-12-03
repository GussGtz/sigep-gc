<template>
  <Teleport to="body">
    <Transition name="viewer" appear>
      <div class="viewer" role="dialog" aria-modal="true" aria-label="Visor de multimedia"
        @touchstart.passive="touchStart" @touchend.passive="touchEnd">

        <!-- Barra superior -->
        <header class="viewer-bar">
          <div class="flex items-center gap-3 min-w-0">
            <span class="w-9 h-9 rounded-full grid place-items-center text-xs font-bold text-white flex-shrink-0"
              :class="actual?.propio ? 'bg-steel-600' : 'bg-white/15'">
              {{ iniciales(actual?.de_nombre || (actual?.propio ? 'Tú' : '')) }}
            </span>
            <div class="min-w-0 leading-tight">
              <p class="text-sm font-semibold text-white truncate">{{ actual?.propio ? 'Tú' : actual?.de_nombre }}</p>
              <p class="text-xs text-white/60 truncate">{{ fechaLarga(actual?.created_at) }}</p>
            </div>
          </div>
          <div class="flex items-center gap-1">
            <span class="hidden sm:inline text-xs text-white/60 mr-2 tabular-nums">{{ index + 1 }} / {{ items.length }}</span>
            <a v-if="urlDescarga" :href="urlDescarga" :download="actual?.archivo?.nombre || true" class="vbtn" aria-label="Descargar">
              <Download class="w-5 h-5" :stroke-width="2" />
            </a>
            <button class="vbtn" @click="$emit('close')" aria-label="Cerrar visor"><X class="w-6 h-6" :stroke-width="2" /></button>
          </div>
        </header>

        <!-- Contenido -->
        <div class="viewer-stage" @click.self="$emit('close')">
          <button v-if="index > 0" class="nav left" @click="ir(-1)" aria-label="Anterior">
            <ChevronLeft class="w-7 h-7" :stroke-width="2" />
          </button>

          <Transition :name="direccion > 0 ? 'slide-next' : 'slide-prev'" mode="out-in">
            <div :key="clave" class="max-w-full max-h-full flex flex-col items-center justify-center gap-3 px-2">
              <video v-if="actual?.tipo === 'video'" :src="src" controls autoplay playsinline
                :poster="actual?._localThumb || actual?.archivo?.thumb_url || undefined"
                class="viewer-media rounded-lg bg-black"></video>
              <img v-else :src="src" alt="" class="viewer-media select-none" draggable="false" />
              <p v-if="actual?.mensaje" class="max-w-2xl text-center text-sm text-white/90 whitespace-pre-wrap px-4">{{ actual.mensaje }}</p>
            </div>
          </Transition>

          <button v-if="index < items.length - 1" class="nav right" @click="ir(1)" aria-label="Siguiente">
            <ChevronRight class="w-7 h-7" :stroke-width="2" />
          </button>
        </div>

        <!-- Tira de miniaturas -->
        <div v-if="items.length > 1" class="strip" ref="stripRef">
          <button v-for="(it, i) in items" :key="it.id || it._cid" class="thumb" :class="{ on: i === index }"
            @click="irA(i)" :aria-label="`Ver elemento ${i + 1}`">
            <img :src="miniatura(it)" alt="" loading="lazy" class="w-full h-full object-cover" draggable="false" />
            <Play v-if="it.tipo === 'video'" class="absolute w-4 h-4 text-white drop-shadow" fill="currentColor" :stroke-width="0" />
          </button>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup>
import { ref, computed, watch, nextTick, onMounted, onBeforeUnmount } from 'vue'
import { X, Download, ChevronLeft, ChevronRight, Play } from 'lucide-vue-next'

const props = defineProps({
  items: { type: Array, required: true },   // mensajes con foto/GIF/video
  start: { type: Number, default: 0 },
})
const emit = defineEmits(['close'])

const index     = ref(Math.max(0, Math.min(props.start, props.items.length - 1)))
const direccion = ref(1)
const stripRef  = ref(null)

const actual = computed(() => props.items[index.value])
const clave  = computed(() => actual.value?.id || actual.value?._cid || index.value)
const src    = computed(() => actual.value?._localUrl || actual.value?.archivo?.url)
const urlDescarga = computed(() => {
  const u = actual.value?.archivo?.url
  if (!u || u.startsWith('blob:')) return actual.value?._localUrl || null
  return `${u}${u.includes('?') ? '&' : '?'}dl=1`
})

function miniatura(it) {
  if (it.tipo === 'video') return it._localThumb || it.archivo?.thumb_url || ''
  return it._localThumb || it.archivo?.thumb_url || it._localUrl || it.archivo?.url
}

function ir(paso) {
  const n = index.value + paso
  if (n < 0 || n >= props.items.length) return
  direccion.value = paso
  index.value = n
}
function irA(i) { direccion.value = i > index.value ? 1 : -1; index.value = i }

// Mantener visible la miniatura activa
watch(index, async () => {
  await nextTick()
  stripRef.value?.querySelector('.thumb.on')?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' })
}, { immediate: true })

function onKey(e) {
  if (e.key === 'Escape') emit('close')
  else if (e.key === 'ArrowRight') ir(1)
  else if (e.key === 'ArrowLeft') ir(-1)
}

// Deslizar en móvil
let x0 = null
function touchStart(e) { x0 = e.touches[0].clientX }
function touchEnd(e) {
  if (x0 == null) return
  const dx = e.changedTouches[0].clientX - x0
  if (Math.abs(dx) > 50) ir(dx < 0 ? 1 : -1)
  x0 = null
}

function iniciales(n = '') {
  return n.trim().split(/\s+/).map(w => w[0]).join('').toUpperCase().slice(0, 2)
}
function fechaLarga(ts) {
  if (!ts) return ''
  return new Date(ts).toLocaleString('es', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}

let overflowPrevio = ''
onMounted(() => {
  window.addEventListener('keydown', onKey)
  overflowPrevio = document.body.style.overflow
  document.body.style.overflow = 'hidden'
})
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKey)
  document.body.style.overflow = overflowPrevio
})
</script>

<style scoped>
.viewer {
  position: fixed;
  inset: 0;
  z-index: 120;
  display: flex;
  flex-direction: column;
  background: rgba(8, 12, 18, .96);
  padding-top: env(safe-area-inset-top);
  padding-bottom: env(safe-area-inset-bottom);
}
.viewer-bar {
  height: 60px;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 0 12px 0 16px;
}
.vbtn {
  width: 42px;
  height: 42px;
  display: grid;
  place-items: center;
  border-radius: 999px;
  color: rgba(255, 255, 255, .85);
  transition: background-color .15s;
}
.vbtn:hover { background: rgba(255, 255, 255, .1); color: #fff; }

.viewer-stage {
  position: relative;
  flex: 1;
  min-height: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
}
.viewer-media {
  max-width: min(100vw - 24px, 1200px);
  max-height: calc(100dvh - 60px - 96px - 64px);
  object-fit: contain;
  border-radius: 6px;
}
.nav {
  position: absolute;
  top: 50%;
  z-index: 2;
  width: 48px;
  height: 48px;
  transform: translateY(-50%);
  display: none;
  place-items: center;
  border-radius: 999px;
  color: #fff;
  background: rgba(255, 255, 255, .1);
  transition: background-color .15s;
}
.nav:hover { background: rgba(255, 255, 255, .2); }
.nav.left  { left: 16px; }
.nav.right { right: 16px; }
@media (min-width: 768px) { .nav { display: grid; } }

.strip {
  height: 84px;
  flex-shrink: 0;
  display: flex;
  gap: 6px;
  align-items: center;
  justify-content: safe center;
  padding: 10px 16px;
  overflow-x: auto;
  scrollbar-width: none;
}
.strip::-webkit-scrollbar { display: none; }
.thumb {
  position: relative;
  width: 56px;
  height: 56px;
  flex-shrink: 0;
  display: grid;
  place-items: center;
  overflow: hidden;
  border-radius: 8px;
  opacity: .5;
  outline: 2px solid transparent;
  transition: opacity .15s, outline-color .15s;
}
.thumb.on { opacity: 1; outline-color: #fff; }
.thumb:hover { opacity: .85; }

.viewer-enter-active, .viewer-leave-active { transition: opacity .2s ease; }
.viewer-enter-from, .viewer-leave-to { opacity: 0; }

.slide-next-enter-active, .slide-next-leave-active,
.slide-prev-enter-active, .slide-prev-leave-active { transition: opacity .16s ease, transform .2s cubic-bezier(.16, 1, .3, 1); }
.slide-next-enter-from { opacity: 0; transform: translateX(24px); }
.slide-next-leave-to   { opacity: 0; transform: translateX(-24px); }
.slide-prev-enter-from { opacity: 0; transform: translateX(-24px); }
.slide-prev-leave-to   { opacity: 0; transform: translateX(24px); }

@media (prefers-reduced-motion: reduce) {
  .viewer-enter-active, .viewer-leave-active,
  .slide-next-enter-active, .slide-next-leave-active,
  .slide-prev-enter-active, .slide-prev-leave-active { transition: none; }
}
</style>
