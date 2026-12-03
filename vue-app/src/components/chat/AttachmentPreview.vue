<template>
  <!-- Vista previa antes de enviar (como WhatsApp): pie de foto por archivo, agregar o quitar -->
  <div class="absolute inset-0 z-50 flex flex-col bg-[#eef1f4]" role="dialog" aria-modal="true" aria-label="Vista previa de archivos">
    <header class="prev-header flex-shrink-0 bg-white border-b border-black/[0.06]">
      <div class="h-14 flex items-center gap-2 px-2">
        <button class="w-10 h-10 grid place-items-center rounded-xl text-ink-500 hover:bg-ink-50 hover:text-ink-900"
          @click="$emit('cancel')" aria-label="Cancelar envío">
          <X class="w-5 h-5" :stroke-width="2" />
        </button>
        <div class="min-w-0">
          <p class="text-[15px] font-semibold text-ink-900 truncate">
            {{ items.length === 1 ? 'Enviar archivo' : `Enviar ${items.length} archivos` }}
          </p>
          <p class="text-xs text-ink-400 truncate">Para {{ destinatario }}</p>
        </div>
      </div>
    </header>

    <!-- Vista grande del archivo seleccionado -->
    <div class="flex-1 min-h-0 grid place-items-center p-4 sm:p-8">
      <template v-if="actual">
        <div v-if="actual.preparando" class="text-ink-400 flex flex-col items-center gap-2">
          <Loader2 class="w-8 h-8 animate-spin" :stroke-width="2" />
          <span class="text-sm">Preparando…</span>
        </div>
        <img v-else-if="actual.tipo === 'imagen' || actual.tipo === 'gif'" :src="actual.url" alt=""
          class="max-w-full max-h-full object-contain rounded-xl shadow-card" />
        <video v-else-if="actual.tipo === 'video'" :src="actual.url" controls playsinline
          class="max-w-full max-h-full rounded-xl shadow-card bg-black"></video>
        <div v-else class="w-full max-w-sm bg-white rounded-2xl shadow-card p-6 text-center">
          <div class="w-16 h-20 mx-auto rounded-xl bg-steel-600 text-white grid place-items-center text-sm font-extrabold mb-4">
            {{ extension(actual.nombre) || (actual.tipo === 'audio' ? 'AUD' : 'DOC') }}
          </div>
          <p class="text-sm font-semibold text-ink-900 break-all">{{ actual.nombre }}</p>
          <p class="text-xs text-ink-400 mt-1">{{ formatBytes(actual.blob?.size || actual.file.size) }}</p>
        </div>
      </template>
    </div>

    <!-- Pie de foto + miniaturas + enviar -->
    <div class="flex-shrink-0 bg-white border-t border-black/[0.06] px-3 sm:px-6 pt-3 pb-input-bar">
      <div class="max-w-3xl mx-auto">
        <div v-if="actual && actual.tipo !== 'audio'" class="caption-field">
          <input v-model="actual.caption" ref="captionRef" type="text" maxlength="1000"
            :placeholder="actual.tipo === 'documento' ? 'Agrega un comentario (opcional)' : 'Agrega un pie de foto…'"
            class="flex-1 min-w-0 bg-transparent text-[15px] text-ink-900 placeholder-ink-400 focus:outline-none"
            @keydown.enter.prevent="enviar" aria-label="Pie de foto" />
        </div>

        <div class="flex items-center gap-2 mt-3">
          <div class="flex-1 min-w-0 flex gap-2 overflow-x-auto py-1 thin-scroll">
            <div v-for="(it, i) in items" :key="it.key" class="relative flex-shrink-0">
              <button class="mini" :class="{ on: i === index }" @click="index = i" :aria-label="`Ver ${it.nombre}`">
                <img v-if="it.thumbUrl" :src="it.thumbUrl" alt="" class="w-full h-full object-cover" />
                <span v-else class="text-[10px] font-extrabold text-ink-500">{{ extension(it.nombre) || 'DOC' }}</span>
                <Play v-if="it.tipo === 'video'" class="absolute w-4 h-4 text-white drop-shadow" fill="currentColor" :stroke-width="0" />
              </button>
              <button class="mini-x" @click="quitar(i)" :aria-label="`Quitar ${it.nombre}`"><X class="w-3 h-3" :stroke-width="3" /></button>
            </div>
            <button class="mini add" @click="$emit('add-more')" aria-label="Agregar más archivos">
              <Plus class="w-5 h-5" :stroke-width="2" />
            </button>
          </div>
          <button class="send-btn" :disabled="!listos" @click="enviar" aria-label="Enviar">
            <SendHorizontal class="w-5 h-5" :stroke-width="2.2" />
            <span v-if="items.length > 1" class="count">{{ items.length }}</span>
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, watch, nextTick, onMounted, onBeforeUnmount } from 'vue'
import { X, Plus, Play, SendHorizontal, Loader2 } from 'lucide-vue-next'
import { formatBytes, extension } from '../../utils/chatMedia.js'

const props = defineProps({
  items:        { type: Array, required: true },  // [{ key, file, tipo, nombre, url, thumbUrl, preparando, caption, ... }]
  destinatario: { type: String, default: '' },
})
const emit = defineEmits(['send', 'cancel', 'remove', 'add-more'])

const index = ref(0)
const captionRef = ref(null)
const actual = computed(() => props.items[index.value])
const listos = computed(() => props.items.length > 0 && props.items.every(i => !i.preparando))

watch(() => props.items.length, (n, prev) => {
  if (n > prev) index.value = n - 1          // al agregar, mostrar el nuevo
  if (index.value >= n) index.value = Math.max(0, n - 1)
  if (n === 0) emit('cancel')
})

function quitar(i) { emit('remove', i) }
function enviar() { if (listos.value) emit('send') }

function onKey(e) { if (e.key === 'Escape') emit('cancel') }
onMounted(() => {
  window.addEventListener('keydown', onKey)
  nextTick(() => { if (!window.matchMedia('(pointer: coarse)').matches) captionRef.value?.focus() })
})
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<style scoped>
.prev-header { padding-top: env(safe-area-inset-top); }
.caption-field {
  display: flex;
  align-items: center;
  height: 46px;
  padding: 0 16px;
  border-radius: 23px;
  background: #f4f4f6;
  border: 1px solid transparent;
  transition: border-color .2s, background-color .2s, box-shadow .2s;
}
.caption-field:focus-within {
  background: #fff;
  border-color: #0D89CB;
  box-shadow: 0 0 0 3px rgba(13, 137, 203, .12);
}
.mini {
  position: relative;
  width: 54px;
  height: 54px;
  display: grid;
  place-items: center;
  overflow: hidden;
  border-radius: 10px;
  background: #eceef1;
  outline: 2px solid transparent;
  outline-offset: 1px;
  transition: outline-color .15s;
}
.mini.on { outline-color: #0D89CB; }
.mini.add { color: #65656f; border: 1.5px dashed #c9c9d0; background: #fff; flex-shrink: 0; }
.mini.add:hover { color: #0D89CB; border-color: #0D89CB; }
.mini-x {
  position: absolute;
  top: -5px;
  right: -5px;
  width: 18px;
  height: 18px;
  display: grid;
  place-items: center;
  border-radius: 999px;
  color: #fff;
  background: #333339;
  box-shadow: 0 0 0 2px #fff;
}
.send-btn {
  position: relative;
  width: 50px;
  height: 50px;
  flex-shrink: 0;
  display: grid;
  place-items: center;
  border-radius: 999px;
  color: #fff;
  background: linear-gradient(135deg, #0F8ACB 0%, #00659C 100%);
  box-shadow: 0 4px 14px -2px rgba(13, 137, 203, .5);
  transition: transform .2s, opacity .2s;
}
.send-btn:hover:not(:disabled) { transform: scale(1.05); }
.send-btn:disabled { opacity: .4; cursor: progress; }
.count {
  position: absolute;
  top: -4px;
  right: -4px;
  min-width: 20px;
  height: 20px;
  padding: 0 5px;
  display: grid;
  place-items: center;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 700;
  color: #0D89CB;
  background: #fff;
  box-shadow: 0 0 0 2px #0D89CB;
}
.thin-scroll { scrollbar-width: thin; }
</style>
