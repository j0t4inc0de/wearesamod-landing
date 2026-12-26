<script setup>
import { ref, onMounted, onUnmounted, useId } from 'vue'

const props = defineProps({
  sizeClass: { type: String, default: 'w-10 h-10' },
  interactive: { type: Boolean, default: true },
})

const gradId = `samod-orb-${useId()}`
const svgRef = ref(null)
const eyeOffset = ref({ x: 0, y: 0 })
const isHappy = ref(false)
const boopTick = ref(0)

const CURIOUS_GLANCES = [
  { x: 4.5, y: -1.8 },
  { x: 0, y: 0 },
  { x: -4.5, y: -1.2 },
  { x: 3.6, y: 2.2 },
  { x: 0, y: -3.2 },
  { x: -3.2, y: 1.8 },
  { x: 0, y: 0 },
]

let rafId = null
let happyTimer = null
let scrollResetTimer = null
let glanceInterval = null
let lastMouseTs = 0
let lastScrollY = 0
let glanceIdx = 0

const handleMouseMove = (event) => {
  lastMouseTs = Date.now()
  if (rafId !== null) return
  const clientX = event.clientX
  const clientY = event.clientY

  rafId = window.requestAnimationFrame(() => {
    rafId = null
    const el = svgRef.value
    if (!el) return
    const rect = el.getBoundingClientRect()
    const cx = rect.left + rect.width / 2
    const cy = rect.top + rect.height / 2
    const dx = clientX - cx
    const dy = clientY - cy
    const dist = Math.hypot(dx, dy)

    if (dist < 1) {
      eyeOffset.value = { x: 0, y: 0 }
      return
    }

    const angle = Math.atan2(dy, dx)
    const strength = Math.min(1, dist / 220)
    eyeOffset.value = {
      x: Number((Math.cos(angle) * 6.2 * strength).toFixed(2)),
      y: Number((Math.sin(angle) * 5.4 * strength).toFixed(2)),
    }
  })
}

const handleMouseLeave = () => {
  eyeOffset.value = { x: 0, y: 0 }
}

const handleScroll = () => {
  if (Date.now() - lastMouseTs < 1500) return
  const currentY = window.scrollY || 0
  const delta = currentY - lastScrollY
  lastScrollY = currentY
  if (Math.abs(delta) < 2) return

  const lookY = delta > 0 ? 4.8 : -4.8
  eyeOffset.value = { x: eyeOffset.value.x * 0.4, y: lookY }

  if (scrollResetTimer) window.clearTimeout(scrollResetTimer)
  scrollResetTimer = window.setTimeout(() => {
    eyeOffset.value = { x: 0, y: 0 }
  }, 480)
}

const triggerBoop = (event) => {
  if (!props.interactive) return
  if (event) {
    event.preventDefault()
    event.stopPropagation()
  }
  isHappy.value = true
  boopTick.value += 1
  eyeOffset.value = { x: 0, y: -1.5 }

  if (happyTimer) window.clearTimeout(happyTimer)
  happyTimer = window.setTimeout(() => {
    isHappy.value = false
    eyeOffset.value = { x: 0, y: 0 }
  }, 950)
}

onMounted(() => {
  if (typeof window === 'undefined') return
  const reduced =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (reduced) return

  lastScrollY = window.scrollY || 0
  window.addEventListener('mousemove', handleMouseMove, { passive: true })
  window.addEventListener('scroll', handleScroll, { passive: true })
  document.addEventListener('mouseleave', handleMouseLeave)

  glanceInterval = window.setInterval(() => {
    if (Date.now() - lastMouseTs < 3500) return
    glanceIdx = (glanceIdx + 1) % CURIOUS_GLANCES.length
    eyeOffset.value = CURIOUS_GLANCES[glanceIdx]
  }, 2800)
})

onUnmounted(() => {
  if (typeof window === 'undefined') return
  window.removeEventListener('mousemove', handleMouseMove)
  window.removeEventListener('scroll', handleScroll)
  document.removeEventListener('mouseleave', handleMouseLeave)
  if (rafId !== null) window.cancelAnimationFrame(rafId)
  if (happyTimer) window.clearTimeout(happyTimer)
  if (scrollResetTimer) window.clearTimeout(scrollResetTimer)
  if (glanceInterval) window.clearInterval(glanceInterval)
})
</script>

<template>
  <button
    v-if="interactive"
    type="button"
    @click="triggerBoop"
    aria-label="Saludar a la mascota de We Are Samod"
    title="Tócame"
    class="inline-flex items-center justify-center rounded-full cursor-pointer select-none touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary"
  >
    <svg
      ref="svgRef"
      viewBox="0 0 64 64"
      fill="none"
      overflow="visible"
      xmlns="http://www.w3.org/2000/svg"
      :class="sizeClass"
      role="img"
      aria-label="Mascota We Are Samod"
    >
      <defs>
        <radialGradient :id="gradId" cx="35%" cy="28%" r="72%">
          <stop offset="0%" stop-color="#9470FF" />
          <stop offset="65%" stop-color="#7D56F8" />
          <stop offset="100%" stop-color="#633FE0" />
        </radialGradient>
      </defs>

      <g :key="boopTick" :class="boopTick > 0 ? 'samod-squish' : ''">
        <circle cx="32" cy="32" r="30" :fill="`url(#${gradId})`" />
        <g
          :style="{
            transform: `translate(${eyeOffset.x}px, ${eyeOffset.y}px)`,
            transition: 'transform 150ms cubic-bezier(0.22, 1, 0.36, 1)',
          }"
        >
          <template v-if="isHappy">
            <path d="M19.8 34.5 Q25.2 25.5 30.6 34.5" stroke="#FFFFFF" stroke-width="4.2" stroke-linecap="round" fill="none" />
            <path d="M33.4 34.5 Q38.8 25.5 44.2 34.5" stroke="#FFFFFF" stroke-width="4.2" stroke-linecap="round" fill="none" />
          </template>
          <template v-else>
            <ellipse class="samod-eye" cx="25.2" cy="32" rx="4.2" ry="9.4" fill="#FFFFFF" />
            <ellipse class="samod-eye" cx="38.8" cy="32" rx="4.2" ry="9.4" fill="#FFFFFF" />
          </template>
        </g>
      </g>
    </svg>
  </button>

  <svg
    v-else
    ref="svgRef"
    viewBox="0 0 64 64"
    fill="none"
    overflow="visible"
    xmlns="http://www.w3.org/2000/svg"
    :class="sizeClass"
    role="img"
    aria-label="Mascota We Are Samod"
  >
    <defs>
      <radialGradient :id="gradId" cx="35%" cy="28%" r="72%">
        <stop offset="0%" stop-color="#9470FF" />
        <stop offset="65%" stop-color="#7D56F8" />
        <stop offset="100%" stop-color="#633FE0" />
      </radialGradient>
    </defs>
    <circle cx="32" cy="32" r="30" :fill="`url(#${gradId})`" />
    <g
      :style="{
        transform: `translate(${eyeOffset.x}px, ${eyeOffset.y}px)`,
        transition: 'transform 150ms cubic-bezier(0.22, 1, 0.36, 1)',
      }"
    >
      <ellipse class="samod-eye" cx="25.2" cy="32" rx="4.2" ry="9.4" fill="#FFFFFF" />
      <ellipse class="samod-eye" cx="38.8" cy="32" rx="4.2" ry="9.4" fill="#FFFFFF" />
    </g>
  </svg>
</template>

<style scoped>
@keyframes samodBlink {
  0%, 92%, 100% { transform: scaleY(1); }
  95% { transform: scaleY(0.12); }
  98% { transform: scaleY(1); }
}
@keyframes samodSquish {
  0% { transform: scale(1, 1); }
  26% { transform: scale(1.18, 0.82); }
  54% { transform: scale(0.92, 1.1); }
  78% { transform: scale(1.04, 0.97); }
  100% { transform: scale(1, 1); }
}
.samod-eye {
  transform-box: fill-box;
  transform-origin: center;
  animation: samodBlink 5.4s ease-in-out infinite;
}
.samod-squish {
  transform-box: fill-box;
  transform-origin: center;
  animation: samodSquish 480ms cubic-bezier(0.22, 1, 0.36, 1);
}
@media (prefers-reduced-motion: reduce) {
  .samod-eye, .samod-squish { animation: none; }
}
</style>
