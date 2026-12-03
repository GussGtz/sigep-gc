<template>
  <AuthLayout
    eyebrow="Solicitud de acceso"
    title="Únete al equipo"
    accent="de Glass Caribe."
    description="Crea tu cuenta para colaborar en pedidos, producción y entregas desde tu área de trabajo."
    :points="points"
    wide
  >
    <!-- ── Estado: solicitud enviada ── -->
    <div v-if="registered" class="text-center" role="status">
      <div class="auth-status-icon warn mx-auto mb-6">
        <Clock class="w-9 h-9" :stroke-width="1.75" />
      </div>
      <h2 class="auth-title auth-reveal" style="--d: 120ms">¡Solicitud enviada!</h2>
      <p class="auth-subtitle auth-reveal max-w-sm mx-auto" style="--d: 180ms">
        Un administrador revisará tu cuenta. Podrás iniciar sesión con
        <strong class="text-ink-700 font-semibold">{{ form.email }}</strong> en cuanto sea aprobada.
      </p>
      <div class="auth-reveal mt-8" style="--d: 260ms">
        <router-link to="/login" class="auth-submit inline">
          <ArrowLeft class="w-4 h-4" :stroke-width="2.2" />
          Volver al inicio de sesión
        </router-link>
      </div>
    </div>

    <!-- ── Formulario de registro ── -->
    <template v-else>
      <header class="mb-7">
        <h2 class="auth-title auth-reveal" style="--d: 140ms">Crear cuenta</h2>
        <p class="auth-subtitle auth-reveal" style="--d: 200ms">Completa tus datos. Tu acceso se activa cuando un administrador lo apruebe.</p>
      </header>

      <form @submit.prevent="handleRegister" class="space-y-4" novalidate>

        <!-- Nombre -->
        <div class="auth-reveal" style="--d: 240ms">
          <label for="reg-nombre" class="auth-label">Nombre completo</label>
          <div class="auth-field" :class="{ invalid: errors.nombre }">
            <User class="auth-field-icon" :stroke-width="1.8" />
            <input id="reg-nombre" ref="nombreRef" v-model.trim="form.nombre" type="text" class="auth-input"
              placeholder="Juan García" autocomplete="name" :aria-invalid="!!errors.nombre"
              aria-describedby="reg-nombre-msg" @input="errors.nombre = ''" />
          </div>
          <p id="reg-nombre-msg" class="auth-field-msg" :class="{ show: errors.nombre }">{{ errors.nombre }}</p>
        </div>

        <!-- Correo -->
        <div class="auth-reveal" style="--d: 290ms">
          <label for="reg-email" class="auth-label">Correo electrónico</label>
          <div class="auth-field" :class="{ invalid: errors.email }">
            <Mail class="auth-field-icon" :stroke-width="1.8" />
            <input id="reg-email" v-model.trim="form.email" type="email" inputmode="email" class="auth-input"
              placeholder="usuario@glasscaribe.com" autocomplete="email" :aria-invalid="!!errors.email"
              aria-describedby="reg-email-msg" @input="errors.email = ''" @blur="validateEmail" />
          </div>
          <p id="reg-email-msg" class="auth-field-msg" :class="{ show: errors.email }">{{ errors.email }}</p>
        </div>

        <!-- Departamento -->
        <div class="auth-reveal" style="--d: 340ms">
          <label for="reg-depto" class="auth-label">Departamento</label>
          <div class="auth-field" :class="{ invalid: errors.departamento }">
            <Building2 class="auth-field-icon" :stroke-width="1.8" />
            <select id="reg-depto" v-model="form.departamento" class="auth-input" required
              :aria-invalid="!!errors.departamento" aria-describedby="reg-depto-msg"
              @change="errors.departamento = ''">
              <option value="" disabled>Selecciona tu área</option>
              <option value="ventas">Ventas</option>
              <option value="contabilidad">Contabilidad</option>
              <option value="produccion">Producción</option>
              <option value="conductor">Conductor</option>
            </select>
            <ChevronDown class="auth-select-chevron" :stroke-width="2" />
          </div>
          <p id="reg-depto-msg" class="auth-field-msg" :class="{ show: errors.departamento }">{{ errors.departamento }}</p>
        </div>

        <!-- Contraseña -->
        <div class="auth-reveal" style="--d: 390ms">
          <label for="reg-password" class="auth-label">Contraseña</label>
          <div class="auth-field" :class="{ invalid: errors.password }">
            <Lock class="auth-field-icon" :stroke-width="1.8" />
            <input id="reg-password" v-model="form.password" :type="showPw ? 'text' : 'password'"
              class="auth-input has-toggle" placeholder="Crea una contraseña" autocomplete="new-password"
              :aria-invalid="!!errors.password" aria-describedby="reg-password-req" @input="errors.password = ''" />
            <button type="button" class="auth-toggle" @click="showPw = !showPw"
              :aria-label="showPw ? 'Ocultar contraseñas' : 'Mostrar contraseñas'" :aria-pressed="showPw">
              <EyeOff v-if="showPw" class="w-4 h-4" :stroke-width="2" />
              <Eye v-else class="w-4 h-4" :stroke-width="2" />
            </button>
          </div>
          <PasswordChecklist id="reg-password-req" :password="form.password" />
        </div>

        <!-- Confirmar -->
        <div class="auth-reveal" style="--d: 440ms">
          <label for="reg-confirm" class="auth-label">Confirmar contraseña</label>
          <div class="auth-field" :class="{ invalid: confirmMismatch, valid: confirmMatch }">
            <ShieldCheck class="auth-field-icon" :stroke-width="1.8" />
            <input id="reg-confirm" v-model="form.confirmPassword" :type="showPw ? 'text' : 'password'"
              class="auth-input" placeholder="Repite tu contraseña" autocomplete="new-password"
              :aria-invalid="confirmMismatch" aria-describedby="reg-confirm-msg" @blur="touched.confirm = true" />
          </div>
          <p id="reg-confirm-msg" class="auth-field-msg" :class="{ show: confirmMismatch || confirmMatch, ok: confirmMatch }">
            {{ confirmMatch ? 'Las contraseñas coinciden.' : 'Las contraseñas no coinciden.' }}
          </p>
        </div>

        <!-- reCAPTCHA -->
        <div v-if="useRecaptcha" class="auth-reveal flex justify-center min-h-[78px]" style="--d: 480ms">
          <app-recaptcha ref="recaptchaRef" :sitekey="RECAPTCHA_SITE_KEY" @verify="onVerify" @expired="onExpire" />
        </div>

        <!-- Error -->
        <Transition name="auth-err">
          <div v-if="errorMsg" :key="errorKey" role="alert" class="auth-error">
            <AlertCircle class="w-4 h-4 flex-shrink-0 mt-0.5" :stroke-width="2" />
            <span>{{ errorMsg }}</span>
          </div>
        </Transition>

        <div class="auth-reveal pt-1" style="--d: 520ms">
          <button type="submit" :disabled="loading" :aria-busy="loading" class="auth-submit">
            <Loader2 v-if="loading" class="w-5 h-5 animate-spin" :stroke-width="2" />
            <span>{{ loading ? 'Enviando solicitud…' : 'Solicitar acceso' }}</span>
            <ArrowRight v-if="!loading" class="auth-arrow w-4 h-4" :stroke-width="2.2" />
          </button>
        </div>
      </form>

      <div class="auth-reveal mt-8 pt-6 border-t border-ink-100 text-center" style="--d: 580ms">
        <p class="text-sm text-ink-400">
          ¿Ya tienes cuenta?
          <router-link to="/login" class="auth-link">Inicia sesión</router-link>
        </p>
      </div>
    </template>
  </AuthLayout>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import axios                        from 'axios'
import AppRecaptcha                 from '../components/shared/AppRecaptcha.vue'
import AuthLayout                   from '../components/shared/AuthLayout.vue'
import PasswordChecklist            from '../components/shared/PasswordChecklist.vue'
import {
  Eye, EyeOff, Loader2, AlertCircle, ArrowLeft, ArrowRight, Clock,
  User, Mail, Lock, ShieldCheck, Building2, ChevronDown,
} from 'lucide-vue-next'
import { Capacitor }                from '@capacitor/core'

const RECAPTCHA_SITE_KEY = import.meta.env.VITE_RECAPTCHA_SITE_KEY || ''
const isNative           = Capacitor.isNativePlatform()
const useRecaptcha       = !isNative && !!RECAPTCHA_SITE_KEY
const BYPASS_TOKEN       = isNative ? 'NATIVE_APP' : 'NO_RECAPTCHA'

const points = [
  { title: 'Envía tu solicitud',      text: 'Indica tu nombre, correo y el área donde trabajas.' },
  { title: 'Un administrador la revisa', text: 'Se valida tu cuenta y se asignan los permisos de tu área.' },
  { title: 'Empieza a trabajar',      text: 'Inicia sesión y verás tu panel de pedidos, producción o entregas.' },
]

const form = ref({ nombre: '', email: '', departamento: '', password: '', confirmPassword: '' })
const errors         = ref({ nombre: '', email: '', departamento: '', password: '' })
const touched        = ref({ confirm: false })
const loading        = ref(false)
const errorMsg       = ref('')
const errorKey       = ref(0)
const showPw         = ref(false)
const registered     = ref(false)
const recaptchaToken = ref(useRecaptcha ? '' : BYPASS_TOKEN)
const recaptchaRef   = ref(null)
const nombreRef      = ref(null)

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

const passwordValida = computed(() => {
  const p = form.value.password
  return p.length >= 8 && /[A-Z]/.test(p) && /[0-9]/.test(p)
})
const confirmMatch    = computed(() => !!form.value.confirmPassword && form.value.confirmPassword === form.value.password)
const confirmMismatch = computed(() => touched.value.confirm && !!form.value.confirmPassword && !confirmMatch.value)

onMounted(() => {
  if (window.matchMedia('(min-width: 1024px)').matches) nombreRef.value?.focus()
})

function validateEmail() {
  if (form.value.email && !EMAIL_RE.test(form.value.email)) errors.value.email = 'Escribe un correo válido.'
}

function onVerify(token) { recaptchaToken.value = token }
function onExpire()      { recaptchaToken.value = '' }

function showError(msg) {
  errorMsg.value = msg
  errorKey.value++
}

async function handleRegister() {
  errorMsg.value = ''
  touched.value.confirm = true

  const e = errors.value
  e.nombre       = form.value.nombre ? '' : 'Escribe tu nombre completo.'
  e.email        = EMAIL_RE.test(form.value.email) ? '' : 'Escribe un correo válido.'
  e.departamento = form.value.departamento ? '' : 'Selecciona tu departamento.'
  e.password     = passwordValida.value ? '' : 'invalid'

  const firstInvalid = ['nombre', 'email', 'departamento', 'password'].find(k => e[k])
  if (firstInvalid) {
    const ids = { nombre: 'reg-nombre', email: 'reg-email', departamento: 'reg-depto', password: 'reg-password' }
    document.getElementById(ids[firstInvalid])?.focus()
    if (firstInvalid === 'password') showError('La contraseña debe tener mínimo 8 caracteres, una mayúscula y un número.')
    return
  }
  if (!confirmMatch.value) {
    document.getElementById('reg-confirm')?.focus()
    showError('Las contraseñas no coinciden.')
    return
  }
  if (!recaptchaToken.value) {
    showError('Por favor completa la verificación de seguridad.')
    return
  }

  loading.value = true
  try {
    await axios.post('/api/auth/register', {
      nombre:         form.value.nombre,
      email:          form.value.email,
      departamento:   form.value.departamento,
      password:       form.value.password,
      recaptchaToken: recaptchaToken.value,
    })
    registered.value = true  // Mostrar pantalla "en revisión"
  } catch (err) {
    if (!err.response)                 showError('Sin conexión con el servidor. Intenta de nuevo.')
    else if (err.response.status >= 500) showError('No pudimos enviar tu solicitud por un problema del servidor. Intenta en unos minutos.')
    else                               showError(err.response.data?.message || 'No se pudo crear la cuenta.')
    recaptchaRef.value?.reset()
    recaptchaToken.value = useRecaptcha ? '' : BYPASS_TOKEN
  } finally {
    loading.value = false
  }
}
</script>
