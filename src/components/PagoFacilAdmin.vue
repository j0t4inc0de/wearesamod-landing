<script setup>
import TransferReviewQueue from './TransferReviewQueue.vue'
import samodLogo from '../assets/samod-logo.png'
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { chileToday } from '../payments/calendar.js'
import { latePolicyMessage } from '../payments/latePolicy.js'
import { formatRut, updateRutField } from '../payments/rut.js'
import { numericFieldValue, validateClient, validateCredentials, validateTransfer } from '../payments/validation.js'
import {
  getDemoCredentials, getSession, listClients, listPayments, recordTransfer, saveClient, setClientActive, signIn, signOut,
} from '../payments/staff.js'

const session = ref(null)
const checkingSession = ref(true)
const demoCredentials = ref(null)
const credentials = ref({ email: '', password: '' })
const loginErrors = ref({})
const clients = ref([])
const search = ref('')
const showArchived = ref(false)
const confirmArchive = ref(false)
const archiveConfirmation = ref(null)
const clientForm = ref(null)
const clientErrors = ref({})
const editorTitle = ref(null)
const payments = ref([])
const historyLoading = ref(false)
const historyError = ref('')
const transfer = ref(null)
const transferErrors = ref({})
const busy = ref(false)
const error = ref('')
const errorNotice = ref(null)
const notice = ref('')
let historyRequest = 0

const clp = new Intl.NumberFormat('es-CL', { style: 'currency', currency: 'CLP' })
const dates = new Intl.DateTimeFormat('es-CL', { dateStyle: 'medium', timeZone: 'UTC' })
const date = value => dates.format(new Date(`${value}T00:00:00Z`))
const billLabels = { due: 'Pendiente', processing: 'En verificación', paid: 'Pagada', none: 'Sin cobro' }
const visibleClients = computed(() => clients.value.filter(client => (client.active === false) === showArchived.value))
const filteredClients = computed(() => {
  const query = search.value.trim().toLocaleLowerCase('es-CL')
  const compactQuery = query.replace(/[.\s-]/g, '')
  return visibleClients.value.filter(client =>
    `${client.name} ${client.service}`.toLocaleLowerCase('es-CL').includes(query)
    || client.rut.toLowerCase().replace(/-/g, '').includes(compactQuery || query),
  )
})

function closeEditor() {
  historyRequest += 1
  clientForm.value = null
  clientErrors.value = {}
  payments.value = []
  historyError.value = ''
  historyLoading.value = false
  transfer.value = null
  transferErrors.value = {}
  confirmArchive.value = false
}

function endSession(message = '') {
  session.value = null
  clients.value = []
  search.value = ''
  showArchived.value = false
  closeEditor()
  notice.value = ''
  error.value = message
}

function report(cause, message) {
  if (cause.status === 401 && session.value) {
    endSession('Tu sesión expiró. Vuelve a iniciar sesión.')
  } else {
    error.value = cause.status === 429 ? 'Hay demasiados intentos. Espera unos minutos y vuelve a intentarlo.' : message
  }
}

async function refreshClients() {
  clients.value = await listClients()
}

async function refreshAfterReview(id) {
  try {
    await refreshClients()
    if (clientForm.value?.id === id) {
      clientForm.value.currentBill = clients.value.find(client => client.id === id)?.currentBill
      await loadHistory(id)
    }
  } catch (cause) {
    report(cause, 'La revisión se guardó. Actualiza el panel para ver la mensualidad.')
  }
}

async function initialize() {
  checkingSession.value = true
  error.value = ''
  try {
    demoCredentials.value = await getDemoCredentials()
    session.value = await getSession()
    if (session.value) await refreshClients()
  } catch (cause) {
    report(cause, 'No pudimos conectar con el panel. Intenta nuevamente.')
  } finally {
    checkingSession.value = false
  }
}

async function login() {
  if (busy.value) return
  error.value = ''
  const { errors, values } = validateCredentials(credentials.value)
  loginErrors.value = errors
  if (focusInvalid('login', errors)) return
  busy.value = true
  try {
    session.value = await signIn(values)
    credentials.value.password = ''
    await refreshClients()
  } catch (cause) {
    report(cause, cause.status === 401 ? 'El correo o la contraseña son incorrectos.' : 'No pudimos abrir el panel.')
  } finally {
    busy.value = false
  }
}

async function logout() {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try {
    await signOut()
    endSession()
  } catch (cause) {
    report(cause, 'No pudimos cerrar la sesión. Intenta nuevamente.')
  } finally {
    busy.value = false
  }
}

async function loadHistory(id) {
  const request = ++historyRequest
  historyLoading.value = true
  historyError.value = ''
  try {
    const entries = await listPayments(id)
    if (request === historyRequest) payments.value = entries
  } catch (cause) {
    if (request !== historyRequest) return
    if (cause.status === 401) report(cause, '')
    else historyError.value = 'No pudimos cargar el historial.'
  } finally {
    if (request === historyRequest) historyLoading.value = false
  }
}

async function openEditor(client) {
  closeEditor()
  notice.value = ''
  error.value = ''
  clientForm.value = client ? { billingStartPeriod: '', ...client, rut: formatRut(client.rut) } : {
    id: null, rut: '', name: '', service: '', amount: '', dueDay: '', billingStartPeriod: '',
  }
  await nextTick()
  editorTitle.value?.focus()
  if (client) await loadHistory(client.id)
}

function changeClientView(archived) {
  if (showArchived.value === archived) return
  showArchived.value = archived
  closeEditor()
}

async function askToArchive() {
  confirmArchive.value = true
  await nextTick()
  archiveConfirmation.value?.focus()
}

async function changeClientStatus(active) {
  if (busy.value || !clientForm.value?.id) return
  const { id, name } = clientForm.value
  busy.value = true
  error.value = ''
  notice.value = ''
  try {
    const updated = await setClientActive(id, active)
    clients.value = clients.value.map(client => client.id === id ? updated : client)
    closeEditor()
    notice.value = active ? `${name} volvió a la lista de clientes activos.` : `${name} quedó archivado. Su historial sigue disponible.`
  } catch (cause) {
    report(cause, active ? 'No pudimos reactivar al cliente.' : 'No pudimos archivar al cliente.')
  } finally {
    busy.value = false
  }
}

function updateRut(event) {
  clientForm.value.rut = updateRutField(event, clientForm.value.rut)
  clientErrors.value.rut = ''
}

function updateNumber(event, field) {
  const input = event.target
  const value = numericFieldValue(input.value, field)
  if (value === null) {
    input.value = clientForm.value[field]
    clientErrors.value[field] = field === 'amount' ? 'Ingresa un monto en pesos enteros.' : 'Ingresa un día entre 1 y 31.'
    return
  }
  clientForm.value[field] = value
  if (input.value !== value) input.value = value
  clientErrors.value[field] = ''
}

function focusInvalid(prefix, errors) {
  const firstField = Object.keys(errors)[0]
  if (!firstField) return false
  nextTick(() => document.getElementById(`${prefix}-${firstField}`)?.focus())
  return true
}

async function submitClient() {
  if (busy.value || !clientForm.value || clientForm.value.active === false) return
  error.value = ''
  const { id } = clientForm.value
  const { errors, values } = validateClient(clientForm.value)
  clientErrors.value = errors
  if (focusInvalid('staff', errors)) return

  busy.value = true
  try {
    const saved = await saveClient(id, values)
    clients.value = id ? clients.value.map(client => client.id === id ? saved : client) : [...clients.value, saved]
    await openEditor(saved)
    notice.value = id ? 'Cambios guardados.' : 'Cliente agregado.'
  } catch (cause) {
    if (cause.status === 409) {
      clientErrors.value = { rut: 'Ya existe un cliente con ese RUT. Revisa también los archivados.' }
      focusInvalid('staff', clientErrors.value)
    } else {
      report(cause, 'No pudimos guardar el cliente.')
    }
  } finally {
    busy.value = false
  }
}

async function submitTransfer() {
  if (busy.value || !clientForm.value || !transfer.value) return
  const { id, currentBill } = clientForm.value
  error.value = ''
  notice.value = ''
  const { errors, values } = validateTransfer(transfer.value)
  transferErrors.value = errors
  if (focusInvalid('transfer', errors)) return
  busy.value = true
  try {
    const result = await recordTransfer(id, {
      period: currentBill.period, ...values,
    })
    const updatedBill = { ...currentBill, amount: result.amount, status: 'paid' }
    clientForm.value.currentBill = updatedBill
    clients.value = clients.value.map(client => client.id === id ? { ...client, currentBill: updatedBill } : client)
    transfer.value = null
    notice.value = 'Transferencia registrada.'
    await loadHistory(id)
  } catch (cause) {
    report(cause, cause.status === 409
      ? 'La mensualidad cambió o ya está pagada. Actualiza el panel.'
      : 'No pudimos registrar la transferencia.')
  } finally {
    busy.value = false
  }
}

onMounted(() => {
  document.title = 'Panel de mensualidades | We Are Samod'
  initialize()
})

watch(error, (message) => {
  if (message) errorNotice.value?.focus()
}, { flush: 'post' })
</script>

<template>
  <div class="admin-shell min-h-screen text-slate-100">
    <header class="border-b border-white/10">
      <div class="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-5 py-4 sm:px-8">
        <a href="/" class="flex items-center" aria-label="We Are Samod">
          <img :src="samodLogo" alt="We Are Samod" class="h-9 sm:h-10 w-auto object-contain" />
        </a>
        <button v-if="session" type="button" class="secondary" :disabled="busy" @click="logout">Cerrar sesión</button>
        <a v-else href="/" class="text-sm font-medium text-slate-300 hover:text-white">Volver al inicio</a>
      </div>
    </header>

    <main v-if="checkingSession" class="mx-auto max-w-xl px-5 py-16" aria-busy="true">
      <p role="status">Comprobando el acceso…</p>
    </main>

    <main v-else-if="!session" class="mx-auto max-w-lg px-5 py-12 sm:py-20">
      <form class="surface p-6 sm:p-9" novalidate @submit.prevent="login">
        <h1 class="text-3xl font-semibold tracking-tight text-white">Acceso del equipo</h1>
        <p class="mb-6 mt-2 text-sm leading-relaxed text-slate-300">Inicia sesión para gestionar clientes y mensualidades de Pago Fácil.</p>
        <div class="space-y-4">
          <label class="field">Correo electrónico
            <input id="login-email" v-model="credentials.email" type="email" autocomplete="username" maxlength="254"
              required :disabled="busy" :aria-invalid="Boolean(loginErrors.email)"
              :aria-describedby="loginErrors.email ? 'login-email-error' : undefined" @input="loginErrors.email = ''">
            <span v-if="loginErrors.email" id="login-email-error" class="field-error">{{ loginErrors.email }}</span>
          </label>
          <label class="field">Contraseña
            <input id="login-password" v-model="credentials.password" type="password" autocomplete="current-password"
              required :disabled="busy" :aria-invalid="Boolean(loginErrors.password)"
              :aria-describedby="loginErrors.password ? 'login-password-error' : undefined" @input="loginErrors.password = ''">
            <span v-if="loginErrors.password" id="login-password-error" class="field-error">{{ loginErrors.password }}</span>
          </label>
        </div>
        <p v-if="error" class="mt-4 text-sm text-rose-200" role="alert">{{ error }}</p>
        <button type="submit" class="primary mt-6 w-full" :disabled="busy">{{ busy ? 'Ingresando…' : 'Iniciar sesión' }}</button>
      </form>
      <div v-if="demoCredentials" class="mt-4 rounded-xl border border-violet-300/20 bg-violet-400/10 p-4 text-sm text-violet-100">
        <p class="font-semibold">Demo local · usa datos ficticios</p>
        <p class="mt-1 break-all">{{ demoCredentials.email }} · {{ demoCredentials.password }}</p>
        <button type="button" class="mt-2 font-semibold underline underline-offset-4" :disabled="busy"
          @click="credentials = { ...demoCredentials }; loginErrors = {}; error = ''">Completar credenciales de prueba</button>
      </div>
    </main>

    <main v-else class="mx-auto max-w-7xl px-5 py-8 sm:px-8 sm:py-12">
      <header class="mb-7 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 class="text-3xl font-semibold tracking-tight text-white sm:text-4xl">Panel de mensualidades</h1>
          <p class="mt-2 text-sm text-slate-300">Gestiona los acuerdos de tus clientes y registra sus pagos.</p>
        </div>
        <button type="button" class="primary" :disabled="busy" @click="changeClientView(false); openEditor()">Agregar cliente</button>
      </header>
      <p v-if="demoCredentials" class="mb-4 rounded-xl border border-violet-300/20 bg-violet-400/10 px-4 py-3 text-sm text-violet-100">Demo local. Los cambios de prueba se guardan en este navegador.</p>
      <p v-if="error" ref="errorNotice" tabindex="-1" role="alert" class="mb-4 rounded-xl border border-rose-400/25 bg-rose-400/10 px-4 py-3 text-sm text-rose-100">{{ error }}</p>
      <p v-if="notice" role="status" class="mb-4 rounded-xl border border-emerald-400/25 bg-emerald-400/10 px-4 py-3 text-sm text-emerald-100">{{ notice }}</p>

      <TransferReviewQueue @changed="refreshAfterReview" @expired="report($event, '')" />
      <div class="grid items-start gap-5" :class="{ 'lg:grid-cols-[minmax(18rem,0.78fr)_1.22fr]': clientForm }">
        <section class="surface min-w-0 p-5 sm:p-6" aria-labelledby="staff-clients">
          <div class="mb-4 flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="staff-clients" class="text-xl font-semibold text-white">Clientes</h2>
            <span class="text-sm text-slate-400">{{ visibleClients.length }} {{ visibleClients.length === 1 ? 'cliente' : 'clientes' }}</span>
          </div>
          <div class="mb-4 flex gap-2" role="group" aria-label="Estado de los clientes">
            <button type="button" class="client-filter" :aria-pressed="!showArchived" :disabled="busy" @click="changeClientView(false)">Activos</button>
            <button type="button" class="client-filter" :aria-pressed="showArchived" :disabled="busy" @click="changeClientView(true)">Archivados</button>
          </div>
          <label class="field">Buscar por nombre o RUT
            <input v-model="search" type="search" maxlength="160" placeholder="Nombre, RUT o servicio">
          </label>
          <p v-if="!filteredClients.length" class="mt-5 text-sm text-slate-300">{{ search ? 'No hay coincidencias.' : showArchived ? 'No hay clientes archivados.' : 'Agrega un cliente para configurar su mensualidad.' }}</p>
          <ul v-else class="mt-4 divide-y divide-white/10">
            <li v-for="client in filteredClients" :key="client.id">
              <button type="button" class="group flex w-full flex-wrap items-center justify-between gap-3 rounded-lg py-4 text-left hover:text-violet-200"
                :aria-current="client.id === clientForm?.id ? 'true' : undefined" :disabled="busy" @click="openEditor(client)">
                <span class="min-w-0">
                  <span class="block break-words font-semibold">{{ client.name }}</span>
                  <span class="block break-words text-sm text-slate-400">{{ formatRut(client.rut) }} · {{ client.service }}</span>
                </span>
                <span class="flex items-center gap-3 text-sm">
                  <span v-if="client.active === false" class="status-pill">Archivado</span>
                  <span v-else class="font-semibold">{{ clp.format(client.currentBill?.amount ?? client.amount) }}</span>
                  <span v-if="client.currentBill" class="status-pill" :class="{ 'status-paid': client.currentBill.status === 'paid' }">
                    {{ client.currentBill.status === 'due' && client.currentBill.daysUntilDue < 0 ? 'Vencida' : billLabels[client.currentBill.status] }}
                  </span>
                  <span aria-hidden="true" class="text-violet-300">→</span>
                </span>
              </button>
            </li>
          </ul>
        </section>

        <div v-if="clientForm" class="min-w-0 space-y-5">
          <section class="surface p-5 sm:p-6" aria-labelledby="staff-editor">
            <div class="mb-5 flex flex-wrap items-center justify-between gap-3">
              <h2 id="staff-editor" ref="editorTitle" tabindex="-1" class="text-xl font-semibold text-white">{{ clientForm.id ? 'Acuerdo del cliente' : 'Nuevo cliente' }}</h2>
              <button type="button" class="secondary" :disabled="busy" @click="closeEditor">Cerrar ficha</button>
            </div>
            <form novalidate @submit.prevent="submitClient">
              <fieldset class="grid gap-4 sm:grid-cols-2" :disabled="busy || clientForm.active === false">
                <label class="field">Nombre o empresa
                  <input id="staff-name" v-model="clientForm.name" maxlength="120" placeholder="Ej. Empresa Los Robles"
                    required :disabled="busy" :aria-invalid="Boolean(clientErrors.name)"
                    :aria-describedby="clientErrors.name ? 'staff-name-error' : undefined" @input="clientErrors.name = ''">
                  <span v-if="clientErrors.name" id="staff-name-error" class="field-error">{{ clientErrors.name }}</span>
                </label>
                <label class="field">RUT del titular
                  <input id="staff-rut" :value="clientForm.rut" placeholder="12.345.678-5" autocomplete="off" spellcheck="false"
                    required :disabled="busy" :aria-invalid="Boolean(clientErrors.rut)"
                    :aria-describedby="clientErrors.rut ? 'staff-rut-error' : undefined" @input="updateRut">
                  <span v-if="clientErrors.rut" id="staff-rut-error" class="field-error">{{ clientErrors.rut }}</span>
                </label>
                <label class="field sm:col-span-2">Servicio contratado
                  <input id="staff-service" v-model="clientForm.service" maxlength="160" placeholder="Ej. Mantenimiento web"
                    required :disabled="busy" :aria-invalid="Boolean(clientErrors.service)"
                    :aria-describedby="clientErrors.service ? 'staff-service-error' : undefined" @input="clientErrors.service = ''">
                  <span v-if="clientErrors.service" id="staff-service-error" class="field-error">{{ clientErrors.service }}</span>
                </label>
                <label class="field">Monto mensual en CLP
                  <input id="staff-amount" :value="clientForm.amount" type="text" inputmode="numeric" placeholder="85000"
                    required :disabled="busy" :aria-invalid="Boolean(clientErrors.amount)"
                    :aria-describedby="clientErrors.amount ? 'staff-amount-error' : 'staff-amount-hint'" @input="updateNumber($event, 'amount')">
                  <span v-if="clientErrors.amount" id="staff-amount-error" class="field-error">{{ clientErrors.amount }}</span>
                  <span v-else id="staff-amount-hint" class="hint">Puedes pegar el monto con puntos. Ej. 85.000.</span>
                </label>
                <label class="field">Día de vencimiento
                  <input id="staff-dueDay" :value="clientForm.dueDay" type="text" inputmode="numeric" placeholder="20"
                    required :disabled="busy" :aria-invalid="Boolean(clientErrors.dueDay)"
                    :aria-describedby="clientErrors.dueDay ? 'staff-dueDay-error' : 'staff-dueDay-hint'" @input="updateNumber($event, 'dueDay')">
                  <span v-if="clientErrors.dueDay" id="staff-dueDay-error" class="field-error">{{ clientErrors.dueDay }}</span>
                  <span v-else id="staff-dueDay-hint" class="hint">Del 1 al 31. En un mes corto vence el último día.</span>
                </label>
                <label class="field sm:col-span-2">Ciclo de facturación (mes de inicio / próximo cobro)
                  <input id="staff-billingStartPeriod" v-model="clientForm.billingStartPeriod" type="month"
                    :disabled="busy" :aria-invalid="Boolean(clientErrors.billingStartPeriod)"
                    :aria-describedby="clientErrors.billingStartPeriod ? 'staff-billingStartPeriod-error' : 'staff-billingStartPeriod-hint'"
                    @input="clientErrors.billingStartPeriod = ''">
                  <span v-if="clientErrors.billingStartPeriod" id="staff-billingStartPeriod-error" class="field-error">{{ clientErrors.billingStartPeriod }}</span>
                  <span v-else id="staff-billingStartPeriod-hint" class="hint">Opcional: elige desde qué mes cobrar (ej. próximo mes si este ciclo ya está cubierto). Déjalo vacío para cobrar el mes actual.</span>
                </label>
                <aside class="rounded-xl border border-violet-300/20 bg-violet-300/5 p-4 sm:col-span-2" aria-labelledby="staff-late-policy">
                  <h3 id="staff-late-policy" class="text-sm font-semibold text-violet-100">Política de atraso para todos los clientes</h3>
                  <p class="mt-1 text-sm leading-relaxed text-slate-300">{{ latePolicyMessage }}</p>
                </aside>
                <button v-if="clientForm.active !== false" type="submit" class="primary sm:col-span-2 sm:w-fit">{{ busy ? 'Procesando…' : 'Guardar cliente' }}</button>
              </fieldset>
            </form>
            <div v-if="clientForm.id" class="mt-5 border-t border-white/10 pt-5">
              <div v-if="clientForm.active === false" class="flex flex-wrap items-center justify-between gap-3">
                <p class="text-sm text-slate-300">El cliente está archivado y su RUT quedó fuera de Pago Fácil.</p>
                <button type="button" class="secondary" :disabled="busy" @click="changeClientStatus(true)">Reactivar cliente</button>
              </div>
              <button v-else-if="!confirmArchive" type="button" class="archive-action" :disabled="busy" @click="askToArchive">Archivar cliente</button>
              <div v-else class="rounded-xl border border-rose-400/25 bg-rose-400/5 p-4">
                <p ref="archiveConfirmation" tabindex="-1" class="font-semibold text-rose-100">¿Archivar a {{ clientForm.name }}?</p>
                <p class="mt-1 text-sm text-slate-300">Su RUT dejará de mostrar cobros en Pago Fácil. Podrás revisar su historial y reactivarlo desde Archivados.</p>
                <div class="mt-4 flex flex-wrap gap-2">
                  <button type="button" class="archive-action" :disabled="busy" @click="changeClientStatus(false)">Confirmar archivo</button>
                  <button type="button" class="secondary" :disabled="busy" @click="confirmArchive = false">Cancelar</button>
                </div>
              </div>
            </div>
          </section>

          <section v-if="clientForm.id" class="surface p-5 sm:p-6" aria-labelledby="staff-payments">
            <h2 id="staff-payments" class="text-xl font-semibold text-white">Pagos</h2>
            <div v-if="clientForm.currentBill?.dueDate" class="my-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-black/15 p-4">
              <div>
                <p class="font-semibold">{{ clientForm.currentBill.period }} · {{ clp.format(clientForm.currentBill.amount) }}</p>
                <p class="mt-1 text-sm text-slate-300">Vencimiento {{ date(clientForm.currentBill.dueDate) }} · {{ billLabels[clientForm.currentBill.status] }}</p>
              </div>
              <button v-if="clientForm.currentBill.status === 'due' && !transfer" type="button" class="secondary" :disabled="busy"
                @click="transfer = { paidOn: chileToday(), reference: '' }; transferErrors = {}">Registrar transferencia</button>
            </div>
            <form v-if="transfer" class="mb-5 grid gap-3 sm:grid-cols-2" novalidate @submit.prevent="submitTransfer">
              <label class="field">Fecha de pago
                <input id="transfer-paidOn" v-model="transfer.paidOn" type="date" :max="chileToday()" required :disabled="busy"
                  :aria-invalid="Boolean(transferErrors.paidOn)" :aria-describedby="transferErrors.paidOn ? 'transfer-paidOn-error' : undefined"
                  @input="transferErrors.paidOn = ''">
                <span v-if="transferErrors.paidOn" id="transfer-paidOn-error" class="field-error">{{ transferErrors.paidOn }}</span>
              </label>
              <label class="field">Referencia (opcional)
                <input id="transfer-reference" v-model="transfer.reference" maxlength="120" :disabled="busy"
                  :aria-invalid="Boolean(transferErrors.reference)" :aria-describedby="transferErrors.reference ? 'transfer-reference-error' : undefined"
                  @input="transferErrors.reference = ''">
                <span v-if="transferErrors.reference" id="transfer-reference-error" class="field-error">{{ transferErrors.reference }}</span>
              </label>
              <div class="flex flex-wrap gap-2 sm:col-span-2">
                <button type="submit" class="primary" :disabled="busy">Confirmar transferencia</button>
                <button type="button" class="secondary" :disabled="busy" @click="transfer = null">Cancelar</button>
              </div>
            </form>
            <h3 class="mt-4 text-sm font-semibold text-slate-200">Historial de pagos</h3>
            <p v-if="historyLoading" class="mt-2 text-sm text-slate-300" role="status">Consultando historial…</p>
            <div v-else-if="historyError" class="mt-2">
              <p class="text-sm text-rose-200" role="alert">{{ historyError }}</p>
              <button type="button" class="secondary mt-2" @click="loadHistory(clientForm.id)">Reintentar</button>
            </div>
            <p v-else-if="!payments.length" class="mt-2 text-sm text-slate-400">Todavía no hay pagos registrados.</p>
            <ul v-else class="mt-2 divide-y divide-white/10">
              <li v-for="payment in payments" :key="payment.id" class="flex flex-wrap justify-between gap-2 py-3 text-sm">
                <div class="min-w-0">
                  <p>{{ payment.period }} · {{ payment.method === 'transfer' ? 'Transferencia' : 'Mercado Pago' }}</p>
                  <p class="break-words text-slate-400">{{ date(payment.paidOn) }}<template v-if="payment.reference"> · {{ payment.reference }}</template></p>
                </div>
                <p class="font-semibold">{{ clp.format(payment.amount) }}</p>
              </li>
            </ul>
          </section>
        </div>
      </div>
    </main>
  </div>
</template>

<style scoped>
.admin-shell {
  background: radial-gradient(ellipse at 72% 0%, #211a37 0%, transparent 46%), #080a12;
}

.surface {
  @apply rounded-2xl border border-white/10 bg-[#141725] shadow-glass;
}

.field {
  @apply flex min-w-0 flex-col gap-2 text-sm font-medium text-slate-200;
}

.field input {
  @apply min-h-11 w-full min-w-0 rounded-lg border border-slate-500/70 bg-[#0c1019] px-3 py-2 text-base font-normal text-white placeholder:text-slate-500;
  color-scheme: dark;
}

.field input[aria-invalid='true'] {
  @apply border-rose-400/80;
}

.field-error {
  @apply text-xs font-medium leading-relaxed text-rose-200;
}

.hint {
  @apply text-xs font-normal leading-relaxed text-slate-400;
}

.primary, .secondary {
  @apply inline-flex min-h-11 items-center justify-center rounded-lg px-4 py-2 text-sm font-semibold transition-colors;
}

.primary {
  @apply bg-violet-300 text-[#211331] hover:bg-violet-200;
}

.secondary {
  @apply border border-violet-300/30 bg-violet-300/5 text-violet-100 hover:bg-violet-300/15;
}

.status-pill {
  @apply rounded-full bg-violet-300/10 px-2.5 py-1 text-xs text-violet-100;
}

.status-paid {
  @apply bg-emerald-300/10 text-emerald-200;
}

.client-filter {
  @apply min-h-10 rounded-lg border border-transparent px-3 text-sm font-semibold text-slate-300 hover:text-white;
}

.client-filter[aria-pressed='true'] {
  @apply border-violet-300/30 bg-violet-300/10 text-violet-100;
}

.archive-action {
  @apply min-h-11 rounded-lg border border-rose-400/30 bg-rose-400/10 px-4 py-2 text-sm font-semibold text-rose-100 hover:bg-rose-400/20;
}

:is(a, button, input, h2):focus-visible {
  outline: 2px solid #c4b5fd;
  outline-offset: 3px;
}

:disabled {
  cursor: not-allowed;
  opacity: 0.65;
}
</style>
