<template>
  <!-- Información del contacto + todo lo compartido (como WhatsApp / Messenger) -->
  <div class="h-full flex flex-col bg-white">
    <header class="panel-header flex-shrink-0 border-b border-black/[0.06]">
      <div class="h-14 flex items-center gap-2 px-2">
        <button @click="$emit('close')" class="w-10 h-10 grid place-items-center rounded-xl text-ink-500 hover:bg-ink-50 hover:text-ink-900 transition-colors"
          aria-label="Cerrar panel">
          <X class="w-5 h-5" :stroke-width="2" />
        </button>
        <h2 class="text-[15px] font-semibold text-ink-900">Información del chat</h2>
      </div>
    </header>

    <div class="flex-1 overflow-y-auto" ref="scrollRef">
      <!-- Perfil -->
      <div class="px-6 pt-6 pb-5 text-center border-b border-black/[0.05]">
        <span class="w-20 h-20 mx-auto rounded-full grid place-items-center text-2xl font-bold text-white" :class="avatarClass">
          {{ iniciales }}
        </span>
        <p class="mt-3 text-lg font-bold text-ink-900">{{ contacto.nombre }}</p>
        <p class="text-sm text-ink-400">{{ rol }}</p>
        <p v-if="contacto.email" class="text-xs text-ink-400 mt-0.5 break-all">{{ contacto.email }}</p>
      </div>

      <!-- Pestañas -->
      <div class="sticky top-0 z-10 bg-white border-b border-black/[0.06]">
        <div class="flex" role="tablist">
          <button v-for="t in tabs" :key="t.key" role="tab" :aria-selected="tab === t.key"
            class="tab" :class="{ on: tab === t.key }" @click="cambiar(t.key)">
            {{ t.label }}
            <span v-if="cache[t.key]" class="text-[11px] font-semibold opacity-60 ml-1">{{ cache[t.key].length }}</span>
          </button>
        </div>
      </div>

      <!-- Cargando -->
      <div v-if="cargando" class="p-3 grid grid-cols-3 gap-1">
        <div v-for="n in 9" :key="n" class="aspect-square rounded-md skeleton"></div>
      </div>

      <!-- Error -->
      <div v-else-if="error" class="px-6 py-12 text-center">
        <p class="text-sm text-ink-500">{{ error }}</p>
        <button class="mt-3 text-sm font-semibold text-steel-600 hover:underline" @click="cargar(tab, true)">Reintentar</button>
      </div>

      <!-- Vacío -->
      <div v-else-if="!lista.length" class="px-8 py-14 text-center">
        <div class="w-14 h-14 mx-auto mb-3 rounded-2xl bg-steel-50 text-steel-600 grid place-items-center">
          <component :is="tabActual.icon" class="w-7 h-7" :stroke-width="1.75" />
        </div>
        <p class="text-sm font-semibold text-ink-800">{{ tabActual.vacio }}</p>
        <p class="text-xs text-ink-400 mt-1">{{ tabActual.ayuda }}</p>
      </div>

      <!-- Multimedia: cuadrícula agrupada por mes -->
      <template v-else-if="tab === 'multimedia'">
        <section v-for="g in grupos" :key="g.mes" class="pb-2">
          <h3 class="px-4 pt-4 pb-2 text-xs font-semibold uppercase tracking-wider text-ink-400">{{ g.mes }}</h3>
          <div class="grid grid-cols-3 gap-0.5 px-0.5">
            <button v-for="it in g.items" :key="it.id" class="cell" @click="abrir(it)"
              :aria-label="it.tipo === 'video' ? 'Ver video' : 'Ver imagen'">
              <img :src="it.archivo.thumb_url || (it.tipo !== 'video' ? it.archivo.url : '')" alt="" loading="lazy"
                class="w-full h-full object-cover" draggable="false" />
              <span v-if="it.tipo === 'video'" class="cell-badge">
                <Play class="w-3 h-3" fill="currentColor" :stroke-width="0" />
                {{ it.archivo.duracion ? formatDuration(it.archivo.duracion) : '' }}
              </span>
              <span v-else-if="it.tipo === 'gif'" class="cell-badge font-bold">GIF</span>
            </button>
          </div>
        </section>
      </template>

      <!-- Documentos -->
      <ul v-else-if="tab === 'documentos'" class="py-2">
        <li v-for="d in lista" :key="d.id">
          <a :href="descarga(d)" target="_blank" rel="noopener" class="row">
            <span class="w-10 h-12 rounded-lg grid place-items-center text-white text-[9px] font-extrabold flex-shrink-0" :class="colorDoc(d)">
              {{ extension(d.archivo.nombre) || (d.tipo === 'audio' ? 'AUD' : 'DOC') }}
            </span>
            <span class="flex-1 min-w-0">
              <span class="block text-sm font-medium text-ink-900 truncate">{{ d.archivo.nombre || 'Documento' }}</span>
              <span class="block text-xs text-ink-400 mt-0.5">
                {{ formatBytes(d.archivo.tamano) }} · {{ fechaCorta(d.created_at) }} · {{ d.de_usuario_id === meId ? 'Tú' : primerNombre(d.de_nombre) }}
              </span>
            </span>
            <Download class="w-4 h-4 text-ink-400 flex-shrink-0" :stroke-width="2" />
          </a>
        </li>
      </ul>

      <!-- Enlaces -->
      <ul v-else class="py-2">
        <li v-for="l in enlaces" :key="l.key">
          <a :href="l.url" target="_blank" rel="noopener noreferrer" class="row">
            <span class="w-10 h-10 rounded-xl bg-steel-50 text-steel-600 grid place-items-center flex-shrink-0">
              <Link2 class="w-5 h-5" :stroke-width="2" />
            </span>
            <span class="flex-1 min-w-0">
              <span class="block text-sm font-semibold text-ink-900 truncate">{{ dominio(l.url) }}</span>
              <span class="block text-xs text-steel-700 truncate">{{ l.url }}</span>
              <span class="block text-xs text-ink-400 mt-0.5">{{ fechaCorta(l.created_at) }} · {{ l.propio ? 'Tú' : primerNombre(l.de_nombre) }}</span>
            </span>
            <ExternalLink class="w-4 h-4 text-ink-400 flex-shrink-0" :stroke-width="2" />
          </a>
        </li>
      </ul>
    </div>
  </div>
</template>

<script setup>
import { ref, reactive, computed, watch } from 'vue'
import { X, Play, Download, Link2, ExternalLink, Images, FileText } from 'lucide-vue-next'
import { useChatStore } from '../../stores/chat.js'
import { formatBytes, formatDuration, extension, extraerEnlaces, dominio } from '../../utils/chatMedia.js'

const props = defineProps({
  contacto: { type: Object, required: true },
  meId:     { type: Number, default: null },
  version:  { type: Number, default: 0 }, // cambia cuando llegan mensajes nuevos
})
const emit = defineEmits(['close', 'open'])

const chat = useChatStore()
const tabs = [
  { key: 'multimedia', label: 'Multimedia', icon: Images,   vacio: 'Sin fotos ni videos',   ayuda: 'Las fotos, videos y GIFs que compartan aparecerán aquí.' },
  { key: 'documentos', label: 'Documentos', icon: FileText, vacio: 'Sin documentos',        ayuda: 'Los PDFs, planos y archivos que compartan aparecerán aquí.' },
  { key: 'enlaces',    label: 'Enlaces',    icon: Link2,    vacio: 'Sin enlaces',           ayuda: 'Los enlaces que compartan en los mensajes aparecerán aquí.' },
]
const tab      = ref('multimedia')
const cache    = reactive({})
const cargando = ref(false)
const error    = ref('')
const scrollRef = ref(null)

const tabActual = computed(() => tabs.find(t => t.key === tab.value))
const lista     = computed(() => cache[tab.value] || [])

const grupos = computed(() => {
  const out = []
  for (const it of lista.value) {
    if (!it.archivo) continue
    const mes = new Date(it.created_at).toLocaleDateString('es', { month: 'long', year: 'numeric' })
    let g = out.find(x => x.mes === mes)
    if (!g) out.push(g = { mes, items: [] })
    g.items.push(it)
  }
  return out
})

const enlaces = computed(() => lista.value.flatMap(m =>
  extraerEnlaces(m.mensaje).map((url, i) => ({ key: `${m.id}-${i}`, url, created_at: m.created_at, de_nombre: m.de_nombre, propio: m.de_usuario_id === props.meId }))))

async function cargar(clave, forzar = false) {
  if (cache[clave] && !forzar) return
  cargando.value = !cache[clave]
  error.value = ''
  try {
    cache[clave] = await chat.fetchMedia(props.contacto.id, clave)
  } catch {
    error.value = 'No se pudo cargar. Revisa tu conexión.'
  } finally {
    cargando.value = false
  }
}
function cambiar(clave) {
  tab.value = clave
  scrollRef.value?.scrollTo({ top: 0 })
  cargar(clave)
}

watch(() => props.contacto.id, () => {
  Object.keys(cache).forEach(k => delete cache[k])
  tab.value = 'multimedia'
  cargar('multimedia')
}, { immediate: true })

// Nuevos mensajes en la conversación → refrescar la pestaña visible en segundo plano
watch(() => props.version, () => cargar(tab.value, true))

function abrir(it) {
  // El visor recorre del más antiguo al más reciente
  const items = [...lista.value].filter(x => x.archivo).reverse().map(x => ({ ...x, propio: x.de_usuario_id === props.meId }))
  emit('open', { items, index: items.findIndex(x => x.id === it.id) })
}

function descarga(d) {
  const u = d.archivo?.url || '#'
  return d.archivo?.mime === 'application/pdf' ? u : `${u}${u.includes('?') ? '&' : '?'}dl=1`
}

const iniciales = computed(() => (props.contacto.nombre || '?').trim().split(/\s+/).map(w => w[0]).join('').toUpperCase().slice(0, 2))
const avatarClass = computed(() => ({ 1: 'bg-ink-900', 2: 'bg-steel-600', 3: 'bg-emerald-600' }[props.contacto.role_id] || 'bg-ink-400'))
const rol = computed(() => {
  const c = props.contacto
  if (c.role_id === 1) return 'Administrador'
  if (c.role_id === 3) return 'Conductor'
  return { ventas: 'Ventas', produccion: 'Producción', contabilidad: 'Contabilidad' }[c.departamento] || 'Colaborador'
})
function primerNombre(n = '') { return n.trim().split(/\s+/)[0] }
function fechaCorta(ts) { return ts ? new Date(ts).toLocaleDateString('es', { day: 'numeric', month: 'short', year: 'numeric' }) : '' }
function colorDoc(d) {
  const e = extension(d.archivo?.nombre)
  if (e === 'PDF') return 'bg-red-500'
  if (['XLS', 'XLSX', 'CSV'].includes(e)) return 'bg-emerald-600'
  if (['DOC', 'DOCX', 'TXT'].includes(e)) return 'bg-blue-600'
  if (d.tipo === 'audio') return 'bg-violet-600'
  return 'bg-ink-500'
}
</script>

<style scoped>
.panel-header { padding-top: env(safe-area-inset-top); }
.tab {
  flex: 1;
  height: 46px;
  font-size: 13.5px;
  font-weight: 600;
  color: #8a8a95;
  border-bottom: 2px solid transparent;
  transition: color .15s, border-color .15s;
}
.tab:hover { color: #333339; }
.tab.on { color: #00659C; border-bottom-color: #0D89CB; }
.cell {
  position: relative;
  aspect-ratio: 1;
  overflow: hidden;
  background: #eceef1;
}
.cell img { transition: transform .25s; }
.cell:hover img { transform: scale(1.04); }
.cell-badge {
  position: absolute;
  left: 5px;
  bottom: 5px;
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 2px 6px;
  border-radius: 999px;
  font-size: 10.5px;
  color: #fff;
  background: rgba(0, 0, 0, .5);
}
.row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 16px;
  transition: background-color .15s;
}
.row:hover { background: #f7f8fa; }
.skeleton {
  background: linear-gradient(90deg, #eeeef1 0%, #f7f7f9 50%, #eeeef1 100%);
  background-size: 200% 100%;
  animation: shimmer 1.3s ease-in-out infinite;
}
@keyframes shimmer { from { background-position: 200% 0; } to { background-position: -200% 0; } }
</style>
