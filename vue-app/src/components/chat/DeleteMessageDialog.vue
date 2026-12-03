<template>
  <!-- Confirmación al eliminar un mensaje (como WhatsApp) -->
  <Teleport to="body">
    <Transition name="modal" appear>
      <div class="fixed inset-0 bg-black/40 z-[95] flex items-end sm:items-center justify-center p-4"
        @mousedown.self="$emit('close')">
        <div class="bg-white rounded-2xl shadow-modal w-full max-w-sm p-6" role="alertdialog" aria-modal="true"
          aria-labelledby="del-title" @click.stop>
          <h3 id="del-title" class="font-bold text-ink-900 text-lg">¿Eliminar mensaje?</h3>
          <p class="text-sm text-ink-500 mt-1.5">
            <template v-if="restante > 0">
              Puedes eliminarlo para todos durante
              <strong class="text-ink-800 tabular-nums">{{ restante }} s</strong> más, o solo para ti.
            </template>
            <template v-else-if="esPropio && !msg.eliminado">
              Ya pasó el minuto para eliminarlo para todos. Solo se quitará de tu chat; la otra persona lo seguirá viendo.
            </template>
            <template v-else>
              Solo se quitará de tu chat; la otra persona lo seguirá viendo.
            </template>
          </p>

          <div class="mt-5 flex flex-col gap-2">
            <button v-if="restante > 0" class="opt danger" :disabled="ocupado" @click="$emit('confirm', 'todos')">
              <Users class="w-4 h-4" :stroke-width="2" /> Eliminar para todos
            </button>
            <button class="opt" :class="restante > 0 ? 'secondary' : 'danger'" :disabled="ocupado" @click="$emit('confirm', 'mi')">
              <User class="w-4 h-4" :stroke-width="2" /> Eliminar para mí
            </button>
            <button class="opt ghost" @click="$emit('close')">Cancelar</button>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup>
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
import { Users, User } from 'lucide-vue-next'
import { useChatStore } from '../../stores/chat.js'
import { useAuthStore } from '../../stores/auth.js'

const props = defineProps({
  msg:    { type: Object, required: true },
  ocupado: { type: Boolean, default: false },
})
const emit = defineEmits(['confirm', 'close'])

const chat = useChatStore()
const auth = useAuthStore()
const ahora = ref(Date.now())
let timer = null

const esPropio = computed(() => props.msg.de_usuario_id === auth.user?.id)
// Segundos que quedan para "Eliminar para todos" (se actualiza en vivo)
const restante = computed(() => {
  if (!chat.puedeEliminarParaTodos(props.msg, ahora.value)) return 0
  return Math.max(0, Math.ceil((new Date(props.msg.created_at).getTime() + 60000 - ahora.value) / 1000))
})

function onKey(e) { if (e.key === 'Escape') { e.stopPropagation(); emit('close') } }
onMounted(() => {
  timer = setInterval(() => { ahora.value = Date.now() }, 500)
  window.addEventListener('keydown', onKey, true)
})
onBeforeUnmount(() => {
  clearInterval(timer)
  window.removeEventListener('keydown', onKey, true)
})
</script>

<style scoped>
.opt {
  width: 100%;
  height: 46px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  border-radius: 12px;
  font-size: 14.5px;
  font-weight: 600;
  transition: background-color .15s, opacity .15s;
}
.opt:disabled { opacity: .5; cursor: progress; }
.opt.danger    { background: #dc2626; color: #fff; }
.opt.danger:hover:not(:disabled) { background: #b91c1c; }
.opt.secondary { background: #fef2f2; color: #b91c1c; }
.opt.secondary:hover:not(:disabled) { background: #fee2e2; }
.opt.ghost     { color: #4a4a53; }
.opt.ghost:hover { background: #f4f4f6; }
</style>
