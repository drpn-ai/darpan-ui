<template>
  <!-- DAR-UI-179. The winter village and its falling snow, behind everything: a fixed layer at
       z-index -1 paints above the body's background and below every block on the page, so the
       content covers it and only the gutters (and the gap under the content at the very bottom)
       show it. It takes no clicks, no focus and no scroll. -->
  <div class="winter-village" aria-hidden="true" data-winter-village>
    <div class="winter-village-strip">
      <svg
        v-for="group in WINTER_VILLAGE"
        :key="group.key"
        :class="['winter-village-group', `winter-village-group--${group.key}`]"
        :viewBox="`0 0 ${group.width} ${WINTER_VILLAGE_HEIGHT}`"
        :preserveAspectRatio="group.align"
        :style="group.key === 'front' ? undefined : { aspectRatio: `${group.width} / ${WINTER_VILLAGE_HEIGHT}` }"
        focusable="false"
      >
        <path v-for="(shape, index) in group.shapes" :key="index" :class="`winter-village-${shape.kind}`" :d="shape.d" />
      </svg>
    </div>
    <div class="winter-snow" data-winter-snow>
      <span
        v-for="(flake, index) in SNOWFLAKES"
        :key="index"
        class="winter-flake"
        :style="{ left: `${flake.left}%`, '--winter-drift': `${flake.drift}px`, animationDuration: `${flake.fall}s`, animationDelay: `${flake.delay}s` }"
      >
        <i :style="{ width: `${flake.size}px`, height: `${flake.size}px`, opacity: flake.opacity, animationDuration: `${flake.sway}s` }" />
      </span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { SNOWFLAKES, WINTER_VILLAGE, WINTER_VILLAGE_HEIGHT } from '../../lib/winterVillage'
</script>

<style scoped>
.winter-village {
  position: fixed;
  inset: 0;
  z-index: -1;
  pointer-events: none;
  overflow: hidden;
}

.winter-village-strip {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: clamp(130px, 22vh, 220px);
}

.winter-village-group {
  position: absolute;
  bottom: 0;
  height: 100%;
  display: block;
}

/* The edges pin to the screen's sides, so the gutters always show houses; the middle pins to
   the centre, which is what the gap under the content shows at the very bottom of a page. */
.winter-village-group--left {
  left: 0;
}

.winter-village-group--right {
  right: 0;
}

.winter-village-group--center {
  left: 50%;
  transform: translateX(-50%);
}

.winter-village-group--front {
  left: 0;
  width: 100%;
}

.winter-village-ink {
  fill: var(--village-ink);
}

.winter-village-soft {
  fill: var(--village-soft);
}

.winter-village-mask {
  fill: var(--village-mask);
}

/* The snow is the one decoration that moves (Aditi, DAR-UI-179; playbook "Motion"). Each flake
   falls on its own loop and sways inside it; only transform animates, so it stays off layout. */
.winter-flake {
  position: absolute;
  top: 0;
  animation-name: winter-fall;
  animation-timing-function: linear;
  animation-iteration-count: infinite;
  will-change: transform;
}

.winter-flake > i {
  display: block;
  border-radius: 50%;
  background: var(--village-flake);
  animation-name: winter-sway;
  animation-timing-function: ease-in-out;
  animation-iteration-count: infinite;
  animation-direction: alternate;
}

@keyframes winter-fall {
  from {
    transform: translate3d(0, -24px, 0);
  }

  to {
    transform: translate3d(var(--winter-drift), calc(100vh + 24px), 0);
  }
}

@keyframes winter-sway {
  from {
    transform: translateX(-6px);
  }

  to {
    transform: translateX(6px);
  }
}

@media (prefers-reduced-motion: reduce) {
  .winter-snow {
    display: none;
  }
}

@media print {
  .winter-village {
    display: none;
  }
}
</style>
