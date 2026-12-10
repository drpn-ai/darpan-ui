<template>
  <!-- DAR-UI-182. The New Year welcome: confetti falls once over the page for WELCOME_MS while Tara says the greeting,
       then nothing remains. Above the page, under the mascot dock; it takes no clicks, no focus and is not read out
       (Tara's bubble carries the words). -->
  <div v-if="falling" class="new-year-confetti" aria-hidden="true" data-new-year-confetti>
    <i
      v-for="(piece, index) in CONFETTI"
      :key="index"
      class="confetti-piece"
      data-confetti-piece
      :style="{
        left: `${piece.left}%`,
        width: `${piece.width}px`,
        height: `${piece.height}px`,
        background: piece.colour,
        animationDuration: `${piece.fall}s`,
        animationDelay: `${piece.delay}s`,
        '--confetti-drift': `${piece.drift}px`,
        '--confetti-turn': `${piece.turn}deg`,
      }"
    />
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch, type WatchStopHandle } from 'vue'
import { preferenceFacade } from '../../lib/api/facade'
import { greetingText } from '../../lib/mascotGreetings'
import { QUIET_MS, WELCOME_MS, seenKey, shouldWelcome, welcomeYear } from '../../lib/newYearWelcome'
import { previewOccasionKey } from '../../lib/occasions'
import { beginShow } from '../../lib/villageShow'
import { useMascotStore } from '../../stores/mascot'

/* The village's colours; ~60 flat pieces, the same on every load. Each lands inside WELCOME_MS. */
const COLOURS = ['#f2c230', '#e0457b', '#23a597', '#4d7fe0', '#f08a24']
const CONFETTI = (() => {
  let s = 2027
  const rnd = () => (s = (s * 9301 + 49297) % 233280) / 233280
  return Array.from({ length: 60 }, (_, i) => {
    const delay = Math.round(rnd() * 90) / 100
    return {
      left: Math.round(rnd() * 1000) / 10,
      width: 6 + Math.round(rnd() * 4),
      height: 3 + Math.round(rnd() * 3),
      colour: COLOURS[i % COLOURS.length]!,
      delay,
      fall: Math.round((2.4 + rnd() * (WELCOME_MS / 1000 - 2.4 - delay)) * 100) / 100,
      drift: Math.round((rnd() - 0.5) * 160),
      turn: Math.round(360 + rnd() * 540) * (rnd() < 0.5 ? -1 : 1),
    }
  })
})()

const mascot = useMascotStore()
/* Read once, at mount (newYearWelcome.ts). */
/** noticeOpen: App's top-centre notice is showing; the welcome waits for it like it waits for Tara's bubble. */
const props = withDefaults(defineProps<{ noticeOpen?: boolean }>(), { noticeOpen: false })

const now = new Date()
const year = welcomeYear(now)
const preview = previewOccasionKey() === 'new-year-confetti'
const moving = !(typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches)

const falling = ref(false)
let started = false
let gone = false
let timer: ReturnType<typeof setTimeout> | null = null
let endShow: (() => void) | null = null
let stopWaiting: WatchStopHandle | null = null
let quiet: ReturnType<typeof setTimeout> | null = null

function start(): void {
  if (started || gone) return
  started = true
  // "seen" goes on the account as it starts; if the write fails it still plays, because the read said unseen
  if (!preview) preferenceFacade.storeMyPreference(seenKey(year), new Date().toISOString()).catch(() => {})
  const words = greetingText('new-year', year)
  if (words) mascot.greet(words, WELCOME_MS)
  if (moving) {
    endShow = beginShow('confetti')
    falling.value = true
  }
  timer = setTimeout(finish, WELCOME_MS)
}

function finish(): void {
  falling.value = false
  endShow?.()
  endShow = null
}

onMounted(async () => {
  const welcome = preview || (await shouldWelcome(now, (signal) => preferenceFacade.getMyPreference(seenKey(year), signal)))
  if (!welcome || gone) return
  // Tara's bubble (a warning or a nudge) and the top-centre notice go first, and so do the warnings a page raises once
  // its data is in: the welcome starts after QUIET_MS with all of them clear, in this visit (notices never overlap)
  stopWaiting = watch(
    () => mascot.hasWarnings || mascot.nudgeText !== null || props.noticeOpen,
    (busy) => {
      if (quiet) clearTimeout(quiet)
      quiet = null
      if (busy || started) return
      quiet = setTimeout(() => {
        quiet = null
        stopWaiting?.()
        start()
      }, QUIET_MS)
    },
    { immediate: true },
  )
})

onBeforeUnmount(() => {
  gone = true
  stopWaiting?.()
  if (quiet) clearTimeout(quiet)
  if (timer) clearTimeout(timer)
  finish()
})
</script>

<style scoped>
.new-year-confetti {
  position: fixed;
  inset: 0;
  z-index: 44;
  pointer-events: none;
  overflow: hidden;
}

.confetti-piece {
  position: absolute;
  top: 0;
  /* stylelint-disable-next-line scale-unlimited/declaration-strict-value -- a confetti scrap's barely-rounded corner, smaller than any radius role */
  border-radius: 1px;
  transform: translate3d(0, -6vh, 0);
  animation-name: confetti-fall;
  animation-timing-function: cubic-bezier(0.3, 0.1, 0.6, 1);
  animation-fill-mode: both;
}

@keyframes confetti-fall {
  from {
    transform: translate3d(0, -6vh, 0) rotate(0deg);
    opacity: 1;
  }

  85% {
    opacity: 1;
  }

  to {
    transform: translate3d(var(--confetti-drift), 104vh, 0) rotate(var(--confetti-turn));
    opacity: 0;
  }
}
</style>
