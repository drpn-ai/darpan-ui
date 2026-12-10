<template>
  <!-- DAR-UI-182. New Year fireworks: bursts in the two gutters' sky, an anaar and a chakri on the ground. Decoration only,
       inside the village's fixed layer (no clicks, no focus). Still under reduced motion: every burst drawn at its full
       spread, the rockets hidden, the sparks frozen mid-arc. -->
  <div class="village-fireworks" data-village-fireworks>
    <template v-if="sky">
      <svg
        v-for="side in SIDES"
        :key="side"
        :class="['firework-sky', `firework-sky--${side}`]"
        :data-firework-sky="side"
        :viewBox="`0 0 ${FIREWORK_SKY.width} ${FIREWORK_SKY.height}`"
        :preserveAspectRatio="side === 'left' ? 'xMinYMin meet' : 'xMaxYMin meet'"
        overflow="visible"
        focusable="false"
      >
        <template v-for="burst in bursts.filter((b) => b.side === side)" :key="`${burst.x},${burst.y}`">
          <path
            class="firework-rocket"
            data-firework-rocket
            pathLength="1"
            :d="burst.rocket"
            :style="{ stroke: COLOURS[burst.colours[0]!], animationDuration: `${burst.beat}s`, animationDelay: `${burst.delay}s` }"
          />
          <g class="firework-burst" data-firework-burst :style="{ animationDuration: `${burst.beat}s`, animationDelay: `${burst.delay}s` }">
            <template v-for="(mark, i) in burst.marks" :key="i">
              <circle v-if="mark.shape === 'dot'" :cx="mark.cx" :cy="mark.cy" :r="mark.r" :fill="COLOURS[mark.colour]" />
              <path v-else :d="mark.d" fill="none" :stroke="COLOURS[mark.colour]" :stroke-width="mark.width" stroke-linecap="round" />
            </template>
          </g>
        </template>
      </svg>
    </template>

    <svg
      class="firework-ground firework-ground--left"
      data-firework-ground="left"
      :viewBox="`0 0 ${GROUND_BOX.width} ${GROUND_BOX.height}`"
      preserveAspectRatio="xMinYMax meet"
      overflow="visible"
      focusable="false"
    >
      <g data-firework-anaar>
        <g v-for="(spark, i) in sparks" :key="i" :transform="`translate(${ANAAR.x} ${GROUND_Y - 13})`">
          <g class="firework-spark-x" :style="{ '--dx': `${spark.dx}px`, animationDuration: `${spark.duration}s`, animationDelay: `${spark.delay}s` }">
            <circle
              class="firework-spark-y"
              :r="spark.r"
              :fill="COLOURS[spark.colour]"
              :style="{ '--top': `${spark.top}px`, animationDuration: `${spark.duration}s`, animationDelay: `${spark.delay}s` }"
            />
          </g>
        </g>
        <path class="firework-anaar-cone" :d="`M${ANAAR.x - 9} ${GROUND_Y} L${ANAAR.x - 3} ${GROUND_Y - 13} L${ANAAR.x + 3} ${GROUND_Y - 13} L${ANAAR.x + 9} ${GROUND_Y} Z`" />
        <path class="firework-anaar-band" :d="`M${ANAAR.x - 7} ${GROUND_Y - 5} L${ANAAR.x + 7} ${GROUND_Y - 5}`" />
        <ellipse :cx="ANAAR.x" :cy="GROUND_Y - 13" rx="4" ry="2.4" :fill="COLOURS.gold" />
      </g>
    </svg>

    <svg
      class="firework-ground firework-ground--right"
      data-firework-ground="right"
      :viewBox="`0 0 ${GROUND_BOX.width} ${GROUND_BOX.height}`"
      preserveAspectRatio="xMaxYMax meet"
      overflow="visible"
      focusable="false"
    >
      <g data-firework-chakri>
        <g class="firework-chakri-spin">
          <path v-for="(arm, i) in arms" :key="i" :d="arm.d" fill="none" :stroke="COLOURS[arm.colour]" stroke-width="2" stroke-linecap="round" stroke-dasharray="3 2.5" />
          <circle class="firework-chakri-coil" :cx="chakriX" :cy="chakriY" :r="CHAKRI.radius" />
          <path
            class="firework-chakri-swirl"
            :d="`M${chakriX - CHAKRI.radius * 0.55} ${chakriY} a${CHAKRI.radius * 0.55} ${CHAKRI.radius * 0.55} 0 1 1 ${CHAKRI.radius * 1.1} 0 a${CHAKRI.radius * 0.3} ${CHAKRI.radius * 0.3} 0 1 1 ${-CHAKRI.radius * 0.6} 0`"
          />
        </g>
      </g>
    </svg>
  </div>
</template>

<script setup lang="ts">
import {
  ANAAR,
  CHAKRI,
  FIREWORK_BURSTS,
  FIREWORK_SKY,
  GROUND_BOX,
  GROUND_Y,
  anaarSparks,
  burstMarks,
  chakriArms,
  rocketPath,
  type FireworkColour,
} from '../../lib/villageFireworks'

defineProps<{
  /** Room for the sky bursts beside the page (the village decides, once). */
  sky: boolean
}>()

const SIDES = ['left', 'right'] as const
/* The village's first colour (Aditi picked colour over ink on the canvas). The same in both themes. */
const COLOURS: Record<FireworkColour, string> = { gold: '#f2c230', rose: '#e0457b', teal: '#23a597', blue: '#4d7fe0' }

const bursts = FIREWORK_BURSTS.map((b) => ({ ...b, marks: burstMarks(b), rocket: rocketPath(b) }))
const sparks = anaarSparks()
const arms = chakriArms()
const chakriX = GROUND_BOX.width - CHAKRI.fromRight
const chakriY = GROUND_Y - CHAKRI.radius - 1
</script>

<style scoped>
.village-fireworks {
  position: absolute;
  inset: 0;
}

/* As wide as the gutter beside the 1220px page column (6px clear of it), at most the 200px it was drawn at; the bursts
   scale with it, so none goes behind the page on a 1460-1650px screen. */
.firework-sky {
  position: absolute;
  top: 8vh;
  width: min(200px, calc((100vw - 1220px) / 2 - 6px));
  aspect-ratio: 200 / 220;
}

.firework-sky--left {
  left: 0;
}

.firework-sky--right {
  right: 0;
}

/* The ground pieces stand in the village strip, on its ground line, at the screen's two edges. */
.firework-ground {
  position: absolute;
  bottom: 0;
  height: clamp(130px, 22vh, 220px);
  aspect-ratio: 240 / 200;
}

.firework-ground--left {
  left: 0;
}

.firework-ground--right {
  right: 0;
}

.firework-burst {
  transform-box: fill-box;
  transform-origin: center;
}

.firework-rocket {
  fill: none;
  stroke-width: 1.6;
  stroke-linecap: round;
  opacity: 0;
}

.firework-spark-x {
  transform: translateX(calc(var(--dx) * 0.5));
}

.firework-spark-y {
  transform: translateY(calc(var(--top) * -0.8));
}

.firework-anaar-cone {
  fill: var(--village-mask);
  stroke: var(--village-ink);
  stroke-width: 1.4;
  stroke-linejoin: round;
}

.firework-anaar-band {
  stroke: var(--village-soft);
  stroke-width: 1;
}

.firework-chakri-spin {
  transform-box: fill-box;
  transform-origin: center;
}

.firework-chakri-coil {
  fill: var(--village-mask);
  stroke: var(--village-ink);
  stroke-width: 1.4;
}

.firework-chakri-swirl {
  fill: none;
  stroke: var(--village-ink);
  stroke-width: 1;
}

@media (prefers-reduced-motion: no-preference) {
  .firework-burst {
    animation-name: firework-burst;
    animation-timing-function: cubic-bezier(0.15, 0.7, 0.3, 1);
    animation-iteration-count: infinite;
  }

  .firework-rocket {
    stroke-dasharray: 0.22 1;
    animation-name: firework-rocket;
    animation-timing-function: cubic-bezier(0.3, 0.6, 0.5, 1);
    animation-iteration-count: infinite;
  }

  .firework-spark-x {
    animation-name: firework-spark-x;
    animation-timing-function: linear;
    animation-iteration-count: infinite;
  }

  .firework-spark-y {
    animation-name: firework-spark-y;
    animation-iteration-count: infinite;
  }

  .firework-chakri-spin {
    animation: firework-spin 0.55s linear infinite;
  }
}

@keyframes firework-burst {
  0%,
  17% {
    transform: scale(0.08) translateY(0);
    opacity: 0;
  }

  19% {
    opacity: 1;
  }

  52% {
    transform: scale(1) translateY(0);
    opacity: 1;
  }

  100% {
    transform: scale(1.04) translateY(7px);
    opacity: 0;
  }
}

@keyframes firework-rocket {
  0% {
    stroke-dashoffset: 1.22;
    opacity: 0;
  }

  2% {
    opacity: 0.9;
  }

  17% {
    stroke-dashoffset: 0.22;
    opacity: 0.9;
  }

  19%,
  100% {
    stroke-dashoffset: 0;
    opacity: 0;
  }
}

@keyframes firework-spark-x {
  from {
    transform: translateX(0);
  }

  to {
    transform: translateX(var(--dx));
  }
}

/* Up fast, slowing at the top, then falling and fading: an arc out of two straight moves. */
@keyframes firework-spark-y {
  0% {
    transform: translateY(0);
    opacity: 1;
    animation-timing-function: cubic-bezier(0.2, 0.6, 0.4, 1);
  }

  45% {
    transform: translateY(calc(var(--top) * -1));
    opacity: 1;
    animation-timing-function: cubic-bezier(0.5, 0, 0.8, 0.5);
  }

  100% {
    transform: translateY(calc(var(--top) * -0.15));
    opacity: 0;
  }
}

@keyframes firework-spin {
  to {
    transform: rotate(360deg);
  }
}
</style>
