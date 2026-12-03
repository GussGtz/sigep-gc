<template>
  <!--
    Fondo de las pantallas de acceso: fachada de vidrio con reflejo del cielo,
    acercamiento lento, destello que cruza el vidrio y degradado para
    asegurar la legibilidad del texto.
  -->
  <div class="glass-hero" :class="{ compact }" aria-hidden="true">
    <div class="photo"></div>
    <div class="tint"></div>
    <div class="sheen"></div>
    <div class="vignette"></div>
  </div>
</template>

<script setup>
defineProps({ compact: { type: Boolean, default: false } })
</script>

<style scoped>
.glass-hero {
  position: absolute;
  inset: 0;
  overflow: hidden;
  background: #0a2a6b; /* color mientras carga la foto */
}

/* ── Foto ── */
.photo {
  position: absolute;
  inset: -3%;
  background-image: url('/images/login-bg.jpg');
  background-image: image-set(
    url('/images/login-bg.webp') type('image/webp'),
    url('/images/login-bg.jpg')  type('image/jpeg')
  );
  background-size: cover;
  background-position: 62% 40%;
  transform-origin: 70% 40%;
  animation: ken-burns 28s ease-in-out infinite alternate;
}
.compact .photo {
  background-image: url('/images/login-bg-sm.webp');
  background-position: 70% 35%;
}

/* ── Tinte de marca: oscurece a la izquierda y abajo, donde va el texto ── */
.tint {
  position: absolute;
  inset: 0;
  background:
    linear-gradient(90deg, rgba(3, 22, 52, .82) 0%, rgba(3, 22, 52, .55) 45%, rgba(3, 22, 52, .15) 100%),
    linear-gradient(180deg, rgba(3, 22, 52, .35) 0%, rgba(3, 22, 52, 0) 30%, rgba(3, 22, 52, .55) 100%);
}
.compact .tint {
  background: linear-gradient(180deg, rgba(3, 22, 52, .25) 0%, rgba(3, 22, 52, .75) 100%);
}

/* ── Destello que cruza el vidrio ── */
.sheen {
  position: absolute;
  top: -50%;
  left: -60%;
  width: 35%;
  height: 200%;
  background: linear-gradient(100deg, transparent 0%, rgba(255,255,255,.06) 45%, rgba(255,255,255,.12) 50%, rgba(255,255,255,.06) 55%, transparent 100%);
  transform: rotate(18deg);
  mix-blend-mode: screen;
  animation: sheen 10s cubic-bezier(.45,0,.2,1) 1.5s infinite;
}

.vignette {
  position: absolute;
  inset: 0;
  box-shadow: inset 0 0 160px rgba(2, 14, 34, .45);
}
.compact .vignette { display: none; }

@keyframes ken-burns {
  from { transform: scale(1)    translate3d(0, 0, 0); }
  to   { transform: scale(1.08) translate3d(-1.5%, 1%, 0); }
}
@keyframes sheen {
  0%   { left: -60%; }
  45%  { left: 130%; }
  100% { left: 130%; }
}

@media (prefers-reduced-motion: reduce) {
  .photo { animation: none; }
  .sheen { display: none; }
}
</style>
