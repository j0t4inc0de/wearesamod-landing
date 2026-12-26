<script setup>
import { ref } from 'vue'

const form = ref({
  name: '',
  email: '',
  phone: '',
  company: '',
  message: ''
})

// Submission State
const status = ref('idle') // 'idle' | 'submitting' | 'success' | 'whatsapp_fallback'
const whatsappFallbackUrl = ref('')
const mailtoFallbackUrl = ref('')
const whatsappDisplay = ref('')

// Production n8n webhook URL
const webhookUrl = ref(import.meta.env.VITE_N8N_WEBHOOK_URL || 'https://n8n.wearesamod.com/webhook/contact')

function buildContactLinks(digits, email) {
  const lines = [
    'Hola We Are Samod, quiero solicitar una auditoría / cotización:',
    '',
    `Nombre: ${form.value.name}`,
    `Correo: ${form.value.email}`,
    `Teléfono: ${form.value.phone}`,
    form.value.company ? `Empresa: ${form.value.company}` : null,
    `Proyecto / Proceso: ${form.value.message}`,
  ].filter((line) => line !== null)

  const body = lines.join('\n')
  const cleanDigits = String(digits || '').replace(/[^\d]/g, '')
  const wspUrl = cleanDigits
    ? `https://wa.me/${cleanDigits}?text=${encodeURIComponent(body)}`
    : ''
  const targetEmail = email || 'contacto@wearesamod.com'
  const mailUrl = `mailto:${encodeURIComponent(targetEmail)}?subject=${encodeURIComponent(
    `Solicitud de auditoría - ${form.value.name || 'Cliente Web'}`
  )}&body=${encodeURIComponent(body)}`

  return { wspUrl, mailUrl }
}

async function resolveFallbackContact() {
  let digits = String(import.meta.env.VITE_WHATSAPP_NUMBER || '').replace(/[^\d]/g, '')
  let display = String(import.meta.env.VITE_WHATSAPP_DISPLAY || '')
  let email = 'contacto@wearesamod.com'

  if (!digits) {
    try {
      const cfgController = new AbortController()
      const cfgTimer = setTimeout(() => cfgController.abort(), 1800)
      const cfgRes = await fetch('/api/contact-config', { signal: cfgController.signal })
      clearTimeout(cfgTimer)
      if (cfgRes.ok) {
        const data = await cfgRes.json()
        digits = String(data.whatsappNumber || '').replace(/[^\d]/g, '')
        display = String(data.whatsappDisplay || '')
        email = data.email || email
      }
    } catch {
      // Fall back to email only if config is unavailable
    }
  }

  return { digits, display, email }
}

const handleSubmit = async () => {
  if (status.value === 'submitting') return
  status.value = 'submitting'

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 2500)

  try {
    const response = await fetch(webhookUrl.value, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        ...form.value,
        submittedAt: new Date().toISOString(),
        source: 'Landing Page'
      }),
      signal: controller.signal
    })
    clearTimeout(timer)

    if (response.ok || response.status === 200 || response.status === 201) {
      status.value = 'success'
      form.value = { name: '', email: '', phone: '', company: '', message: '' }
      return
    }
    throw new Error(`HTTP ${response.status}`)
  } catch {
    clearTimeout(timer)
    const { digits, display, email } = await resolveFallbackContact()
    const { wspUrl, mailUrl } = buildContactLinks(digits, email)
    whatsappFallbackUrl.value = wspUrl
    mailtoFallbackUrl.value = mailUrl
    whatsappDisplay.value = display
    status.value = 'whatsapp_fallback'
  }
}
</script>

<template>
  <section id="contact" class="py-24 relative px-6 md:px-12 bg-brand-darker/20">
    <!-- Glow Orbs -->
    <div class="glow-orb w-[300px] h-[300px] bg-brand-accent/15 top-1/3 -right-20"></div>

    <div class="max-w-5xl mx-auto relative z-10">
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-12 items-stretch">
        
        <!-- Left Side Info -->
        <div class="lg:col-span-5 flex flex-col justify-between">
          <div>
            <span class="text-xs font-bold uppercase tracking-widest text-brand-primary mb-3 block">Da el Primer Paso</span>
            <h2 class="text-4xl md:text-6xl font-medium text-white mb-6 tracking-tight" style="font-family: 'Canela Deck', 'Playfair Display', serif;">
              Agendemos una <span class="bg-gradient-to-r from-brand-primary to-brand-accent bg-clip-text text-transparent italic" style="font-family: 'Canela Deck', 'Playfair Display', serif;">Conversación</span>
            </h2>
            <p class="text-brand-muted text-sm leading-relaxed mb-8">
              Cuéntanos en qué consiste tu negocio y qué procesos manuales te gustaría eliminar. Te responderemos en menos de 24 horas hábiles.
            </p>
          </div>

          <!-- Contact Channels Info -->
          <div class="space-y-6">
            <div class="flex items-center gap-4">
              <div class="w-10 h-10 rounded-xl bg-brand-primary/10 border border-brand-primary/20 flex items-center justify-center text-brand-primary">
                <svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/>
                  <circle cx="12" cy="10" r="3"/>
                </svg>
              </div>
              <div>
                <h4 class="text-xs font-bold text-white uppercase tracking-wider">Ubicación</h4>
                <p class="text-sm text-brand-muted">Los Ángeles, Región del Biobío, Chile</p>
              </div>
            </div>

            <div class="flex items-center gap-4">
              <div class="w-10 h-10 rounded-xl bg-brand-primary/10 border border-brand-primary/20 flex items-center justify-center text-brand-primary">
                <svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/>
                  <polyline points="22,6 12,13 2,6"/>
                </svg>
              </div>
              <div>
                <h4 class="text-xs font-bold text-white uppercase tracking-wider">Email</h4>
                <a href="mailto:contacto@wearesamod.com" class="text-sm text-brand-muted hover:text-white transition-colors">contacto@wearesamod.com</a>
              </div>
            </div>

            <div class="flex items-center gap-4">
              <div class="w-10 h-10 rounded-xl bg-brand-primary/10 border border-brand-primary/20 flex items-center justify-center text-brand-primary">
                <svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <rect x="4" y="4" width="16" height="16" rx="2" ry="2"/>
                  <rect x="9" y="9" width="6" height="6"/>
                  <line x1="9" y1="1" x2="9" y2="4"/>
                  <line x1="15" y1="1" x2="15" y2="4"/>
                  <line x1="9" y1="20" x2="9" y2="23"/>
                  <line x1="15" y1="20" x2="15" y2="23"/>
                  <line x1="20" y1="9" x2="23" y2="9"/>
                  <line x1="20" y1="15" x2="23" y2="15"/>
                  <line x1="1" y1="9" x2="4" y2="9"/>
                  <line x1="1" y1="15" x2="4" y2="15"/>
                </svg>
              </div>
              <div>
                <h4 class="text-xs font-bold text-white uppercase tracking-wider">Infraestructura</h4>
                <p class="text-xs text-brand-secondary font-medium">n8n Engine • HTTPS SSL • Local Deploy</p>
              </div>
            </div>
          </div>
        </div>

        <!-- Right Side Glass Form -->
        <div class="lg:col-span-7 p-8 md:p-10 rounded-3xl glass-panel border-brand-border/60 shadow-glass">
          
          <!-- Idle / Submitting states -->
          <form v-if="status === 'idle' || status === 'submitting'" @submit.prevent="handleSubmit" class="space-y-6">
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-6">
              <!-- Nombre -->
              <div class="flex flex-col gap-2">
                <label for="name" class="text-xs font-bold text-brand-text uppercase tracking-wide">Nombre</label>
                <input 
                  id="name"
                  v-model="form.name"
                  type="text" 
                  required
                  placeholder="Tu nombre"
                  class="px-4 py-3 rounded-xl glass-input text-sm"
                  :disabled="status === 'submitting'"
                />
              </div>

              <!-- Email -->
              <div class="flex flex-col gap-2">
                <label for="email" class="text-xs font-bold text-brand-text uppercase tracking-wide">Correo Electrónico</label>
                <input 
                  id="email"
                  v-model="form.email"
                  type="email" 
                  required
                  placeholder="ejemplo@empresa.cl"
                  class="px-4 py-3 rounded-xl glass-input text-sm"
                  :disabled="status === 'submitting'"
                />
              </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-6">
              <!-- Teléfono -->
              <div class="flex flex-col gap-2">
                <label for="phone" class="text-xs font-bold text-brand-text uppercase tracking-wide">WhatsApp / Teléfono</label>
                <input 
                  id="phone"
                  v-model="form.phone"
                  type="tel" 
                  required
                  placeholder="+56 9 1234 5678"
                  class="px-4 py-3 rounded-xl glass-input text-sm"
                  :disabled="status === 'submitting'"
                />
              </div>

              <!-- Empresa -->
              <div class="flex flex-col gap-2">
                <label for="company" class="text-xs font-bold text-brand-text uppercase tracking-wide">Empresa (Opcional)</label>
                <input 
                  id="company"
                  v-model="form.company"
                  type="text" 
                  placeholder="Nombre de tu negocio"
                  class="px-4 py-3 rounded-xl glass-input text-sm"
                  :disabled="status === 'submitting'"
                />
              </div>
            </div>

            <!-- Mensaje -->
            <div class="flex flex-col gap-2">
              <label for="message" class="text-xs font-bold text-brand-text uppercase tracking-wide">¿Qué proceso te gustaría automatizar?</label>
              <textarea 
                id="message"
                v-model="form.message"
                required
                rows="4"
                placeholder="Ej: Tengo problemas respondiendo WhatsApps / Necesito procesar PDFs de facturas..."
                class="px-4 py-3 rounded-xl glass-input text-sm resize-none"
                :disabled="status === 'submitting'"
              ></textarea>
            </div>

            <!-- Submit Button -->
            <button 
              type="submit"
              :disabled="status === 'submitting'"
              class="relative group w-full py-4 rounded-xl text-sm font-semibold tracking-wide text-white bg-brand-primary hover:bg-brand-primary transition-all duration-300 hover:shadow-neon-primary overflow-hidden flex items-center justify-center gap-2"
            >
              <div class="absolute top-3 right-[80%] group-hover:top-12 group-hover:-right-4 z-10 w-40 h-40 rounded-full group-hover:scale-[4] group-hover:opacity-50 duration-700 ease-out bg-purple-900"></div>
              <div class="absolute top-3 right-[80%] group-hover:top-12 group-hover:-right-4 z-10 w-32 h-32 rounded-full group-hover:scale-[4] group-hover:opacity-50 duration-700 ease-out bg-purple-800"></div>
              <div class="absolute top-3 right-[80%] group-hover:top-12 group-hover:-right-4 z-10 w-24 h-24 rounded-full group-hover:scale-[4] group-hover:opacity-50 duration-700 ease-out bg-purple-700"></div>
              <div class="absolute top-3 right-[80%] group-hover:top-12 group-hover:-right-4 z-10 w-14 h-14 rounded-full group-hover:scale-[4] group-hover:opacity-50 duration-700 ease-out bg-purple-600"></div>
              
              <span class="z-10 relative flex items-center gap-2">
                <svg v-if="status === 'submitting'" class="animate-spin -ml-1 h-5 w-5 text-white" fill="none" viewBox="0 0 24 24">
                  <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                  <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
                {{ status === 'submitting' ? 'Preparando solicitud...' : 'Enviar Solicitud' }}
              </span>
            </button>
          </form>

          <!-- WhatsApp Instant Fallback State (when n8n is offline / unreachable) -->
          <div v-else-if="status === 'whatsapp_fallback'" class="h-full flex flex-col items-center justify-center text-center py-8 space-y-6">
            <div class="w-16 h-16 rounded-full bg-brand-secondary/15 border border-brand-secondary/30 flex items-center justify-center text-brand-secondary">
              <svg class="w-8 h-8" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/>
              </svg>
            </div>
            <div class="space-y-2">
              <h3 class="text-xl font-bold text-white">¡Tu mensaje está listo!</h3>
              <p class="text-sm text-brand-muted max-w-md mx-auto leading-relaxed">
                Preparamos tu solicitud con todos tus datos para enviarla directo por WhatsApp y responderte más rápido.
              </p>
            </div>

            <div class="w-full max-w-sm space-y-3">
              <a
                v-if="whatsappFallbackUrl"
                :href="whatsappFallbackUrl"
                target="_blank"
                rel="noopener noreferrer"
                class="w-full py-3.5 px-5 rounded-xl text-sm font-bold text-emerald-950 bg-brand-secondary hover:opacity-95 transition-opacity flex items-center justify-center gap-2"
              >
                <span>Abrir WhatsApp con mi solicitud</span>
              </a>
              <a
                :href="mailtoFallbackUrl"
                class="w-full py-3 px-5 rounded-xl text-xs font-semibold text-white glass-panel hover:border-brand-primary/50 transition-colors flex items-center justify-center"
              >
                Enviar por correo (contacto@wearesamod.com)
              </a>
              <button
                type="button"
                @click="status = 'idle'"
                class="w-full py-2 text-xs font-medium text-brand-muted hover:text-white transition-colors"
              >
                Volver y editar datos
              </button>
            </div>
          </div>

          <!-- Success State -->
          <div v-else-if="status === 'success'" class="h-full flex flex-col items-center justify-center text-center py-12 space-y-6">
            <div class="w-16 h-16 rounded-full bg-brand-secondary/10 border border-brand-secondary/20 flex items-center justify-center animate-bounce">
              <svg class="w-8 h-8 text-brand-secondary" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
                <polyline points="20 6 9 17 4 12"/>
              </svg>
            </div>
            <div>
              <h3 class="text-xl font-bold text-white mb-2">¡Solicitud Enviada con Éxito!</h3>
              <p class="text-sm text-brand-muted max-w-sm mx-auto">
                Tu solicitud ha ingresado a nuestra cola de automatización en n8n. Un agente (o nosotros en persona) te contactará a la brevedad.
              </p>
            </div>
            <button 
              @click="status = 'idle'" 
              class="px-6 py-2.5 text-xs font-semibold text-white rounded-lg glass-panel hover:border-brand-primary/50 transition-colors"
            >
              Enviar otro mensaje
            </button>
          </div>

        </div>

      </div>
    </div>
  </section>
</template>

<style scoped>
@import url('https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,400;0,500;1,400;1,500&display=swap');
</style>
