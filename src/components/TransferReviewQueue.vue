<script setup>
import { onMounted, ref } from 'vue'
import { formatRut } from '../payments/rut.js'
import { decideTransferReport, listTransferReports } from '../payments/reviews.js'

const emit = defineEmits(['changed', 'expired'])
const rows = ref([])
const selection = ref(null)
const reason = ref('')
const busy = ref(false)
const error = ref('')
const notice = ref('')
const clp = new Intl.NumberFormat('es-CL', { style: 'currency', currency: 'CLP' })
const dateTime = new Intl.DateTimeFormat('es-CL', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Santiago' })
const labels = { pending: 'En revisión', approved: 'Aprobada', rejected: 'Rechazada' }

function errorMessage(cause, message) {
  if (cause.status === 401) emit('expired', cause)
  else error.value = message
}

async function refresh() {
  busy.value = true
  error.value = ''
  try {
    rows.value = await listTransferReports()
  } catch (cause) {
    errorMessage(cause, 'No pudimos cargar las transferencias. Intenta actualizar.')
  } finally {
    busy.value = false
  }
}

function begin(id, decision) {
  selection.value = { id, decision }
  reason.value = ''
  error.value = ''
  notice.value = ''
}

async function confirm() {
  if (busy.value || !selection.value) return
  const { id, decision } = selection.value
  busy.value = true
  error.value = ''
  try {
    const updated = await decideTransferReport(id, { decision, ...(decision === 'reject' ? { reason: reason.value.trim() } : {}) })
    rows.value = rows.value.map(row => row.id === id ? updated : row)
    selection.value = null
    notice.value = decision === 'approve' ? 'Transferencia aprobada.' : 'Transferencia rechazada.'
    emit('changed', updated.clientId)
  } catch (cause) {
    errorMessage(cause, cause.status === 409
      ? 'El aviso o la mensualidad cambió. Actualiza la lista antes de continuar.'
      : 'No pudimos guardar la decisión. Revisa los datos de la transferencia.')
  } finally {
    busy.value = false
  }
}

function serviceMessage(row) {
  if (row.serviceSuspended) return row.status === 'approved' ? 'Habilitación pendiente del equipo.' : 'Servicio suspendido.'
  if (row.status === 'approved') return ''
  const limit = row.status === 'rejected' ? row.suspensionAt : row.protectedUntil
  if (!limit) return ''
  if (Date.parse(limit) <= Date.now()) return 'Corresponde revisar la suspensión del servicio.'
  return `${row.status === 'pending' ? 'Servicio protegido hasta' : 'Plazo original hasta'} el ${dateTime.format(new Date(limit))}.`
}

onMounted(refresh)
</script>

<template>
  <section class="mb-6 rounded-2xl border border-white/10 bg-[#141725] p-5 sm:p-6" aria-labelledby="transfer-review-title">
    <div class="mb-3 flex flex-wrap items-center justify-between gap-3">
      <h2 id="transfer-review-title" class="text-xl font-semibold text-white">Transferencias por revisar</h2>
      <button type="button" class="rounded-lg border border-violet-300/30 px-3 py-2 text-sm text-violet-100" :disabled="busy" @click="refresh">Actualizar</button>
    </div>
    <p v-if="notice" role="status" class="mb-3 text-sm text-emerald-200">{{ notice }}</p>
    <p v-if="error" role="alert" class="mb-3 text-sm text-rose-200">{{ error }}</p>
    <p v-if="!rows.length && !error" class="text-sm text-slate-300">{{ busy ? 'Cargando avisos…' : 'Todavía no hay avisos de transferencia.' }}</p>
    <ul v-else-if="rows.length" class="divide-y divide-white/10">
      <li v-for="row in rows" :key="row.id" class="py-4">
        <div class="flex flex-wrap items-start justify-between gap-3">
          <div class="min-w-0 break-words">
            <p class="font-semibold text-white">{{ row.systemName }} · {{ row.period }}</p>
            <p class="mt-1 break-all text-xs text-slate-400">Aviso {{ row.id }}</p>
            <p class="mt-1 text-sm text-slate-300">{{ formatRut(row.rut) }} · Transferencia del {{ row.paidOn }}</p>
            <p class="mt-1 text-sm text-slate-300">Informado {{ clp.format(row.amount) }} · Mensualidad {{ clp.format(row.expectedAmount) }}</p>
            <p v-if="serviceMessage(row)" class="mt-1 text-sm text-violet-200">{{ serviceMessage(row) }}</p>
            <p v-if="row.reason" class="mt-1 text-sm text-rose-200">{{ row.reason }}</p>
          </div>
          <span class="rounded-full bg-violet-300/10 px-3 py-1 text-xs font-semibold text-violet-100">{{ labels[row.status] }}</span>
        </div>
        <div v-if="row.status === 'pending' && selection?.id !== row.id" class="mt-3 flex flex-wrap gap-2">
          <button type="button" class="rounded-lg bg-emerald-300/15 px-3 py-2 text-sm font-semibold text-emerald-100 disabled:opacity-50" :disabled="busy || row.amount !== row.expectedAmount" @click="begin(row.id, 'approve')">Aprobar</button>
          <button type="button" class="rounded-lg bg-rose-300/10 px-3 py-2 text-sm font-semibold text-rose-100" :disabled="busy" @click="begin(row.id, 'reject')">Rechazar</button>
        </div>
        <form v-if="selection?.id === row.id" class="mt-3 rounded-lg border border-white/10 p-3" @submit.prevent="confirm">
          <label v-if="selection.decision === 'reject'" class="grid gap-2 text-sm">
            Motivo del rechazo visible para el cliente
            <textarea v-model.trim="reason" class="rounded-lg glass-input px-3 py-2" rows="2" maxlength="250" required :disabled="busy"></textarea>
          </label>
          <p v-else class="text-sm text-slate-200">Confirma solo si comprobaste el abono completo en Mercado Pago.</p>
          <div class="mt-3 flex flex-wrap gap-2 text-sm">
            <button type="submit" class="rounded-lg bg-violet-300 px-3 py-2 font-semibold text-[#211331] disabled:opacity-50" :disabled="busy || (selection.decision === 'reject' && !reason)">{{ selection.decision === 'approve' ? 'Confirmar aprobación' : 'Confirmar rechazo' }}</button>
            <button type="button" class="px-3 py-2 text-violet-100" :disabled="busy" @click="selection = null">Cancelar</button>
          </div>
        </form>
      </li>
    </ul>
  </section>
</template>
