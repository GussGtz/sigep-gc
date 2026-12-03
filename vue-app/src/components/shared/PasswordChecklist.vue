<template>
  <!-- Requisitos de contraseña que se marcan en vivo mientras se escribe -->
  <ul class="flex flex-wrap gap-x-4 gap-y-1.5 mt-2.5" :id="id" aria-live="polite">
    <li v-for="r in rules" :key="r.label" class="auth-req whitespace-nowrap" :class="{ met: r.ok }">
      <span class="dot">
        <Check v-if="r.ok" class="w-2.5 h-2.5" :stroke-width="3.5" />
      </span>
      {{ r.label }}
      <span class="sr-only">{{ r.ok ? '(cumplido)' : '(pendiente)' }}</span>
    </li>
  </ul>
</template>

<script setup>
import { computed } from 'vue'
import { Check } from 'lucide-vue-next'

const props = defineProps({
  password: { type: String, default: '' },
  id:       { type: String, default: undefined },
})

const rules = computed(() => [
  { label: '8+ caracteres', ok: props.password.length >= 8 },
  { label: 'Una mayúscula', ok: /[A-Z]/.test(props.password) },
  { label: 'Un número',     ok: /[0-9]/.test(props.password) },
])
</script>
