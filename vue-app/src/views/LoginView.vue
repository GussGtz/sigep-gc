<template>
  <AuthLayout
    eyebrow="Tarseo · ERP para la industria del vidrio"
    title="Cada pieza de vidrio,"
    accent="del corte a la entrega."
    description="Pedidos, producción, inventario y logística de entrega en una sola plataforma, con información en tiempo real para cada área de tu empresa."
  >
    <!-- Encabezado -->
    <header class="mb-8">
      <h2 class="auth-title auth-reveal" style="--d: 140ms">Iniciar sesión</h2>
      <p class="auth-subtitle auth-reveal" style="--d: 200ms">Accede con la cuenta que te asignó tu administrador.</p>
    </header>

    <form @submit.prevent="handleLogin" class="space-y-5" novalidate>

      <!-- Correo -->
      <div class="auth-reveal" style="--d: 260ms">
        <label for="login-email" class="auth-label">Correo electrónico</label>
        <div class="auth-field" :class="{ invalid: emailInvalid }">
          <Mail class="auth-field-icon" :stroke-width="1.8" />
          <input
            id="login-email"
            ref="emailRef"
            v-model.trim="form.email"
            type="email"
            inputmode="email"
            class="auth-input"
            placeholder="usuario@empresa.com"
            autocomplete="username"
            :aria-invalid="emailInvalid"
            aria-describedby="login-email-msg"
            @blur="touched.email = true"
          />
        </div>
        <p id="login-email-msg" class="auth-field-msg" :class="{ show: emailInvalid }">
          Escribe un correo válido.
        </p>
      </div>

      <!-- Contraseña -->
      <div class="auth-reveal" style="--d: 320ms">
        <label for="login-password" class="auth-label">Contraseña</label>
        <div class="auth-field">
          <Lock class="auth-field-icon" :stroke-width="1.8" />
          <input
            id="login-password"
            v-model="form.password"
            :type="showPw ? 'text' : 'password'"
            class="auth-input has-toggle"
            placeholder="Tu contraseña"
            autocomplete="current-password"
            aria-describedby="login-caps-msg"
            @keydown="checkCaps"
            @keyup="checkCaps"
            @blur="capsOn = false"
          />
          <button type="button" class="auth-toggle" @click="showPw = !showPw"
            :aria-label="showPw ? 'Ocultar contraseña' : 'Mostrar contraseña'"
            :aria-pressed="showPw">
            <EyeOff v-if="showPw" class="w-4 h-4" :stroke-width="2" />
            <Eye v-else class="w-4 h-4" :stroke-width="2" />
          </button>
        </div>
        <div class="flex items-start justify-between gap-3 mt-2">
          <p id="login-caps-msg" class="auth-field-msg warn !mt-0" :class="{ show: capsOn }">
            Bloq Mayús está activado.
          </p>
          <router-link to="/forgot-password" class="auth-link ml-auto shrink-0 text-xs">
            ¿Olvidaste tu contraseña?
          </router-link>
        </div>
      </div>

      <!-- reCAPTCHA — solo en web con clave configurada (no en APK nativa ni en dev sin clave) -->
      <div v-if="useRecaptcha" class="auth-reveal flex justify-center min-h-[78px]" style="--d: 380ms">
        <app-recaptcha
          ref="recaptchaRef"
          :sitekey="RECAPTCHA_SITE_KEY"
          @verify="onVerify"
          @expired="onExpire"
        />
      </div>

      <!-- Error -->
      <Transition name="auth-err">
        <div v-if="errorMsg" :key="errorKey" role="alert" class="auth-error">
          <AlertCircle class="w-4 h-4 flex-shrink-0 mt-0.5" :stroke-width="2" />
          <span>{{ errorMsg }}</span>
        </div>
      </Transition>

      <!-- Enviar -->
      <div class="auth-reveal" style="--d: 440ms">
        <button type="submit" :disabled="loading" :aria-busy="loading" class="auth-submit">
          <Loader2 v-if="loading" class="w-5 h-5 animate-spin" :stroke-width="2" />
          <span>{{ loading ? 'Verificando…' : 'Iniciar sesión' }}</span>
          <ArrowRight v-if="!loading" class="auth-arrow w-4 h-4" :stroke-width="2.2" />
        </button>
      </div>
    </form>

    <!-- Solicitar acceso -->
    <div class="auth-reveal mt-8 pt-6 border-t border-ink-100 text-center" style="--d: 500ms">
      <p class="text-sm text-ink-400">
        ¿Aún no tienes cuenta?
        <router-link to="/register" class="auth-link">Solicita acceso</router-link>
      </p>
    </div>
  </AuthLayout>
</template>

<script setup>
import { ref, computed, inject, onMounted } from 'vue'
import { useRouter }   from 'vue-router'
import { useAuthStore } from '../stores/auth.js'
import AppRecaptcha    from '../components/shared/AppRecaptcha.vue'
import AuthLayout      from '../components/shared/AuthLayout.vue'
import { Eye, EyeOff, Loader2, AlertCircle, Mail, Lock, ArrowRight } from 'lucide-vue-next'
import { Capacitor }   from '@capacitor/core'

const router = useRouter()
const auth   = useAuthStore()
const toast  = inject('toast')

const RECAPTCHA_SITE_KEY = import.meta.env.VITE_RECAPTCHA_SITE_KEY || ''
const isNative           = Capacitor.isNativePlatform()
// Sin clave (entorno local) no se muestra el widget; el backend sin
// RECAPTCHA_SECRET_KEY tampoco lo verifica. En producción ambas existen.
const useRecaptcha       = !isNative && !!RECAPTCHA_SITE_KEY

const form           = ref({ email: '', password: '' })
const touched        = ref({ email: false })
const loading        = ref(false)
const errorMsg       = ref('')
const errorKey       = ref(0)
const showPw         = ref(false)
const capsOn         = ref(false)
const BYPASS_TOKEN   = isNative ? 'NATIVE_APP' : 'NO_RECAPTCHA'
const recaptchaToken = ref(useRecaptcha ? '' : BYPASS_TOKEN)
const recaptchaRef   = ref(null)
const emailRef       = ref(null)

const EMAIL_RE     = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const emailInvalid = computed(() => touched.value.email && !EMAIL_RE.test(form.value.email))

onMounted(() => {
  // Foco directo al correo en escritorio (en móvil abriría el teclado de golpe)
  if (window.matchMedia('(min-width: 1024px)').matches) emailRef.value?.focus()
})

function checkCaps(e) {
  if (typeof e.getModifierState === 'function') capsOn.value = e.getModifierState('CapsLock')
}

function onVerify(token) { recaptchaToken.value = token }
function onExpire()      { recaptchaToken.value = '' }

function showError(msg) {
  errorMsg.value = msg
  errorKey.value++ // re-dispara la animación aunque el mensaje se repita
}

async function handleLogin() {
  errorMsg.value = ''
  touched.value.email = true

  if (!EMAIL_RE.test(form.value.email)) {
    emailRef.value?.focus()
    return
  }
  if (!form.value.password) {
    showError('Escribe tu contraseña.')
    return
  }
  if (!recaptchaToken.value) {
    showError('Por favor completa la verificación de seguridad.')
    return
  }

  loading.value = true
  try {
    const data = await auth.login(form.value.email, form.value.password, recaptchaToken.value)
    toast.add({ type: 'success', message: `Bienvenido, ${data.user.nombre}` })
    router.push(auth.homeRoute)
  } catch (e) {
    if (!e.response) {
      showError('Sin conexión con el servidor. Intenta de nuevo.')
    } else if (e.response.status >= 500) {
      showError('No pudimos iniciar sesión por un problema del servidor. Intenta en unos minutos.')
    } else {
      showError(e.response.data?.message || 'Correo o contraseña incorrectos.')
    }
    recaptchaRef.value?.reset()
    recaptchaToken.value = useRecaptcha ? '' : BYPASS_TOKEN
  } finally {
    loading.value = false
  }
}
</script>
