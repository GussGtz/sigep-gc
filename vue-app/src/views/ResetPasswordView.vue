<template>
  <AuthLayout
    eyebrow="Nueva contraseña"
    title="Crea una contraseña"
    accent="segura y solo tuya."
    description="Tu cuenta da acceso a pedidos, clientes e inventario. Protégela con una contraseña que no uses en otros sitios."
    :points="points"
  >
    <!-- ── Enlace inválido ── -->
    <div v-if="!token" class="text-center" role="alert">
      <div class="auth-status-icon danger mx-auto mb-6">
        <LinkIcon class="w-9 h-9" :stroke-width="1.75" />
      </div>
      <h2 class="auth-title auth-reveal" style="--d: 120ms">Enlace inválido</h2>
      <p class="auth-subtitle auth-reveal max-w-sm mx-auto" style="--d: 180ms">
        Este enlace no es válido, ya fue utilizado o venció. Solicita uno nuevo para continuar.
      </p>
      <div class="auth-reveal mt-8 flex flex-col items-center gap-5" style="--d: 260ms">
        <router-link to="/forgot-password" class="auth-submit inline">
          <Send class="w-4 h-4" :stroke-width="2" />
          Solicitar nuevo enlace
        </router-link>
        <router-link to="/login" class="auth-back">
          <ArrowLeft class="w-4 h-4" :stroke-width="2" />
          Volver al inicio de sesión
        </router-link>
      </div>
    </div>

    <!-- ── Éxito ── -->
    <div v-else-if="done" class="text-center" role="status">
      <div class="auth-status-icon success mx-auto mb-6">
        <CheckCircle2 class="w-9 h-9" :stroke-width="1.75" />
      </div>
      <h2 class="auth-title auth-reveal" style="--d: 120ms">¡Contraseña actualizada!</h2>
      <p class="auth-subtitle auth-reveal max-w-sm mx-auto" style="--d: 180ms">
        Ya puedes iniciar sesión con tu nueva contraseña. Te llevaremos al inicio en {{ countdown }} s.
      </p>
      <div class="auth-reveal mt-8" style="--d: 260ms">
        <router-link to="/login" class="auth-submit inline">
          Iniciar sesión
          <ArrowRight class="auth-arrow w-4 h-4" :stroke-width="2.2" />
        </router-link>
      </div>
    </div>

    <!-- ── Formulario ── -->
    <template v-else>
      <header class="mb-8">
        <h2 class="auth-title auth-reveal" style="--d: 140ms">Restablecer contraseña</h2>
        <p class="auth-subtitle auth-reveal" style="--d: 200ms">Escribe y confirma tu nueva contraseña.</p>
      </header>

      <form @submit.prevent="handleReset" class="space-y-5" novalidate>
        <div class="auth-reveal" style="--d: 260ms">
          <label for="rp-password" class="auth-label">Nueva contraseña</label>
          <div class="auth-field" :class="{ invalid: errors.password }">
            <Lock class="auth-field-icon" :stroke-width="1.8" />
            <input id="rp-password" ref="passwordRef" v-model="form.password" :type="showPw ? 'text' : 'password'"
              class="auth-input has-toggle" placeholder="Crea una contraseña" autocomplete="new-password"
              :aria-invalid="!!errors.password" aria-describedby="rp-password-req" @input="errors.password = ''" />
            <button type="button" class="auth-toggle" @click="showPw = !showPw"
              :aria-label="showPw ? 'Ocultar contraseñas' : 'Mostrar contraseñas'" :aria-pressed="showPw">
              <EyeOff v-if="showPw" class="w-4 h-4" :stroke-width="2" />
              <Eye v-else class="w-4 h-4" :stroke-width="2" />
            </button>
          </div>
          <PasswordChecklist id="rp-password-req" :password="form.password" />
        </div>

        <div class="auth-reveal" style="--d: 320ms">
          <label for="rp-confirm" class="auth-label">Confirmar contraseña</label>
          <div class="auth-field" :class="{ invalid: confirmMismatch, valid: confirmMatch }">
            <ShieldCheck class="auth-field-icon" :stroke-width="1.8" />
            <input id="rp-confirm" v-model="form.confirm" :type="showPw ? 'text' : 'password'"
              class="auth-input" placeholder="Repite tu contraseña" autocomplete="new-password"
              :aria-invalid="confirmMismatch" aria-describedby="rp-confirm-msg" @blur="touchedConfirm = true" />
          </div>
          <p id="rp-confirm-msg" class="auth-field-msg" :class="{ show: confirmMismatch || confirmMatch, ok: confirmMatch }">
            {{ confirmMatch ? 'Las contraseñas coinciden.' : 'Las contraseñas no coinciden.' }}
          </p>
        </div>

        <Transition name="auth-err">
          <div v-if="errorMsg" :key="errorKey" role="alert" class="auth-error">
            <AlertCircle class="w-4 h-4 flex-shrink-0 mt-0.5" :stroke-width="2" />
            <span>{{ errorMsg }}</span>
          </div>
        </Transition>

        <div class="auth-reveal" style="--d: 380ms">
          <button type="submit" :disabled="loading" :aria-busy="loading" class="auth-submit">
            <Loader2 v-if="loading" class="w-5 h-5 animate-spin" :stroke-width="2" />
            <ShieldCheck v-else class="w-4 h-4" :stroke-width="2" />
            <span>{{ loading ? 'Actualizando…' : 'Actualizar contraseña' }}</span>
          </button>
        </div>
      </form>

      <div class="auth-reveal mt-8 pt-6 border-t border-ink-100 text-center" style="--d: 440ms">
        <router-link to="/login" class="auth-back">
          <ArrowLeft class="w-4 h-4" :stroke-width="2" />
          Volver al inicio de sesión
        </router-link>
      </div>
    </template>
  </AuthLayout>
</template>

<script setup>
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import axios from 'axios'
import AuthLayout        from '../components/shared/AuthLayout.vue'
import PasswordChecklist from '../components/shared/PasswordChecklist.vue'
import {
  Lock, CheckCircle2, Eye, EyeOff, Loader2, AlertCircle, ArrowLeft, ArrowRight,
  ShieldCheck, Send, Link as LinkIcon,
} from 'lucide-vue-next'

const route  = useRoute()
const router = useRouter()

const points = [
  { title: 'Que sea larga',       text: 'Mínimo 8 caracteres; con 12 o más es mucho más segura.' },
  { title: 'Combina caracteres',  text: 'Incluye al menos una mayúscula y un número.' },
  { title: 'Que sea solo tuya',   text: 'No la compartas ni la reutilices de otras cuentas.' },
]

// Leído de la URL de forma síncrona: evita mostrar "enlace inválido" un instante al cargar
const token          = computed(() => String(route.query.token || ''))
const form           = ref({ password: '', confirm: '' })
const loading        = ref(false)
const errorMsg       = ref('')
const errorKey       = ref(0)
const done           = ref(false)
const showPw         = ref(false)
const touchedConfirm = ref(false)
const errors         = ref({ password: '' })
const passwordRef    = ref(null)
const countdown      = ref(3)
let timer            = null

const passwordValida = computed(() => {
  const p = form.value.password
  return p.length >= 8 && /[A-Z]/.test(p) && /[0-9]/.test(p)
})
const confirmMatch    = computed(() => !!form.value.confirm && form.value.confirm === form.value.password)
const confirmMismatch = computed(() => touchedConfirm.value && !!form.value.confirm && !confirmMatch.value)

onMounted(() => {
  if (window.matchMedia('(min-width: 1024px)').matches) passwordRef.value?.focus()
})
onBeforeUnmount(() => clearInterval(timer))

function showError(msg) {
  errorMsg.value = msg
  errorKey.value++
}

async function handleReset() {
  errorMsg.value = ''
  touchedConfirm.value = true

  if (!passwordValida.value) {
    errors.value.password = 'invalid'
    passwordRef.value?.focus()
    showError('La contraseña debe tener mínimo 8 caracteres, una mayúscula y un número.')
    return
  }
  if (!confirmMatch.value) {
    document.getElementById('rp-confirm')?.focus()
    showError('Las contraseñas no coinciden.')
    return
  }

  loading.value = true
  try {
    await axios.post('/api/auth/reset-password', {
      token:    token.value,
      password: form.value.password,
    })
    done.value = true
    // Redirigir al login automáticamente con cuenta regresiva visible
    timer = setInterval(() => {
      countdown.value--
      if (countdown.value <= 0) {
        clearInterval(timer)
        router.push('/login')
      }
    }, 1000)
  } catch (e) {
    if (!e.response)                   showError('Sin conexión con el servidor. Intenta de nuevo.')
    else if (e.response.status >= 500) showError('No pudimos actualizar tu contraseña por un problema del servidor. Intenta en unos minutos.')
    else                               showError(e.response.data?.message || 'No se pudo restablecer la contraseña. Intenta de nuevo.')
  } finally {
    loading.value = false
  }
}
</script>
