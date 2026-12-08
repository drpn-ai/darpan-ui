<template>
  <!-- DAR-UI-179. The winter village and its falling snow, behind everything: a fixed layer at
       z-index -1 paints above the body's background and below every block on the page, so the
       content covers it and only the gutters (and the gap under the content at the very bottom)
       show it. It takes no clicks, no focus and no scroll. -->
  <div class="winter-village" aria-hidden="true" data-winter-village :data-show-playing="showPlaying ? '' : undefined">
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
        <!-- A gust from the left takes the snowman's hat and drops it in the snow; surprised, he hops
             over, puts it back on and hops home. Still (and under reduced motion) he is the calm
             snowman with his hat on, which is also the first and last frame of the loop. -->
        <template v-if="group.actor">
          <g class="winter-actor" data-winter-actor>
            <g class="winter-actor-hop">
              <path v-for="(shape, index) in group.actor.balls" :key="`ball-${index}`" :class="`winter-village-${shape.kind}`" :d="shape.d" />
              <!-- the snowballs stay round; only what is on them turns, so it reads as his head turning -->
              <g class="winter-actor-turn" :style="{ transformOrigin: `${group.actor.footX}px ${group.actor.footY}px` }">
                <path v-for="(shape, index) in group.actor.body" :key="`body-${index}`" :class="`winter-village-${shape.kind}`" :d="shape.d" />
                <g class="winter-actor-calm">
                  <path v-for="(shape, index) in group.actor.calm" :key="index" :class="`winter-village-${shape.kind}`" :d="shape.d" />
                </g>
                <g class="winter-actor-surprised">
                  <path v-for="(shape, index) in group.actor.surprised" :key="index" :class="`winter-village-${shape.kind}`" :d="shape.d" />
                </g>
              </g>
            </g>
            <!-- outside the hop, so the hat lies still in the snow while he hops over to it, and outside
                 the turn, so it keeps covering the top of his head while his face turns -->
            <g class="winter-actor-hat-x">
              <g class="winter-actor-hat" :style="{ transformOrigin: `${group.actor.hatX}px ${group.actor.hatY}px` }">
                <path v-for="(shape, index) in group.actor.hat" :key="index" :class="`winter-village-${shape.kind}`" :d="shape.d" />
              </g>
            </g>
          </g>
          <g class="winter-actor-wind">
            <path v-for="(shape, index) in group.actor.wind" :key="index" :class="`winter-village-${shape.kind}`" :d="shape.d" />
          </g>
        </template>
      </svg>
    </div>
    <!-- DAR-UI-182. The day's occasion scene (occasions.ts), in the gutters and on the strip's ground: after the
         strip, so the kids and the ground fireworks stand in front of the houses, and under the snow. -->
    <VillageFireworks v-if="drawnScene === 'fireworks'" :sky="skyRoom" />
    <VillageKitePlay v-else-if="drawnScene === 'kite-play'" :width="screenWidth" />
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
import { defineAsyncComponent, onBeforeUnmount, type Component } from 'vue'
import { PAGE_COLUMN_WIDTH, SNOWFLAKES, WINTER_VILLAGE, WINTER_VILLAGE_HEIGHT } from '../../lib/winterVillage'
import type { VillageScene } from '../../lib/occasions'
import { beginShow, showPlaying } from '../../lib/villageShow'
import VillageFireworks from './VillageFireworks.vue'
// Only on Sankranti, so its timeline (some 40 KB) loads only then. A chunk that fails to load (a tab open across a
// deploy) costs only the decoration: the village draws no kites and raises no error.
const NO_SCENE: Component = { render: () => null }
const VillageKitePlay = defineAsyncComponent<Component>(() =>
  import('./VillageKitePlay.vue').then((module) => module.default as Component, () => NO_SCENE))

const props = withDefaults(defineProps<{
  /** DAR-UI-182. The day's occasion scene, read once at app start (App.vue); none most days. */
  scene?: VillageScene | null
}>(), { scene: null })

/* Read once, like the rest of the village. The page column is at most 1220px (.app-shell): the sky (fireworks, kites)
   needs a gutter of 120px beside it, and a phone gets no scene at all. Fireworks keep their ground pieces in between;
   the kite play is nothing without its kites, so it goes with the sky. */
const SKY_MIN_WIDTH = PAGE_COLUMN_WIDTH + 2 * 120
const SCENE_MIN_WIDTH = 769
const screenWidth = typeof window === 'undefined' ? SKY_MIN_WIDTH : window.innerWidth
const skyRoom = screenWidth >= SKY_MIN_WIDTH
const drawnScene: VillageScene | null =
  screenWidth < SCENE_MIN_WIDTH ? null : props.scene === 'kite-play' && !skyRoom ? null : props.scene

/* A scene is a show for as long as the village draws it, so the snowman stands still beside it. */
const endScene = drawnScene ? beginShow('scene') : null
onBeforeUnmount(() => endScene?.())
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
  border-radius: var(--radius-pill);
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

/* The windy snowman (Aditi 2026-12-08). One 36 s loop, still for most of it. A gust sweeps in from
   the screen's left edge (78%) and lifts his hat (80%); he is surprised (80.4%) as it tumbles right
   and lands upright in the snow (84.5%). He hops over to it (85-89.5%), tosses it back on and smiles
   (90-91%), turns with a little hop (91.2-92%), hops home (92-96.5%), and turns back to face right
   with another hop (96.8-97.6%). A turn moves only his face, scarf and arms: they squeeze in toward
   the middle, cross over and widen out the other way (speeding in, slowing out), while the
   snowballs and the hat stay put: his head turning, not a card flipping.
   Seamless: every keyframe below ends (100%) exactly where it starts (0%), the calm, hatted pose,
   and WinterVillage.spec.ts holds that.
   The hat sits inside .winter-actor, so while it lies in the snow it moves by the opposite of his
   run (130px back to 0px over the same 85-89.5% with the same easing) and stays put on screen. Keep
   those stops and RUN_X in step if you change them.
   The hat's flight is three animations, each with its own easing (one easing over many stops stops
   it dead at every stop): across (.winter-actor-hat-x), up then down like a thrown thing, and its
   spin (both on .winter-actor-hat, through the translate and rotate properties). */
.winter-actor-surprised,
.winter-actor-wind {
  opacity: 0;
}

.winter-actor-turn,
.winter-actor-hat {
  transform-box: view-box;
}

@media (prefers-reduced-motion: no-preference) {
  .winter-actor,
  .winter-actor-turn,
  .winter-actor-hop,
  .winter-actor-calm,
  .winter-actor-surprised,
  .winter-actor-hat-x,
  .winter-actor-hat,
  .winter-actor-wind {
    animation-duration: 36s;
    animation-iteration-count: infinite;
    animation-timing-function: ease-in-out;
  }

  .winter-actor {
    animation-name: winter-actor-run;
  }

  .winter-actor-turn {
    animation-name: winter-actor-turn;
  }

  .winter-actor-hop {
    animation-name: winter-actor-hop;
  }

  .winter-actor-calm {
    animation-name: winter-actor-calm;
  }

  .winter-actor-surprised {
    animation-name: winter-actor-surprised;
  }

  .winter-actor-hat-x {
    animation-name: winter-actor-hat-x;
  }

  .winter-actor-hat {
    animation-name: winter-actor-hat-y, winter-actor-hat-spin;
  }

  .winter-actor-wind {
    animation-name: winter-actor-wind;
    animation-timing-function: linear;
  }
}

/* The hat lands 130px off (RUN_X), in the open snow between the pines and the church; he hops to
   108px, an arm's reach short of it, so it flips up beside him and onto his head instead of
   rising through him. */
@keyframes winter-actor-run {
  0%,
  85% {
    transform: translateX(0);
  }

  89.5%,
  92% {
    transform: translateX(108px);
  }

  96.5%,
  100% {
    transform: translateX(0);
  }
}

/* Drawn facing right (the carrot), so he faces the hat as drawn; he turns only to go home, and
   back on arriving. Each turn spans one hop (winter-actor-hop 91.2-92% and 96.8-97.6%). */
@keyframes winter-actor-turn {
  0%,
  91.2% {
    transform: scaleX(1);
    animation-timing-function: ease-in;
  }

  91.6% {
    transform: scaleX(0.12);
  }

  91.601% {
    transform: scaleX(-0.12);
    animation-timing-function: ease-out;
  }

  92%,
  96.8% {
    transform: scaleX(-1);
    animation-timing-function: ease-in;
  }

  97.2% {
    transform: scaleX(-0.12);
  }

  97.201% {
    transform: scaleX(0.12);
    animation-timing-function: ease-out;
  }

  97.6%,
  100% {
    transform: scaleX(1);
  }
}

/* Three hops each way, and a higher one for each turn. */
@keyframes winter-actor-hop {
  0%,
  85%,
  86.5%,
  88%,
  89.5%,
  91.2%,
  92%,
  93.5%,
  95%,
  96.5%,
  96.8%,
  97.6%,
  100% {
    transform: translateY(0);
  }

  85.75%,
  87.25%,
  88.75%,
  92.75%,
  94.25%,
  95.75% {
    transform: translateY(-5px);
  }

  91.6%,
  97.2% {
    transform: translateY(-7px);
  }
}

@keyframes winter-actor-calm {
  0%,
  80.3% {
    opacity: 1;
  }

  80.4%,
  90.9% {
    opacity: 0;
  }

  91%,
  100% {
    opacity: 1;
  }
}

@keyframes winter-actor-surprised {
  0%,
  80.3% {
    opacity: 0;
  }

  80.4%,
  90.9% {
    opacity: 1;
  }

  91%,
  100% {
    opacity: 0;
  }
}

/* Across: one push from the gust, fast then slowing, to RUN_X; then, lying in the snow, the
   opposite of his run so it stays put on screen (130 - 108 = 22px beside him when he stops); then
   in from his side as he flips it up onto his head. */
@keyframes winter-actor-hat-x {
  0%,
  80% {
    translate: 0 0;
    animation-timing-function: ease-out;
  }

  84.5%,
  85% {
    translate: 130px 0;
    animation-timing-function: ease-in-out;
  }

  89.5%,
  90% {
    translate: 22px 0;
    animation-timing-function: ease-in-out;
  }

  91%,
  100% {
    translate: 0 0;
  }
}

/* Up and down, about the brim's middle (transform-origin, set from WindySnowman): it rises and
   slows (ease-out), falls faster and faster (ease-in) 50px down onto the snow, and bounces once.
   He tosses it up and it drops onto his head; while he hops home it hops with him (the same stops
   and easing as winter-actor-hop). */
@keyframes winter-actor-hat-y {
  0%,
  80% {
    translate: 0 0;
    animation-timing-function: ease-out;
  }

  81.8% {
    translate: 0 -28px;
    animation-timing-function: ease-in;
  }

  84.5% {
    translate: 0 50px;
    animation-timing-function: ease-out;
  }

  84.9% {
    translate: 0 46px;
    animation-timing-function: ease-in;
  }

  85.3%,
  90% {
    translate: 0 50px;
    animation-timing-function: ease-out;
  }

  90.55% {
    translate: 0 -14px;
    animation-timing-function: ease-in;
  }

  91%,
  91.2%,
  92%,
  93.5%,
  95%,
  96.5%,
  96.8%,
  97.6%,
  100% {
    translate: 0 0;
    animation-timing-function: ease-in-out;
  }

  92.75%,
  94.25%,
  95.75% {
    translate: 0 -5px;
    animation-timing-function: ease-in-out;
  }

  91.6%,
  97.2% {
    translate: 0 -7px;
    animation-timing-function: ease-in-out;
  }
}

/* One clockwise turn with the wind, slowing as it lands level (10deg undoes the hat's tilt; the
   switch from 370deg to 10deg is the same picture), straightened as it goes back on. */
@keyframes winter-actor-hat-spin {
  0%,
  80% {
    rotate: 0deg;
    animation-timing-function: ease-out;
  }

  84.5% {
    rotate: 370deg;
  }

  84.501%,
  90% {
    rotate: 10deg;
    animation-timing-function: ease-in-out;
  }

  91%,
  100% {
    rotate: 0deg;
  }
}

/* Unseen at 85-100%, the lines slide back to their start off screen. */
@keyframes winter-actor-wind {
  0%,
  78%,
  100% {
    transform: translateX(0);
    opacity: 0;
  }

  79%,
  83% {
    opacity: 1;
  }

  85% {
    transform: translateX(240px);
    opacity: 0;
  }
}

/* DAR-UI-182. One show at a time: while a scene or the New Year welcome plays, the snowman stands in his loop's first
   frame (calm, hat on). Placed after the loop's own rules so it wins on equal specificity. */
@media (prefers-reduced-motion: no-preference) {
  .winter-village[data-show-playing] .winter-actor,
  .winter-village[data-show-playing] .winter-actor-turn,
  .winter-village[data-show-playing] .winter-actor-hop,
  .winter-village[data-show-playing] .winter-actor-calm,
  .winter-village[data-show-playing] .winter-actor-surprised,
  .winter-village[data-show-playing] .winter-actor-hat-x,
  .winter-village[data-show-playing] .winter-actor-hat,
  .winter-village[data-show-playing] .winter-actor-wind {
    animation-name: none;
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
