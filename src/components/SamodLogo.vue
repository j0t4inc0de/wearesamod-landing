<script setup>
import { ref, onMounted, onUnmounted, useId } from 'vue'
import wordmarkNoO from '../assets/samod-wordmark-no-o.png'

defineProps({
  sizeClass: { type: String, default: 'h-9 sm:h-10 w-auto' },
})

const gradId = `samod-logo-orb-${useId()}`
const orbRef = ref(null)
const eyeOffset = ref({ x: 0, y: 0 })
const isHappy = ref(false)
const boopTick = ref(0)

// Exact geometry measured from samod-logo.png (697x223)
const ORB_CX = 493.5
const ORB_CY = 146.5
const ORB_R = 62

const CURIOUS_GLANCES = [
  { x: 11, y: -4.5 },
  { x: 0, y: 0 },
  { x: -11, y: -3 },
  { x: 9, y: 5.5 },
  { x: 0, y: -7.5 },
  { x: -8.5, y: 4.5 },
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
    const el = orbRef.value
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
    const strength = Math.min(1, dist / 240)
    eyeOffset.value = {
      x: Number((Math.cos(angle) * 14.5 * strength).toFixed(2)),
      y: Number((Math.sin(angle) * 12.5 * strength).toFixed(2)),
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

  const lookY = delta > 0 ? 11.5 : -11.5
  eyeOffset.value = { x: eyeOffset.value.x * 0.4, y: lookY }

  if (scrollResetTimer) window.clearTimeout(scrollResetTimer)
  scrollResetTimer = window.setTimeout(() => {
    eyeOffset.value = { x: 0, y: 0 }
  }, 480)
}

const triggerBoop = (event) => {
  if (event) {
    event.preventDefault()
    event.stopPropagation()
  }
  isHappy.value = true
  boopTick.value += 1
  eyeOffset.value = { x: 0, y: -3 }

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
  <svg
    viewBox="0 0 697 223"
    fill="none"
    overflow="visible"
    xmlns="http://www.w3.org/2000/svg"
    :class="['block select-none', sizeClass]"
    role="img"
    aria-label="We Are Samod"
  >
    <defs>
      <radialGradient :id="gradId" cx="35%" cy="28%" r="72%">
        <stop offset="0%" stop-color="#9470FF" />
        <stop offset="65%" stop-color="#7D56F8" />
        <stop offset="100%" stop-color="#6642E4" />
      </radialGradient>
    </defs>

    <!-- Exact extracted wordmark ('we are sam_d') -->
    <image :href="wordmarkNoO" x="0" y="0" width="697" height="223" />

    <!-- Live interactive squishy 'o' mascot -->
    <g
      ref="orbRef"
      class="cursor-pointer touch-manipulation"
      role="button"
      tabindex="0"
      aria-label="Tocar mascota de We Are Samod"
      @click="triggerBoop"
      @keydown.enter.prevent="triggerBoop"
      @keydown.space.prevent="triggerBoop"
    >
      <g :key="boopTick" :class="boopTick > 0 ? 'samod-logo-squish' : ''">
        <circle :cx="ORB_CX" :cy="ORB_CY" :r="ORB_R" :fill="`url(#${gradId})`" />

        <g
          :style="{
            transform: `translate(${eyeOffset.x}px, ${eyeOffset.y}px)`,
            transition: 'transform 140ms cubic-bezier(0.22, 1, 0.36, 1)',
          }"
        >
          <template v-if="isHappy">
            <path
              d="M463 149 Q475.5 129 488 149"
              stroke="#FFFFFF"
              stroke-width="9.5"
              stroke-linecap="round"
              fill="none"
            />
            <path
              d="M499 149 Q511.5 129 524 149"
              stroke="#FFFFFF"
              stroke-width="9.5"
              stroke-linecap="round"
              fill="none"
            />
          </template>
          <template v-else>
            <ellipse class="samod-logo-eye" cx="475.5" cy="143" rx="8.2" ry="20.5" fill="#FFFFFF" />
            <ellipse class="samod-logo-eye" cx="511.5" cy="143" rx="8.2" ry="20.5" fill="#FFFFFF" />
          </template>
        </g>
      </g>
    </g>
  </svg>
</template>

<style scoped>
@keyframes samodLogoBlink {
  0%, 92%, 100% { transform: scaleY(1); }
  95% { transform: scaleY(0.1); }
  98% { transform: scaleY(1); }
}
@keyframes samodLogoSquish {
  0% { transform: scale(1, 1); }
  26% { transform: scale(1.2, 0.8); }
  54% { transform: scale(0.9, 1.12); }
  78% { transform: scale(1.05, 0.96); }
  100% { transform: scale(1, 1); }
}
.samod-logo-eye {
  transform-box: fill-box;
  transform-origin: center;
  animation: samodLogoBlink 5.4s ease-in-out infinite;
}
.samod-logo-squish {
  transform-box: fill-box;
  transform-origin: center;
  animation: samodLogoSquish 480ms cubic-bezier(0.22, 1, 0.36, 1);
}
@media (prefers-reduced-motion: reduce) {
  .samod-logo-eye, .samod-logo-squish { animation: none; }
}
</style>
