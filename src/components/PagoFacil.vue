<script setup>
import { reportTransfer } from '../payments/reviews.js'
import { computed, nextTick, onMounted, onUnmounted, ref } from 'vue'
import { checkoutEnabled, checkoutStatus, demoMode, lookupBill, startCheckout } from '../payments/api.js'
import { formatRut, normalizeRut, updateRutField } from '../payments/rut.js'
import { standardLatePolicy } from '../payments/latePolicy.js'
import samodLogo from '../assets/samod-logo.png'

const rut = ref('')
const rutInput = ref(null)
const resultHeading = ref(null)
const bill = ref(null)
const transferError = ref('')
const sendingTransfer = ref(false)
const showTransferConfirm = ref(false)
const transferModalOpen = ref(false)
let transferConfirmTimer = null
const transferDeadline = new Intl.DateTimeFormat('es-CL', {
  dateStyle: 'long', timeStyle: 'short', timeZone: 'America/Santiago',
})
const busy = ref(false)
const error = ref('')
const rutError = ref('')
const returnToken = new URLSearchParams(window.location.search).get('checkout')
const receipt = ref(null)
const copiedTransfer = ref(false)

const bankTransfer = {
  holder: import.meta.env.VITE_BANK_HOLDER || 'We Are Samod',
  bank: import.meta.env.VITE_BANK_NAME || 'Mercado Pago',
  accountType: import.meta.env.VITE_BANK_ACCOUNT_TYPE || 'Cuenta Vista',
  accountNumber: import.meta.env.VITE_BANK_ACCOUNT_NUMBER || '',
  rut: import.meta.env.VITE_BANK_RUT || '',
  email: import.meta.env.VITE_BANK_EMAIL || 'wearesamod@gmail.com',
}

async function copyTransferDetails() {
  const lines = [
    `Nombre: ${bankTransfer.holder}`,
    `RUT: ${bankTransfer.rut}`,
    `Banco: ${bankTransfer.bank}`,
    `Tipo de cuenta: ${bankTransfer.accountType}`,
    `Número de cuenta: ${bankTransfer.accountNumber}`,
    `Correo: ${bankTransfer.email}`,
  ].join('\n')

  let copied = false
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(lines)
      copied = true
    } catch {
      copied = false
    }
  }

  if (!copied) {
    const textarea = document.createElement('textarea')
    textarea.value = lines
    textarea.setAttribute('readonly', '')
    textarea.style.position = 'fixed'
    textarea.style.top = '-9999px'
    document.body.appendChild(textarea)
    textarea.select()
    try {
      copied = document.execCommand('copy')
    } catch {
      copied = false
    }
    document.body.removeChild(textarea)
  }

  copiedTransfer.value = copied
  revealTransferConfirm()
  if (copied) {
    setTimeout(() => {
      copiedTransfer.value = false
    }, 2500)
  }
}

const currency = new Intl.NumberFormat('es-CL', { style: 'currency', currency: 'CLP' })
const dateFormat = new Intl.DateTimeFormat('es-CL', {
  day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC',
})
const periodFormat = new Intl.DateTimeFormat('es-CL', { month: 'long', year: 'numeric', timeZone: 'UTC' })
const formatDate = (date) => dateFormat.format(new Date(`${date}T00:00:00Z`))
const formatPeriod = (period) => periodFormat.format(new Date(`${period}-01T00:00:00Z`))
const paymentWindowDays = computed(() => bill.value?.paymentWindowDays ?? 5)
const paymentWindowOpen = computed(() => bill.value?.status === 'due' && bill.value.daysUntilDue <= paymentWindowDays.value)
const latePolicy = computed(() => paymentWindowOpen.value ? standardLatePolicy(bill.value.dueDate) : null)

const timing = computed(() => {
  const days = bill.value?.daysUntilDue
  if (days === 0) return 'Vence hoy'
  if (days === 1) return 'Queda 1 día'
  if (days > 1) return `Quedan ${days} días`
  if (days === -1) return 'Venció hace 1 día'
  return `Venció hace ${Math.abs(days)} días`
})

const receiptMessages = {
  paid: ['Pago confirmado', 'El pago de tu mensualidad quedó registrado.'],
  pending: ['Pago en verificación', 'Todavía estamos confirmando el resultado. Puedes actualizar el estado en unos minutos.'],
  failed: ['El pago no se completó', 'Vuelve a consultar tu mensualidad para iniciar otro intento.'],
  expired: ['La consulta expiró', 'Ingresa tu RUT para consultar el estado de tu mensualidad.'],
}

function messageForError(cause, fallback) {
  return cause.status === 429 ? 'Hubo muchas consultas seguidas. Espera un momento e inténtalo de nuevo.' : fallback
}

function clearTransferConfirmTimer() {
  if (transferConfirmTimer !== null) {
    clearTimeout(transferConfirmTimer)
    transferConfirmTimer = null
  }
}

function revealTransferConfirm() {
  clearTransferConfirmTimer()
  showTransferConfirm.value = true
}

function scheduleTransferConfirm() {
  clearTransferConfirmTimer()
  showTransferConfirm.value = false
  if (paymentWindowOpen.value) {
    transferConfirmTimer = setTimeout(() => {
      showTransferConfirm.value = true
      transferConfirmTimer = null
    }, 5000)
  }
}

function clearLookup() {
  clearTransferConfirmTimer()
  showTransferConfirm.value = false
  transferModalOpen.value = false
  bill.value = null
  transferError.value = ''
  error.value = ''
  rutError.value = ''
}

async function submitTransferReport() {
  if (sendingTransfer.value || !bill.value || !paymentWindowOpen.value) return
  sendingTransfer.value = true
  transferError.value = ''
  try {
    bill.value = await reportTransfer({
      rut: normalizeRut(rut.value),
      period: bill.value.period,
    })
    transferModalOpen.value = true
    await nextTick()
    document.getElementById('transfer-modal-close')?.focus()
  } catch (cause) {
    transferError.value = cause.status === 409
      ? 'El estado de esta mensualidad cambió. Vuelve a consultar con tu RUT.'
      : 'No pudimos registrar tu aviso. Intenta nuevamente.'
  } finally {
    sendingTransfer.value = false
  }
}

function updateRut(event) {
  const formatted = updateRutField(event, rut.value)
  if (formatted !== rut.value) clearLookup()
  rut.value = formatted
}

async function consult() {
  if (busy.value || sendingTransfer.value) return
  clearLookup()
  const normalized = normalizeRut(rut.value)
  if (!normalized) {
    rutError.value = 'Ingresa un RUT válido con su dígito verificador.'
    rutInput.value?.focus()
    return
  }

  rut.value = formatRut(normalized)
  busy.value = true
  try {
    const response = await lookupBill(normalized)
    if (!['due', 'paid', 'processing', 'none'].includes(response.status)) throw new Error('Estado de consulta desconocido')
    bill.value = response
    scheduleTransferConfirm()
  } catch (cause) {
    error.value = messageForError(cause, 'No pudimos consultar tu mensualidad. Inténtalo de nuevo en unos minutos.')
  } finally {
    busy.value = false
  }
  if (bill.value) {
    await nextTick()
    resultHeading.value?.focus()
  }
}

async function pay() {
  if (busy.value || sendingTransfer.value || !checkoutEnabled || !bill.value?.checkoutToken) return
  busy.value = true
  error.value = ''
  try {
    window.location.assign(await startCheckout(bill.value.checkoutToken))
  } catch (cause) {
    if (cause.status === 409) {
      bill.value = null
      error.value = 'El estado de la mensualidad cambió. Vuelve a consultar con tu RUT.'
    } else {
      error.value = messageForError(cause, 'No pudimos abrir el pago. Inténtalo de nuevo en unos minutos.')
    }
    busy.value = false
  }
}

async function verifyPayment() {
  if (busy.value || !returnToken) return
  busy.value = true
  error.value = ''
  try {
    const response = await checkoutStatus(returnToken)
    if (!Object.hasOwn(receiptMessages, response.status)) throw new Error('Estado de pago desconocido')
    receipt.value = response.status
  } catch (cause) {
    if (cause.status === 404 || cause.status === 410) {
      receipt.value = 'expired'
    } else {
      error.value = messageForError(cause, 'No pudimos confirmar el estado del pago. Intenta actualizarlo.')
    }
  } finally {
    busy.value = false
  }
}

onMounted(() => {
  document.title = 'Pago Fácil | We Are Samod'
  if (returnToken) {
    const cleanUrl = new URL(window.location.href)
    cleanUrl.search = new URLSearchParams({ checkout: returnToken }).toString()
    window.history.replaceState(null, '', cleanUrl)
    verifyPayment()
  }
})

onUnmounted(clearTransferConfirmTimer)
</script>

<template>
  <div class="payment-shell flex min-h-screen flex-col">
    <header class="border-b border-brand-border">
      <div class="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-5 py-5 sm:px-8">
        <a href="/" class="flex items-center group" aria-label="We Are Samod">
          <img :src="samodLogo" alt="We Are Samod" class="h-9 sm:h-10 w-auto object-contain transition-transform duration-200 group-hover:scale-[1.03]" />
        </a>
        <a href="/" class="text-sm font-medium text-slate-300 hover:text-white">Volver al inicio</a>
      </div>
    </header>

    <main class="mx-auto grid w-full max-w-6xl flex-1 items-start gap-8 px-5 py-10 sm:px-8 sm:py-16 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16 lg:py-24">
      <div class="lg:pt-8">
        <h1 class="text-4xl font-semibold tracking-tight text-white sm:text-6xl">Pago Fácil</h1>
        <p class="mt-4 max-w-sm text-base leading-relaxed text-slate-300 sm:text-lg">
          Consulta tu mensualidad de Samod con el RUT registrado para tu servicio.
        </p>
        <div class="mt-7 hidden border-t border-brand-border pt-5 lg:block">
          <a href="mailto:wearesamod@gmail.com" class="text-sm font-medium text-violet-300 hover:underline">¿Necesitas ayuda con tu mensualidad?</a>
        </div>
      </div>

      <div class="min-w-0 space-y-4">
        <div v-if="demoMode" class="rounded-xl border border-violet-400/30 bg-violet-400/10 px-4 py-3 text-sm text-violet-100">
          Modo de prueba local. Usa el RUT de ejemplo
          <button type="button" class="font-semibold underline underline-offset-4" :disabled="busy || sendingTransfer || Boolean(returnToken)"
            @click="clearLookup(); rut = '44.444.444-4'; rutInput?.focus()">
            44.444.444-4
          </button>.
        </div>

        <section v-if="returnToken" class="payment-card p-5 sm:p-8" aria-labelledby="receipt-title" :aria-busy="busy">
          <h2 id="receipt-title" class="text-2xl font-semibold text-white">
            {{ receipt ? receiptMessages[receipt][0] : 'Estado de tu pago' }}
          </h2>
          <p v-if="receipt" aria-live="polite" class="mt-2 text-sm leading-relaxed text-slate-300">{{ receiptMessages[receipt][1] }}</p>
          <p v-if="busy" role="status" class="mt-3 text-sm text-slate-300">Consultando el estado del pago…</p>
          <p v-if="error" role="alert" class="mt-3 text-sm text-rose-200">{{ error }}</p>
          <div class="mt-6 flex flex-wrap items-center gap-4">
            <button v-if="error || receipt === 'pending'" type="button" class="payment-button" :disabled="busy" @click="verifyPayment">Actualizar estado</button>
            <a href="/pago-facil" class="text-sm font-semibold text-violet-300 hover:underline">Volver a consultar</a>
          </div>
        </section>

        <template v-else>
          <section class="payment-card p-5 sm:p-8" aria-labelledby="lookup-title">
            <h2 id="lookup-title" class="text-xl font-semibold text-white">Consulta tu mensualidad</h2>
            <form class="mt-5" novalidate @submit.prevent="consult">
              <label for="payment-rut" class="block text-sm font-semibold text-slate-100">RUT del titular</label>
              <div class="mt-2 flex flex-col gap-3 sm:flex-row">
                <input id="payment-rut" ref="rutInput" :value="rut" type="text"
                  class="min-h-12 w-full min-w-0 rounded-lg border border-slate-500/70 bg-[#0c101a] px-3.5 text-base text-white placeholder:text-slate-400"
                  placeholder="12.345.678-5" autocomplete="off" autocapitalize="characters" spellcheck="false" required
                  :aria-invalid="Boolean(rutError)" :aria-describedby="rutError ? 'rut-help rut-error' : 'rut-help'" :disabled="busy || sendingTransfer" @input="updateRut">
                <button type="submit" class="payment-button shrink-0" :disabled="busy || sendingTransfer">
                  {{ busy && !bill ? 'Consultando…' : 'Consultar' }}
                </button>
              </div>
              <p id="rut-help" class="mt-2.5 text-sm text-slate-400">Escribe los números y el dígito verificador. Agregamos los puntos y el guion automáticamente.</p>
              <p v-if="rutError" id="rut-error" role="alert" class="mt-2 text-sm text-rose-200">{{ rutError }}</p>
              <p v-if="busy && !bill" role="status" class="sr-only">Buscando tu mensualidad</p>
            </form>
          </section>

          <p v-if="error" role="alert" class="rounded-xl border border-rose-400/30 bg-rose-400/10 px-4 py-3 text-sm text-rose-100">{{ error }}</p>

          <section v-if="bill" class="payment-card p-5 sm:p-8" aria-labelledby="result-title">
            <template v-if="bill.status === 'none'">
              <h2 id="result-title" ref="resultHeading" tabindex="-1" class="text-xl font-semibold text-white">Sin mensualidad disponible</h2>
              <p class="mt-2 text-sm leading-relaxed text-slate-300">Revisa que hayas ingresado el RUT registrado para tu servicio. Si es correcto, escríbenos.</p>
            </template>
            <template v-else>
              <header class="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 id="result-title" ref="resultHeading" tabindex="-1" class="text-xl font-semibold text-white">Mensualidad</h2>
                  <p class="mt-1 text-sm capitalize text-slate-300">{{ formatPeriod(bill.period) }}</p>
                </div>
                <p class="rounded-full border px-3 py-1 text-xs font-semibold"
                  :class="bill.status === 'paid' || (bill.status === 'due' && !paymentWindowOpen) ? 'border-emerald-400/30 bg-emerald-400/10 text-emerald-200'
                    : bill.status === 'due' && bill.daysUntilDue < 0 ? 'border-rose-400/30 bg-rose-400/10 text-rose-200'
                    : 'border-violet-400/30 bg-violet-400/10 text-violet-200'">
                  {{ bill.status === 'paid' ? 'Pagada' : bill.status === 'processing' ? 'En verificación' : !paymentWindowOpen ? 'Mensualidad activa' : timing }}
                </p>
              </header>

              <dl class="my-5 grid gap-4 rounded-xl border border-brand-border bg-[#0c101a] p-4 min-[380px]:grid-cols-2 sm:my-6 sm:p-5">
                <div>
                  <dt class="text-sm text-slate-300">{{ bill.status === 'paid' ? 'Monto pagado' : 'Monto de la mensualidad' }}</dt>
                  <dd class="mt-1 text-2xl font-semibold tracking-tight text-white sm:text-3xl">{{ currency.format(bill.amount) }} <span class="text-xs font-medium text-slate-400">CLP</span></dd>
                </div>
                <div>
                  <dt class="text-sm text-slate-300">Fecha de vencimiento</dt>
                  <dd class="mt-1 text-base font-semibold text-white">{{ formatDate(bill.dueDate) }}</dd>
                </div>
              </dl>

              <div v-if="bill.status === 'due' && !paymentWindowOpen" class="rounded-xl border border-emerald-400/25 bg-emerald-400/[0.07] px-4 py-4">
                <h3 class="text-sm font-semibold text-emerald-100">Tu mensualidad está activa</h3>
                <p class="mt-1 text-sm leading-relaxed text-emerald-100/85">
                  Tu próximo vencimiento es el <strong>{{ formatDate(bill.dueDate) }}</strong> (faltan {{ bill.daysUntilDue }} días).
                  Los datos de transferencia y el pago se habilitarán automáticamente {{ paymentWindowDays }} días antes de tu vencimiento.
                </p>
              </div>

              <div v-if="latePolicy" class="mb-5 rounded-xl border border-amber-300/25 bg-amber-300/[0.07] px-4 py-3.5">
                <h3 class="text-sm font-semibold text-amber-100">Si el pago sigue pendiente</h3>
                <p class="mt-1 text-sm leading-relaxed text-amber-100/85">Tienes 5 días tras el vencimiento para pagar; desde el {{ formatDate(latePolicy.effectiveDate) }} el servicio se suspende hasta confirmar el abono.</p>
              </div>

              <template v-if="paymentWindowOpen">
                <template v-if="checkoutEnabled">
                  <button type="button" class="payment-button w-full" :disabled="!bill.checkoutToken || busy || sendingTransfer" @click="pay">
                    {{ busy ? 'Abriendo el pago…' : demoMode ? 'Simular pago' : 'Pagar con Mercado Pago' }}
                  </button>
                  <p v-if="!bill.checkoutToken" class="mt-2.5 text-center text-sm text-slate-300">
                    El pago en línea no está disponible para esta mensualidad.
                  </p>
                </template>
                <div v-else class="rounded-xl border border-brand-border bg-[#0c101a] p-4 sm:p-5">
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <h3 class="text-sm font-semibold text-white">Datos para transferencia</h3>
                    <button
                      type="button"
                      class="rounded-md border border-violet-400/35 bg-violet-400/10 px-3 py-1.5 text-xs font-semibold text-violet-200 transition-colors hover:bg-violet-400/20"
                      @click="copyTransferDetails"
                    >
                      {{ copiedTransfer ? 'Datos copiados' : 'Copiar datos' }}
                    </button>
                  </div>
                  <dl class="mt-3 grid gap-2.5 text-sm sm:grid-cols-2">
                    <div>
                      <dt class="text-slate-400">Nombre</dt>
                      <dd class="select-all font-medium text-white">{{ bankTransfer.holder }}</dd>
                    </div>
                    <div>
                      <dt class="text-slate-400">RUT</dt>
                      <dd class="select-all font-medium text-white">{{ bankTransfer.rut }}</dd>
                    </div>
                    <div>
                      <dt class="text-slate-400">Banco</dt>
                      <dd class="select-all font-medium text-white">{{ bankTransfer.bank }}</dd>
                    </div>
                    <div>
                      <dt class="text-slate-400">Tipo de cuenta</dt>
                      <dd class="select-all font-medium text-white">{{ bankTransfer.accountType }}</dd>
                    </div>
                    <div>
                      <dt class="text-slate-400">Número de cuenta</dt>
                      <dd class="select-all font-medium text-white">{{ bankTransfer.accountNumber }}</dd>
                    </div>
                    <div>
                      <dt class="text-slate-400">Correo para comprobante</dt>
                      <dd class="select-all font-medium text-white">{{ bankTransfer.email }}</dd>
                    </div>
                  </dl>
                  <p class="mt-3 text-xs leading-relaxed text-slate-300">
                    Después de transferir, pulsa <strong class="text-white">Pago realizado</strong> para que podamos verificar el abono.
                  </p>
                </div>
              </template>
              <div v-if="paymentWindowOpen && showTransferConfirm && !bill.transferReport" class="mt-5">
                <button type="button" class="payment-button w-full" :disabled="sendingTransfer" @click="submitTransferReport">
                  {{ sendingTransfer ? 'Registrando aviso…' : 'Pago realizado →' }}
                </button>
                <p v-if="transferError" role="alert" class="mt-2.5 text-sm text-rose-200">{{ transferError }}</p>
              </div>
              <div v-if="bill.status === 'processing'" id="transfer-status" tabindex="-1" class="mt-4 rounded-xl border border-violet-300/25 bg-violet-400/5 p-4" role="status">
                <h3 class="font-semibold text-white">Pago en espera de revisión</h3>
                <p class="mt-1 text-sm leading-relaxed text-slate-300">Recibimos tu aviso de transferencia. Verificaremos el abono en Mercado Pago y actualizaremos tu mensualidad.</p>
                <p v-if="bill.transferReport?.protectedUntil" class="mt-2 text-sm text-violet-100">Tu servicio seguirá activo normalmente mientras confirmamos tu transferencia.</p>
                <p v-else-if="bill.transferReport?.serviceSuspended" class="mt-2 text-sm text-slate-300">La habilitación del servicio queda a cargo de nuestro equipo después de verificar el abono.</p>
                <p class="mt-2 text-xs text-slate-400">Cualquier consulta escríbenos a <a href="mailto:wearesamod@gmail.com" class="font-semibold text-violet-300 hover:underline">wearesamod@gmail.com</a>.</p>
              </div>
              <p v-if="bill.status === 'paid' && bill.transferReport?.serviceSuspended" role="status" class="mt-4 text-sm text-violet-100">Pago confirmado. La habilitación de tu servicio está pendiente de nuestro equipo.</p>
            </template>
          </section>
        </template>

        <a href="mailto:wearesamod@gmail.com" class="inline-block text-sm font-medium text-violet-300 hover:underline lg:hidden">¿Necesitas ayuda con tu mensualidad?</a>
      </div>
    </main>
    <footer class="border-t border-brand-border px-5 py-5 text-center text-xs text-slate-400">© {{ new Date().getFullYear() }} We Are Samod</footer>

    <div v-if="transferModalOpen" class="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="transfer-modal-title" @click.self="transferModalOpen = false">
      <div class="payment-card w-full max-w-md p-6">
        <h2 id="transfer-modal-title" class="text-xl font-semibold text-white">Pago en espera de revisión</h2>
        <p class="mt-3 text-sm leading-relaxed text-slate-300">
          Registramos tu aviso de transferencia. Nuestro equipo verificará el abono en Mercado Pago y confirmará tu mensualidad a la brevedad.
        </p>
        <p v-if="bill?.transferReport?.protectedUntil" class="mt-3 rounded-lg border border-violet-400/25 bg-violet-400/10 px-3.5 py-2.5 text-sm text-violet-100">
          Tu servicio seguirá activo normalmente mientras confirmamos tu transferencia.
        </p>
        <p v-else-if="bill?.transferReport?.serviceSuspended" class="mt-3 rounded-lg border border-amber-300/25 bg-amber-300/10 px-3.5 py-2.5 text-sm text-amber-100">
          Una vez confirmado el abono, nuestro equipo rehabilitará tu servicio.
        </p>
        <p class="mt-3 text-xs leading-relaxed text-slate-400">
          Para cualquier consulta, escríbenos a <a href="mailto:wearesamod@gmail.com" class="font-semibold text-violet-300 hover:underline">wearesamod@gmail.com</a>.
        </p>
        <button id="transfer-modal-close" type="button" class="payment-button mt-5 w-full" @click="transferModalOpen = false">Entendido</button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.payment-shell {
  background: radial-gradient(ellipse at 78% 0%, #1e1737 0%, transparent 46%), #080a12;
}

.payment-card {
  background: #131725;
  border: 1px solid #30354a;
  border-radius: 1.125rem;
  box-shadow: 0 18px 48px #02030a45;
}

.payment-button {
  min-height: 3rem;
  padding: 0.625rem 1.25rem;
  border-radius: 0.5rem;
  background: #7945d8;
  color: white;
  font-size: 0.9375rem;
  font-weight: 600;
}

.payment-button:hover:not(:disabled) {
  background: #8b53e7;
}

.payment-button:disabled {
  cursor: not-allowed;
  background: #25293b;
  color: #c0c5d6;
}

:is(a, button, input, h2):focus-visible {
  outline: 2px solid #c4b5fd;
  outline-offset: 4px;
}
</style>
