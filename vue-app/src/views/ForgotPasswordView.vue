<template>
  <AuthLayout
    eyebrow="Recuperar acceso"
    title="¿Olvidaste tu contraseña?"
    accent="Te ayudamos."
    description="Recupera el acceso a tu cuenta en unos minutos, sin tener que llamar a sistemas."
    :points="points"
  >
    <!-- ── Estado: correo enviado ── -->
    <div v-if="sent" class="text-center" role="status">
      <div class="auth-status-icon info mx-auto mb-6">
        <MailCheck class="w-9 h-9" :stroke-width="1.75" />
      </div>
      <h2 class="auth-title auth-reveal" style="--d: 120ms">Revisa tu correo</h2>
      <p class="auth-subtitle auth-reveal max-w-sm mx-auto" style="--d: 180ms">
        Si <strong class="text-ink-700 font-semibold">{{ form.email }}</strong> está registrado,
        recibirás un enlace para crear una nueva contraseña. El enlace vence pronto, úsalo en cuanto llegue.
      </p>
      <p class="auth-reveal text-xs text-ink-400 mt-4" style="--d: 220ms">
        ¿No lo ves? Revisa la carpeta de spam o
        <button type="button" class="auth-link" @click="resetForm">intenta con otro correo</button>.
      </p>
      <div class="auth-reveal mt-8" style="--d: 280ms">
        <router-link to="/login" class="auth-submit inline">
          <ArrowLeft class="w-4 h-4" :stroke-width="2.2" />
          Volver al inicio de sesión
        </router-link>
      </div>
    </div>

    <!-- ── Formulario ── -->
    <template v-else>
      <header class="mb-8">
        <h2 class="auth-title auth-reveal" style="--d: 140ms">Recuperar contraseña</h2>
        <p class="auth-subtitle auth-reveal" style="--d: 200ms">
          Escribe el correo de tu cuenta y te enviaremos un enlace para crear una nueva contraseña.
        </p>
      </header>

      <form @submit.prevent="handleForgot" class="space-y-5" novalidate>
        <div class="auth-reveal" style="--d: 260ms">
          <label for="fp-email" class="auth-label">Correo electrónico</label>
          <div class="auth-field" :class="{ invalid: emailError }">
            <Mail class="auth-field-icon" :stroke-width="1.8" />
            <input id="fp-email" ref="emailRef" v-model.trim="form.email" type="email" inputmode="email"
              class="auth-input" placeholder="usuario@glasscaribe.com" autocomplete="email"
              :aria-invalid="!!emailError" aria-describedby="fp-email-msg" @input="emailError = ''" />
          </div>
          <p id="fp-email-msg" class="auth-field-msg" :class="{ show: emailError }">{{ emailError }}</p>
        </div>

        <div v-if="useRecaptcha" class="auth-reveal flex justify-center min-h-[78px]" style="--d: 320ms">
          <app-recaptcha ref="recaptchaRef" :sitekey="RECAPTCHA_SITE_KEY" @verify="onVerify" @expired="onExpire" />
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
            <Send v-else class="w-4 h-4" :stroke-width="2" />
            <span>{{ loading ? 'Enviando…' : 'Enviar enlace' }}</span>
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
import { ref, onMounted, nextTick } from 'vue'
import axios            from 'axios'
import AppRecaptcha     from '../components/shared/AppRecaptcha.vue'
import AuthLayout       from '../components/shared/AuthLayout.vue'
import { Mail, MailCheck, ArrowLeft, Loader2, AlertCircle, Send } from 'lucide-vue-next'
import { Capacitor }    from '@capacitor/core'

const RECAPTCHA_SITE_KEY = import.meta.env.VITE_RECAPTCHA_SITE_KEY || ''
const isNative           = Capacitor.isNativePlatform()
const useRecaptcha       = !isNative && !!RECAPTCHA_SITE_KEY
const BYPASS_TOKEN       = isNative ? 'NATIVE_APP' : 'NO_RECAPTCHA'

const points = [
  { title: 'Escribe tu correo',        text: 'Usa el mismo correo con el que inicias sesión.' },
  { title: 'Abre el enlace',           text: 'Te llegará un correo con un enlace seguro y temporal.' },
  { title: 'Crea una nueva contraseña', text: 'Listo: vuelve a entrar con tu nueva contraseña.' },
]

const form           = ref({ email: '' })
const loading        = ref(false)
const errorMsg       = ref('')
const errorKey       = ref(0)
const emailError     = ref('')
const sent           = ref(false)
const recaptchaToken = ref(useRecaptcha ? '' : BYPASS_TOKEN)
const recaptchaRef   = ref(null)
const emailRef       = ref(null)

onMounted(() => {
  if (window.matchMedia('(min-width: 1024px)').matches) emailRef.value?.focus()
})

function onVerify(token) { recaptchaToken.value = token }
function onExpire()      { recaptchaToken.value = '' }

function showError(msg) {
  errorMsg.value = msg
  errorKey.value++
}

async function resetForm() {
  sent.value = false
  recaptchaToken.value = useRecaptcha ? '' : BYPASS_TOKEN
  await nextTick()
  emailRef.value?.focus()
}

async function handleForgot() {
  errorMsg.value = ''

  if (!form.value.email) {
    emailError.value = 'Escribe tu correo electrónico.'
    emailRef.value?.focus()
    return
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.value.email)) {
    emailError.value = 'Escribe un correo válido.'
    emailRef.value?.focus()
    return
  }
  if (!recaptchaToken.value) {
    showError('Por favor completa la verificación de seguridad.')
    return
  }

  loading.value = true
  try {
    await axios.post('/api/auth/forgot-password', {
      email:          form.value.email,
      recaptchaToken: recaptchaToken.value,
    })
    sent.value = true
  } catch {
    // Seguridad: siempre mostrar éxito aunque el usuario no exista
    sent.value = true
  } finally {
    loading.value = false
  }
}
</script>
