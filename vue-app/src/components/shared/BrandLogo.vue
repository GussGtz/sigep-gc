<template>
  <!--
    Logo de Tarseo. Un solo componente para todo el sistema.
      variant="horizontal" → mascota + nombre en línea (barras de navegación, encabezados)
      variant="mark"       → solo la mascota (espacios reducidos)
      variant="stacked"    → mascota arriba y nombre abajo (pantallas amplias)
      tone="dark"          → nombre en blanco para fondos oscuros

    El nombre se dibuja como TEXTO (no imagen) para que siempre se vea nítido,
    a cualquier tamaño, densidad de pantalla y color de fondo.
  -->
  <span class="brand" :class="[`brand-${variant}`, `tone-${tone}`]" role="img" :aria-label="label"
    :style="{ '--brand-size': `${size}px` }">
    <img src="/brand/tarseo-mark.png" class="brand-mark" alt="" draggable="false" />
    <span v-if="variant !== 'mark'" class="brand-name" aria-hidden="true">Tarseo</span>
  </span>
</template>

<script setup>
defineProps({
  variant: { type: String, default: 'horizontal' }, // horizontal | mark | stacked
  tone:    { type: String, default: 'light' },      // light | dark
  size:    { type: Number, default: 36 },           // alto de la mascota en px
  label:   { type: String, default: 'Tarseo' },
})
</script>

<style scoped>
.brand {
  display: inline-flex;
  align-items: center;
  flex-shrink: 0;
  gap: calc(var(--brand-size) * 0.26);
  user-select: none;
}
.brand-stacked {
  flex-direction: column;
  gap: calc(var(--brand-size) * 0.1);
}
.brand-mark {
  display: block;
  width: var(--brand-size);
  height: var(--brand-size);
  object-fit: contain;
}
.brand-name {
  font-family: 'Montserrat', 'Roboto', ui-sans-serif, system-ui, sans-serif;
  font-weight: 700;
  font-size: calc(var(--brand-size) * 0.58);
  line-height: 1;
  letter-spacing: -0.015em;
  color: #2C245C; /* azul marino del logo */
  white-space: nowrap;
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
}
.brand-stacked .brand-name { font-size: calc(var(--brand-size) * 0.42); }
.tone-dark .brand-name { color: #fff; }
</style>
