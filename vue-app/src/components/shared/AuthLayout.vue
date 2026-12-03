<template>
  <div class="min-h-screen flex bg-white">

    <!-- ══════════ Panel izquierdo: marca (desktop) ══════════ -->
    <aside class="hidden lg:flex lg:w-[46%] xl:w-1/2 relative flex-col justify-between p-12 xl:p-14 text-white overflow-hidden">
      <GlassHero />

      <!-- Marca -->
      <router-link to="/login" aria-label="Glass Caribe — inicio" class="relative z-10 auth-reveal self-start rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40" style="--d: 0ms">
        <div class="logo-tile lg-tile">
          <img src="/icons/glass-caribe.svg" class="h-14 w-auto" alt="Glass Caribe" />
        </div>
      </router-link>

      <!-- Mensaje principal -->
      <div class="relative z-10 max-w-lg">
        <p class="auth-reveal inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-steel-200/80 mb-5" style="--d: 120ms">
          <span class="w-6 h-px bg-steel-300/70"></span>
          {{ eyebrow }}
        </p>
        <h1 class="auth-reveal text-[2.75rem] xl:text-5xl font-bold leading-[1.08] tracking-tight mb-5" style="--d: 200ms">
          {{ title }}<br>
          <span class="headline-accent">{{ accent }}</span>
        </h1>
        <p class="auth-reveal text-[15px] text-steel-100/70 leading-relaxed max-w-md" style="--d: 280ms">
          {{ description }}
        </p>

        <!-- Contenido extra (ej. flujo animado del login) -->
        <slot name="hero" />

        <!-- Lista numerada de pasos / consejos -->
        <ol v-if="points.length" class="mt-10 space-y-4 max-w-md">
          <li v-for="(p, i) in points" :key="p.title"
            class="auth-reveal flex items-start gap-4" :style="{ '--d': `${380 + i * 90}ms` }">
            <span class="point-num">{{ i + 1 }}</span>
            <div class="pt-0.5">
              <p class="text-sm font-semibold text-white">{{ p.title }}</p>
              <p class="text-[13px] text-steel-100/60 leading-relaxed">{{ p.text }}</p>
            </div>
          </li>
        </ol>
      </div>

      <!-- Pie: ubicación -->
      <div class="relative z-10 auth-reveal" style="--d: 560ms">
        <p class="flex items-center gap-1.5 text-xs text-steel-100/70">
          <MapPin class="w-3.5 h-3.5" :stroke-width="2" /> Cancún, Quintana Roo
        </p>
      </div>
    </aside>

    <!-- ══════════ Panel derecho: contenido ══════════ -->
    <main class="w-full lg:flex-1 flex flex-col min-h-screen">

      <!-- Banda de marca (móvil / tablet) -->
      <div class="lg:hidden relative h-40 sm:h-52 overflow-hidden text-white">
        <GlassHero compact />
        <div class="relative z-10 h-full flex flex-col justify-end p-6 sm:p-8">
          <router-link to="/login" aria-label="Glass Caribe — inicio" class="auth-reveal self-start" style="--d: 0ms">
            <div class="logo-tile md-tile">
              <img src="/icons/glass-caribe.svg" class="h-11 w-auto" alt="Glass Caribe" />
            </div>
          </router-link>
        </div>
      </div>

      <div class="flex-1 flex items-center justify-center px-6 py-10 sm:px-10 lg:px-16">
        <div class="w-full" :class="wide ? 'max-w-[440px]' : 'max-w-[400px]'">
          <img src="/icons/glass-caribe.svg" class="hidden lg:block h-10 w-auto mb-8 auth-reveal" style="--d: 80ms" alt="Glass Caribe" />
          <slot />
        </div>
      </div>

      <footer class="px-6 pb-6 flex items-center justify-center gap-1.5 text-[11px] text-ink-300">
        <ShieldCheck class="w-3.5 h-3.5" :stroke-width="2" />
        Conexión segura · Glass Caribe S.A. de C.V. © {{ year }}
      </footer>
    </main>
  </div>
</template>

<script setup>
import GlassHero from './GlassHero.vue'
import { MapPin, ShieldCheck } from 'lucide-vue-next'
import '../../assets/auth.css'

defineProps({
  eyebrow:     { type: String, required: true },
  title:       { type: String, required: true },
  accent:      { type: String, required: true },
  description: { type: String, default: '' },
  points:      { type: Array,  default: () => [] },
  wide:        { type: Boolean, default: false },
})

const year      = new Date().getFullYear()
</script>

<style scoped>
.logo-tile {
  display: grid;
  place-items: center;
  height: 44px;
  padding: 0 10px;
  border-radius: 12px;
  background: rgba(255, 255, 255, .95);
  box-shadow: 0 6px 20px rgba(0, 0, 0, .25), inset 0 0 0 1px rgba(255, 255, 255, .6);
}
.logo-tile.lg-tile { height: 80px; padding: 0 18px; border-radius: 18px; }
.logo-tile.md-tile { height: 60px; padding: 0 14px; border-radius: 14px; }
.headline-accent {
  background: linear-gradient(90deg, #9DD0EC 0%, #e7f6ff 50%, #6EBCE3 100%);
  background-size: 200% 100%;
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
  animation: shimmer 6s ease-in-out infinite;
}
@keyframes shimmer {
  0%, 100% { background-position: 0% 0; }
  50%      { background-position: 100% 0; }
}
.point-num {
  flex-shrink: 0;
  width: 32px;
  height: 32px;
  display: grid;
  place-items: center;
  border-radius: 10px;
  font-size: 13px;
  font-weight: 700;
  color: #C6E3F3;
  background: rgba(255, 255, 255, .06);
  border: 1px solid rgba(198, 227, 243, .2);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
}
@media (prefers-reduced-motion: reduce) {
  .headline-accent { animation: none; }
}
</style>
