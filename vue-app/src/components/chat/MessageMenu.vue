<template>
  <Teleport to="body">
    <!-- Fondo: cierra al tocar fuera -->
    <div class="fixed inset-0 z-[90]" :class="{ 'bg-black/30': sheet }" @click="$emit('close')" @contextmenu.prevent="$emit('close')"></div>

    <!-- Hoja inferior (táctil) -->
    <Transition name="sheet" appear>
      <div v-if="sheet" class="sheet" role="menu" aria-label="Opciones del mensaje">
        <div class="w-10 h-1 rounded-full bg-ink-200 mx-auto mb-3"></div>
        <p v-if="preview" class="px-4 pb-3 text-sm text-ink-500 truncate border-b border-black/[0.06] mb-1">{{ preview }}</p>
        <button v-for="a in acciones" :key="a.key" class="sheet-item" :class="a.danger && 'danger'" role="menuitem" @click="elegir(a.key)">
          <component :is="a.icon" class="w-5 h-5" :stroke-width="2" /> {{ a.label }}
        </button>
      </div>
    </Transition>

    <!-- Menú flotante (ratón) -->
    <Transition name="pop" appear>
      <div v-if="!sheet" ref="menuRef" class="menu" :style="posicion" role="menu" aria-label="Opciones del mensaje">
        <button v-for="a in acciones" :key="a.key" class="menu-item" :class="a.danger && 'danger'" role="menuitem" @click="elegir(a.key)">
          <component :is="a.icon" class="w-4 h-4" :stroke-width="2" /> {{ a.label }}
        </button>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup>
import { ref, computed, onMounted, onBeforeUnmount, nextTick } from 'vue'
import { Copy, Download, Trash2 } from 'lucide-vue-next'
import { resumenMensaje } from '../../utils/chatMedia.js'

const props = defineProps({
  msg:    { type: Object, required: true },
  anchor: { type: Object, default: null },   // { x, y, right } en px (viewport)
  sheet:  { type: Boolean, default: false },
})
const emit = defineEmits(['close', 'copy', 'download', 'delete'])

const menuRef = ref(null)
const ajuste  = ref({ left: 0, top: 0 })

const preview = computed(() => resumenMensaje(props.msg))
const acciones = computed(() => {
  const m = props.msg
  const out = []
  if (!m.eliminado && m.mensaje?.trim()) out.push({ key: 'copy', label: 'Copiar texto', icon: Copy })
  if (!m.eliminado && m.archivo?.url) out.push({ key: 'download', label: 'Descargar', icon: Download })
  out.push({ key: 'delete', label: 'Eliminar', icon: Trash2, danger: true })
  return out
})

const posicion = computed(() => ({ left: `${ajuste.value.left}px`, top: `${ajuste.value.top}px` }))

// Coloca el menú junto al mensaje sin salirse de la pantalla
async function colocar() {
  await nextTick()
  const el = menuRef.value
  if (!el || !props.anchor) return
  const w = el.offsetWidth, h = el.offsetHeight, M = 8
  let left = props.anchor.right ? props.anchor.x - w : props.anchor.x
  let top  = props.anchor.y + 4
  if (top + h > window.innerHeight - M) top = Math.max(M, props.anchor.yTop - h - 4)
  left = Math.max(M, Math.min(left, window.innerWidth - w - M))
  ajuste.value = { left, top }
}

function elegir(key) {
  emit(key, props.msg)
  emit('close')
}

function onKey(e) { if (e.key === 'Escape') { e.stopPropagation(); emit('close') } }
onMounted(() => {
  if (!props.sheet) colocar()
  window.addEventListener('keydown', onKey, true)
  window.addEventListener('resize', cerrar)
})
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKey, true)
  window.removeEventListener('resize', cerrar)
})
function cerrar() { emit('close') }
</script>

<style scoped>
.menu {
  position: fixed;
  z-index: 91;
  min-width: 200px;
  padding: 6px;
  border-radius: 14px;
  background: #fff;
  border: 1px solid rgba(0, 0, 0, .06);
  box-shadow: 0 12px 32px rgba(0, 0, 0, .14);
}
.menu-item, .sheet-item {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 10px;
  border-radius: 10px;
  font-weight: 500;
  color: #333339;
  text-align: left;
  transition: background-color .15s;
}
.menu-item { padding: 9px 12px; font-size: 14px; }
.menu-item:hover { background: #f4f6f8; }
.menu-item.danger, .sheet-item.danger { color: #dc2626; }
.menu-item.danger:hover { background: #fef2f2; }

.sheet {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 91;
  padding: 10px 8px calc(12px + env(safe-area-inset-bottom));
  border-radius: 22px 22px 0 0;
  background: #fff;
  box-shadow: 0 -10px 40px rgba(0, 0, 0, .18);
}
.sheet-item { padding: 14px 16px; font-size: 15.5px; }
.sheet-item:active { background: #f4f6f8; }

.pop-enter-active, .pop-leave-active { transition: opacity .12s ease, transform .16s cubic-bezier(.16, 1, .3, 1); }
.pop-enter-from, .pop-leave-to       { opacity: 0; transform: scale(.95); }
.sheet-enter-active, .sheet-leave-active { transition: transform .25s cubic-bezier(.16, 1, .3, 1); }
.sheet-enter-from, .sheet-leave-to       { transform: translateY(100%); }
</style>
