<template>
  <!-- ── Eliminado para todos ── -->
  <div v-if="msg.eliminado" class="bubble deleted" :class="[propio ? 'own' : 'other', { tail: finGrupo }]">
    <span class="inline-flex items-center gap-1.5">
      <Ban class="w-4 h-4 flex-shrink-0" :stroke-width="2" />
      {{ propio ? 'Eliminaste este mensaje' : 'Se eliminó este mensaje' }}
    </span>
    <span class="meta-spacer"></span><span class="meta">{{ formatHour(msg.created_at) }}</span>
  </div>

  <!-- ── Solo emojis: grandes y sin burbuja, como en WhatsApp ── -->
  <div v-else-if="esTexto && jumbo" class="jumbo" :class="propio ? 'items-end' : 'items-start'">
    <span class="leading-none select-text">{{ msg.mensaje }}</span>
    <span class="meta-inline"><Meta /></span>
  </div>

  <div v-else class="bubble" :class="[propio ? 'own' : 'other', { tail: finGrupo, media: esVisual, doc: tipo === 'documento' }]">

    <!-- ── Foto / GIF / Video ── -->
    <template v-if="esVisual">
      <button type="button" class="media-box" :style="cajaEstilo"
        :aria-label="tipo === 'video' ? 'Reproducir video' : 'Ver imagen'"
        @click="msg._estado ? null : $emit('open', msg)">
        <img v-if="srcVisual && !errorCarga" :src="srcVisual" alt="" loading="lazy" decoding="async"
          class="w-full h-full object-cover" @error="errorCarga = true" draggable="false" />
        <div v-else class="w-full h-full grid place-items-center bg-ink-800 text-white/70">
          <component :is="tipo === 'video' ? Film : ImageOff" class="w-8 h-8" :stroke-width="1.5" />
        </div>

        <span v-if="tipo === 'gif'" class="badge-tl">GIF</span>

        <!-- Video: botón de reproducción y duración -->
        <template v-if="tipo === 'video' && !msg._estado">
          <span class="play-center"><Play class="w-6 h-6 ml-0.5" fill="currentColor" :stroke-width="0" /></span>
          <span v-if="archivo?.duracion" class="badge-bl"><Video class="w-3 h-3" :stroke-width="2.4" /> {{ formatDuration(archivo.duracion) }}</span>
        </template>

        <!-- Hora sobre la imagen cuando no hay pie de foto -->
        <span v-if="!msg.mensaje" class="meta-overlay"><Meta /></span>

        <!-- Subiendo / error -->
        <Estado />
      </button>
      <p v-if="msg.mensaje" class="caption"><Texto :texto="msg.mensaje" /><span class="meta-spacer" :class="{ own: propio }"></span><span class="meta"><Meta /></span></p>
    </template>

    <!-- ── Audio / nota de voz ── -->
    <template v-else-if="tipo === 'audio' && archivo">
      <div class="relative">
        <AudioPlayer :src="srcOriginal" :duracion="archivo.duracion" :nota-voz="archivo.nota_voz" :own="propio" :seed="msg.id || msg._cid" />
        <div v-if="msg._estado" class="absolute inset-0 rounded-xl grid place-items-center bg-white/70">
          <Estado inline />
        </div>
      </div>
      <p v-if="msg.mensaje" class="caption !px-0 !pt-1"><Texto :texto="msg.mensaje" /></p>
      <span class="meta-spacer" :class="{ own: propio }"></span><span class="meta"><Meta /></span>
    </template>

    <!-- ── Documento ── -->
    <template v-else-if="tipo === 'documento' && archivo">
      <a :href="msg._estado ? undefined : hrefDescarga" target="_blank" rel="noopener" class="doc-card"
        :download="msg._estado ? undefined : (archivo.nombre || true)" @click="msg._estado && $event.preventDefault()">
        <span class="doc-icon" :class="docColor">
          <FileText class="w-5 h-5" :stroke-width="1.8" />
          <span class="doc-ext">{{ ext || 'DOC' }}</span>
        </span>
        <span class="flex-1 min-w-0">
          <span class="block text-sm font-semibold line-clamp-2 break-all">{{ archivo.nombre || 'Documento' }}</span>
          <span class="block text-[11.5px] opacity-70 mt-0.5">{{ [ext, formatBytes(archivo.tamano)].filter(Boolean).join(' · ') }}</span>
        </span>
        <span v-if="!msg._estado" class="doc-dl"><Download class="w-4 h-4" :stroke-width="2.2" /></span>
        <Estado v-else inline />
      </a>
      <p v-if="msg.mensaje" class="caption !px-1"><Texto :texto="msg.mensaje" /></p>
      <span class="meta-spacer" :class="{ own: propio }"></span><span class="meta"><Meta /></span>
    </template>

    <!-- ── Archivo eliminado ── -->
    <template v-else-if="!esTexto">
      <span class="inline-flex items-center gap-1.5 opacity-70 italic"><Ban class="w-4 h-4" :stroke-width="2" /> Archivo no disponible</span>
      <span class="meta-spacer" :class="{ own: propio }"></span><span class="meta"><Meta /></span>
    </template>

    <!-- ── Texto ── -->
    <template v-else>
      <span class="whitespace-pre-wrap break-words"><Texto :texto="msg.mensaje" /></span>
      <span class="meta-spacer" :class="{ own: propio }"></span><span class="meta"><Meta /></span>
    </template>
  </div>

  <!-- Error de envío: explicación y acciones -->
  <div v-if="msg._estado === 'error'" class="flex items-center gap-2 mt-1 text-[11.5px] text-red-600" :class="propio ? 'justify-end' : ''">
    <AlertCircle class="w-3.5 h-3.5" :stroke-width="2.2" />
    <span>{{ msg._error }}</span>
    <button class="font-semibold underline underline-offset-2" @click="$emit('retry', msg)">Reintentar</button>
    <button class="text-ink-400 hover:text-ink-700" @click="$emit('discard', msg)">Descartar</button>
  </div>
</template>

<script setup>
import { computed, ref, h } from 'vue'
import {
  Play, Video, Film, ImageOff, FileText, Download, Check, CheckCheck, Clock, AlertCircle, RotateCw, X, Ban,
} from 'lucide-vue-next'
import AudioPlayer from './AudioPlayer.vue'
import { formatBytes, formatDuration, extension, partirEnlaces, soloEmojis } from '../../utils/chatMedia.js'

const props = defineProps({
  msg:      { type: Object, required: true },
  propio:   { type: Boolean, default: false },
  finGrupo: { type: Boolean, default: true },
})
const emit = defineEmits(['open', 'retry', 'discard'])

const errorCarga = ref(false)
const tipo     = computed(() => props.msg.tipo || 'texto')
const archivo  = computed(() => props.msg.archivo)
const esTexto  = computed(() => tipo.value === 'texto')
const esVisual = computed(() => ['imagen', 'gif', 'video'].includes(tipo.value) && !!archivo.value)
const jumbo    = computed(() => !props.msg.eliminado && soloEmojis(props.msg.mensaje))

const srcOriginal = computed(() => props.msg._localUrl || archivo.value?.url)
const srcVisual = computed(() => {
  if (tipo.value === 'video') return props.msg._localThumb || archivo.value?.thumb_url
  if (tipo.value === 'gif')   return props.msg._localUrl || archivo.value?.url
  return props.msg._localUrl || archivo.value?.url
})
const hrefDescarga = computed(() => archivo.value?.url ? `${archivo.value.url}${archivo.value.url.includes('?') ? '&' : '?'}dl=1` : '#')
const ext = computed(() => extension(archivo.value?.nombre))
const docColor = computed(() => {
  const e = ext.value
  if (e === 'PDF') return 'bg-red-500'
  if (['XLS', 'XLSX', 'CSV'].includes(e)) return 'bg-emerald-600'
  if (['DOC', 'DOCX', 'TXT', 'RTF'].includes(e)) return 'bg-blue-600'
  if (['PPT', 'PPTX', 'KEY'].includes(e)) return 'bg-orange-500'
  if (['ZIP', 'RAR', '7Z'].includes(e)) return 'bg-amber-600'
  if (['DWG', 'DXF', 'SKP'].includes(e)) return 'bg-violet-600'
  return 'bg-ink-500'
})

// Tamaño de la foto/video respetando su proporción (como WhatsApp)
const cajaEstilo = computed(() => {
  const a = archivo.value?.ancho, al = archivo.value?.alto
  let ratio = a && al ? a / al : 4 / 3
  ratio = Math.max(0.6, Math.min(1.9, ratio))
  return { aspectRatio: String(ratio), width: ratio >= 1 ? 'min(300px, 66vw)' : `min(${Math.round(300 * ratio + 40)}px, 56vw)` }
})

function formatHour(ts) {
  return ts ? new Date(ts).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' }) : ''
}

// ── Subcomponentes ligeros ────────────────────────────────────────────────
const Texto = (p) => partirEnlaces(p.texto || '').map((part) => part.url
  ? h('a', { href: part.url, target: '_blank', rel: 'noopener noreferrer', class: 'msg-link' }, part.url)
  : part.t)
Texto.props = ['texto']

const Meta = () => h('span', { class: 'inline-flex items-center gap-[3px]' }, [
  formatHour(props.msg.created_at),
  props.propio
    ? props.msg._estado === 'subiendo'
      ? h(Clock, { class: 'w-3 h-3', 'stroke-width': 2.4, 'aria-label': 'Enviando' })
      : props.msg._estado === 'error'
        ? h(AlertCircle, { class: 'w-3.5 h-3.5 text-red-300', 'stroke-width': 2.4, 'aria-label': 'No enviado' })
        : props.msg.leido
          ? h(CheckCheck, { class: 'w-3.5 h-3.5 read-check', 'stroke-width': 2.4, 'aria-label': 'Leído' })
          : h(Check, { class: 'w-3.5 h-3.5', 'stroke-width': 2.4, 'aria-label': 'Enviado' })
    : null,
])

// Progreso circular de subida / botón reintentar
const Estado = (p) => {
  const m = props.msg
  if (!m._estado) return null
  const tam = p.inline !== undefined ? 34 : 52
  if (m._estado === 'error') {
    return h('span', {
      class: p.inline !== undefined ? 'estado-inline' : 'estado-overlay', role: 'button', 'aria-label': 'Reintentar envío',
      onClick: (e) => { e.stopPropagation(); e.preventDefault(); emit('retry', m) },
    }, [h('span', { class: 'estado-circle', style: { width: `${tam}px`, height: `${tam}px` } }, [h(RotateCw, { class: 'w-5 h-5', 'stroke-width': 2.2 })])])
  }
  const r = (tam - 6) / 2, c = 2 * Math.PI * r
  return h('span', { class: p.inline !== undefined ? 'estado-inline' : 'estado-overlay' }, [
    h('span', { class: 'estado-circle', style: { width: `${tam}px`, height: `${tam}px` } }, [
      h('svg', { width: tam, height: tam, class: 'absolute inset-0 -rotate-90' }, [
        h('circle', { cx: tam / 2, cy: tam / 2, r, fill: 'none', stroke: 'rgba(255,255,255,.25)', 'stroke-width': 3 }),
        h('circle', { cx: tam / 2, cy: tam / 2, r, fill: 'none', stroke: '#fff', 'stroke-width': 3, 'stroke-linecap': 'round',
          'stroke-dasharray': c, 'stroke-dashoffset': c * (1 - Math.max(0.04, m._progreso || 0)), style: 'transition: stroke-dashoffset .2s' }),
      ]),
      h(X, {
        class: 'w-4 h-4 relative cursor-pointer', 'stroke-width': 2.6, 'aria-label': 'Cancelar envío',
        onClick: (e) => { e.stopPropagation(); e.preventDefault(); emit('discard', m) },
      }),
    ]),
  ])
}
Estado.props = ['inline']
</script>

<style scoped>
.bubble {
  position: relative;
  max-width: min(78%, 560px);
  padding: 7px 10px 7px 12px;
  border-radius: 18px;
  font-size: 15px;
  line-height: 1.38;
  box-shadow: 0 1px 1.5px rgba(0, 0, 0, .07);
  overflow-wrap: anywhere;
}
.own   { background: #0D89CB; color: #fff; }
.other { background: #fff;    color: #111114; }
.own.tail   { border-bottom-right-radius: 6px; }
.other.tail { border-bottom-left-radius: 6px; }

.bubble.media { padding: 3px; max-width: none; }
/* Eliminado: mismo lugar en la conversación, contenido atenuado */
.bubble.deleted { font-style: italic; font-size: 14px; box-shadow: none; }
.own.deleted   { background: #d9ecf7; color: #4a6b80; }
.other.deleted { background: #fff;    color: #8a8a95; border: 1px solid rgba(0, 0, 0, .06); }
.own.deleted .meta { color: #6f8ea3; }
.bubble.doc   { padding: 4px 4px 7px; width: min(300px, 70vw); max-width: none; }

/* Hora + palomitas */
.meta {
  position: absolute;
  right: 10px;
  bottom: 5px;
  font-size: 11px;
  line-height: 1;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
.own .meta   { color: rgba(255, 255, 255, .78); }
.other .meta { color: #8a8a95; }
.meta-spacer { display: inline-block; width: 42px; }
.meta-spacer.own { width: 62px; }
:deep(.read-check) { color: #9BE3FF; }
.other :deep(.read-check) { color: #0D89CB; }

/* Foto / video */
.media-box {
  position: relative;
  display: block;
  max-height: 360px;
  overflow: hidden;
  border-radius: 15px;
  background: #e8ebef;
}
.own.tail .media-box   { border-bottom-right-radius: 4px; }
.other.tail .media-box { border-bottom-left-radius: 4px; }
.bubble.media:has(.caption) .media-box { border-bottom-left-radius: 12px; border-bottom-right-radius: 12px; }
.caption { position: relative; padding: 5px 7px 4px 9px; white-space: pre-wrap; word-break: break-word; }
.meta-overlay {
  position: absolute;
  right: 6px;
  bottom: 6px;
  padding: 3px 7px;
  border-radius: 999px;
  font-size: 11px;
  line-height: 1;
  color: #fff;
  background: rgba(0, 0, 0, .42);
  backdrop-filter: blur(4px);
}
.badge-tl, .badge-bl {
  position: absolute;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 7px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 700;
  line-height: 1;
  color: #fff;
  background: rgba(0, 0, 0, .45);
}
.badge-tl { left: 8px; top: 8px; letter-spacing: .04em; }
.badge-bl { left: 8px; bottom: 6px; font-weight: 600; }
.play-center {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 52px;
  height: 52px;
  transform: translate(-50%, -50%);
  display: grid;
  place-items: center;
  border-radius: 999px;
  color: #fff;
  background: rgba(0, 0, 0, .45);
  backdrop-filter: blur(4px);
  transition: transform .2s;
}
.media-box:hover .play-center { transform: translate(-50%, -50%) scale(1.08); }

:deep(.estado-overlay) {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  background: rgba(0, 0, 0, .35);
}
:deep(.estado-inline) { display: grid; place-items: center; flex-shrink: 0; }
:deep(.estado-circle) {
  position: relative;
  display: grid;
  place-items: center;
  border-radius: 999px;
  color: #fff;
  background: rgba(0, 0, 0, .45);
}

/* Documento */
.doc-card {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px;
  border-radius: 13px;
  text-decoration: none;
  color: inherit;
  transition: background-color .15s;
}
.own .doc-card   { background: rgba(0, 0, 0, .12); }
.other .doc-card { background: #f4f5f7; }
.doc-card:hover  { filter: brightness(.97); }
.doc-icon {
  position: relative;
  width: 40px;
  height: 46px;
  flex-shrink: 0;
  display: grid;
  place-items: center;
  border-radius: 8px;
  color: #fff;
}
.doc-ext {
  position: absolute;
  bottom: 3px;
  font-size: 8.5px;
  font-weight: 800;
  letter-spacing: .03em;
}
.doc-icon svg { margin-top: -8px; }
.doc-dl {
  width: 32px;
  height: 32px;
  flex-shrink: 0;
  display: grid;
  place-items: center;
  border-radius: 999px;
  border: 1.5px solid currentColor;
  opacity: .6;
}

/* Enlaces dentro del texto */
:deep(.msg-link) { text-decoration: underline; text-underline-offset: 2px; word-break: break-all; }
.other :deep(.msg-link) { color: #00659C; }
.own :deep(.msg-link)   { color: #fff; }

/* Emojis grandes */
.jumbo { display: flex; flex-direction: column; gap: 2px; font-size: 44px; padding: 0 2px; }
.meta-inline {
  font-size: 11px;
  color: #65656f;
  padding: 2px 7px;
  border-radius: 999px;
  background: rgba(255, 255, 255, .85);
}
:deep(.meta-inline .read-check) { color: #0D89CB; }
</style>
