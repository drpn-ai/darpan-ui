<template>
  <!-- DAR-UI-182. Makar Sankranti: the kite play, in screen pixels along the bottom of the village. Decoration only.
       Each moving part carries its SMIL track from villageKitePlay; under reduced motion none is drawn and every part
       holds the flying frame (the kite up, both kids standing). -->
  <svg
    class="village-kite-play"
    data-village-kite-play
    :viewBox="`0 0 ${width} ${KITE_FRAME.height}`"
    :style="{ width: `${width}px`, height: `${KITE_FRAME.height}px` }"
    focusable="false"
  >
    <!-- the rival's string, from its flyer out of sight under the page, until the cut -->
    <path class="kite-string" data-kite-string="rival" :d="scene.rivalString[STILL_INDEX]" stroke-opacity=".75">
      <template v-if="moving">
        <animate attributeName="d" v-bind="sampled(scene.rivalString)" />
        <animate attributeName="opacity" calcMode="discrete" v-bind="{ ...RIVAL_STRING_SHOWS, ...loop }" />
      </template>
    </path>
    <g data-kite="rival" :transform="`translate(${scene.rivalKite[STILL_INDEX]})`">
      <animateTransform v-if="moving" attributeName="transform" type="translate" v-bind="sampled(scene.rivalKite)" />
      <g :transform="`rotate(${scene.rivalTurn[STILL_INDEX]})`">
        <animateTransform v-if="moving" attributeName="transform" type="rotate" v-bind="sampled(scene.rivalTurn)" />
        <path class="kite-string" d="M0 3.3 q7 14 -2 26 q-9 12 2 26" stroke-width=".9" stroke-opacity=".8" opacity="0">
          <animate v-if="moving" attributeName="opacity" calcMode="discrete" v-bind="{ ...CUT_STRING_SHOWS, ...loop }" />
        </path>
        <g class="kite-sway"><path v-for="(part, i) in kite(11)" :key="i" v-bind="part" :fill="part.fill === 'kite' ? KITE_COLOURS.blue : part.fill" /></g>
      </g>
    </g>

    <path class="kite-string" data-kite-string="flyer" :d="scene.flyerString[STILL_INDEX]" stroke-opacity=".8">
      <animate v-if="moving" attributeName="d" v-bind="sampled(scene.flyerString)" />
    </path>
    <g data-kite="flyer" :transform="`translate(${scene.flyerKite[STILL_INDEX]})`">
      <animateTransform v-if="moving" attributeName="transform" type="translate" v-bind="sampled(scene.flyerKite)" />
      <g class="kite-sway"><path v-for="(part, i) in kite(15)" :key="i" v-bind="part" :fill="part.fill === 'kite' ? KITE_COLOURS.saffron : part.fill" /></g>
    </g>

    <!-- the manja between the flyer's free hand and the spool -->
    <path class="kite-string" data-kite-string="manja" :d="scene.manja[STILL_INDEX]" stroke-width=".9" stroke-opacity=".8">
      <animate v-if="moving" attributeName="d" v-bind="sampled(scene.manja)" />
    </path>

    <g v-for="index in PAINT_ORDER" :key="index" :transform="`translate(0 ${KITE_FRAME.ground})`">
      <g data-kite-kid :transform="`translate(${scene.kidMoves[index]![STILL_INDEX]})`">
        <animateTransform v-if="moving" attributeName="transform" type="translate" v-bind="sampled(scene.kidMoves[index]!)" />
        <g :transform="`scale(${KIDS[index]!.dir * KIDS[index]!.scale} ${KIDS[index]!.scale})`">
          <g v-for="leg in LEGS" :key="leg" transform="translate(0 -18)">
            <g :transform="turnAt(KIDS[index]!.joints[leg])">
              <animateTransform v-if="moving" v-bind="turn(KIDS[index]!.joints[leg])" />
              <path class="kite-limb-pen" d="M0 0 L0 15" stroke-width="5.6" />
              <path class="kite-limb-fill" d="M0 0 L0 15" stroke-width="3" />
              <ellipse class="kite-ink" cx="1.8" cy="16.4" rx="3.6" ry="2.2" />
            </g>
          </g>
          <g :transform="turnAt(KIDS[index]!.joints.lean, 0, -18)">
            <animateTransform v-if="moving" v-bind="turn(KIDS[index]!.joints.lean, 0, -18)" />
            <g transform="translate(-3 -34)">
              <g :transform="turnAt(KIDS[index]!.joints.armB)">
                <animateTransform v-if="moving" v-bind="turn(KIDS[index]!.joints.armB)" />
                <path class="kite-limb-pen" d="M0 0 L0 11" stroke-width="4.8" />
                <path class="kite-limb-fill" d="M0 0 L0 11" stroke-width="2.2" />
                <circle cx="0" cy="12" r="2.1" :fill="KITE_COLOURS[KIDS[index]!.hat]" class="kite-pen" stroke-width=".8" />
              </g>
            </g>
            <path class="kite-fill kite-pen" d="M-5.5 -37 Q0 -39.5 5.5 -37 L8.5 -17 Q0 -14.5 -8.5 -17 Z" stroke-width="1.5" stroke-linejoin="round" />
            <path class="kite-soft-line" d="M-7.3 -26.5 Q0 -25 7.3 -26.5" stroke-width=".9" />
            <path class="kite-pen" d="M.6 -36.5 L.9 -16" stroke-width=".7" />
            <g transform="translate(-4.6 -38.4)">
              <g :transform="turnAt(KIDS[index]!.joints.tail)">
                <animateTransform v-if="moving" v-bind="turn(KIDS[index]!.joints.tail)" />
                <path d="M0 0 Q-5.5 .4 -11 -3" fill="none" :stroke="KITE_COLOURS[KIDS[index]!.scarf]" stroke-width="2.4" stroke-linecap="round" />
              </g>
            </g>
            <path d="M-5 -38.6 Q1 -40.6 6 -38.6" fill="none" :stroke="KITE_COLOURS[KIDS[index]!.scarf]" stroke-width="2.8" stroke-linecap="round" />
            <g :transform="turnAt(KIDS[index]!.joints.head, 1, -38)">
              <animateTransform v-if="moving" v-bind="turn(KIDS[index]!.joints.head, 1, -38)" />
              <circle class="kite-fill kite-pen" cx="1" cy="-45" r="7.2" stroke-width="1.5" />
              <circle class="kite-ink" cx="4.4" cy="-45.6" r=".95" />
              <circle class="kite-soft" cx="5.3" cy="-43" r="1.3" />
              <path class="kite-pen" d="M2.4 -41.6 Q4.6 -39.8 6.6 -42.1" fill="none" stroke-width=".9" stroke-linecap="round" :opacity="1 - mouthOpenAt(index)">
                <animate v-if="moving" v-bind="mouth(index, false)" />
              </path>
              <ellipse class="kite-ink" cx="4.6" cy="-41.2" rx="1.5" ry="1.9" :opacity="mouthOpenAt(index)">
                <animate v-if="moving" v-bind="mouth(index, true)" />
              </ellipse>
              <path class="kite-pen" d="M-6.6 -46.6 Q-6 -55 1 -54.6 Q8 -54.2 7.9 -46.9 Q1 -48.9 -6.6 -46.6 Z" :fill="KITE_COLOURS[KIDS[index]!.hat]" stroke-width="1.2" stroke-linejoin="round" />
              <circle class="kite-fill kite-pen" cx="-2.6" cy="-55.4" r="2.3" stroke-width=".9" />
            </g>
            <g transform="translate(4 -34)">
              <g :transform="turnAt(KIDS[index]!.joints.armF)">
                <animateTransform v-if="moving" v-bind="turn(KIDS[index]!.joints.armF)" />
                <path class="kite-limb-pen" d="M0 0 L0 11" stroke-width="4.8" />
                <path class="kite-limb-fill" d="M0 0 L0 11" stroke-width="2.2" />
                <circle cx="0" cy="12" r="2.1" :fill="KITE_COLOURS[KIDS[index]!.hat]" class="kite-pen" stroke-width=".8" />
                <template v-if="KIDS[index]!.spool">
                  <!-- the spool (charkhi), turning as the string pays out: 23 turns a loop -->
                  <g>
                    <animateTransform v-if="moving" attributeName="transform" type="rotate" values="0 0 13;-8280 0 13" v-bind="loop" />
                    <circle cx="0" cy="13" r="4.6" fill="#d9a066" class="kite-pen" stroke-width="1" />
                    <circle cx="0" cy="13" r="2.2" fill="#f5e6c8" class="kite-pen" stroke-width=".7" />
                    <path class="kite-pen" d="M-4.6 13 L4.6 13 M0 8.4 L0 17.6" stroke-width=".6" />
                  </g>
                  <path d="M-8 13 L8 13" stroke="#8b6b4a" stroke-width="1.4" stroke-linecap="round" />
                </template>
              </g>
            </g>
          </g>
        </g>
      </g>
    </g>
  </svg>
</template>

<script setup lang="ts">
import {
  CUT_STRING_SHOWS,
  KIDS,
  KITE_COLOURS,
  KITE_FRAME,
  KITE_PLAY_SECONDS,
  RIVAL_STRING_SHOWS,
  SAMPLE_TIMES,
  STILL_INDEX,
  sampleScene,
  type Joint,
  type JointTrack,
} from '../../lib/villageKitePlay'

const props = defineProps<{
  /** The screen's width in pixels, read once by the village. */
  width: number
}>()

/* Read once, like the rest of the village: under reduced motion no track is drawn at all. */
const moving = !(typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches)

const scene = sampleScene(props.width)
/* the spool kid, the flyer in front of him, the little one in front of both */
const PAINT_ORDER = [1, 0, 2] as const
const LEGS: Joint[] = ['legB', 'legF']
const loop = { dur: `${KITE_PLAY_SECONDS}s`, repeatCount: 'indefinite' }
const sampleTimes = SAMPLE_TIMES.join(';')

function sampled(values: readonly (string | number)[]) {
  return { values: values.join(';'), keyTimes: sampleTimes, ...loop }
}

function turnAt(track: JointTrack, cx = 0, cy = 0): string {
  return `rotate(${track.still} ${cx} ${cy})`
}

function turn(track: JointTrack, cx = 0, cy = 0) {
  return {
    attributeName: 'transform',
    type: 'rotate',
    values: track.values.map((v) => `${v} ${cx} ${cy}`).join(';'),
    keyTimes: track.keyTimes.join(';'),
    keySplines: track.keySplines.join(';'),
    calcMode: 'spline',
    ...loop,
  }
}

function mouthOpenAt(index: number): number {
  const { open, keyTimes } = KIDS[index]!.mouth
  const now = (STILL_INDEX * (KITE_PLAY_SECONDS / (SAMPLE_TIMES.length - 1))) / KITE_PLAY_SECONDS
  let state = open[0]!
  keyTimes.forEach((t, i) => {
    if (t <= now) state = open[i]!
  })
  return state
}

function mouth(index: number, opened: boolean) {
  const { open, keyTimes } = KIDS[index]!.mouth
  return { attributeName: 'opacity', calcMode: 'discrete', values: open.map((o) => (opened ? o : 1 - o)).join(';'), keyTimes: keyTimes.join(';'), ...loop }
}

/** A patang centred on its bridle: body, spars, tail. `fill: 'kite'` takes the kite's own colour. */
function kite(s: number) {
  return [
    { d: `M0 ${-1.15 * s} L${s} 0 L0 ${1.15 * s} L${-s} 0 Z`, fill: 'kite', class: 'kite-pen', 'stroke-width': 1.6, 'stroke-linejoin': 'round' as const },
    { d: `M0 ${-1.15 * s} L0 ${1.15 * s} M${-s} 0 Q0 ${-0.55 * s} ${s} 0`, fill: 'none', class: 'kite-pen', 'stroke-width': 1.1 },
    { d: `M0 ${1.1 * s} L${-0.32 * s} ${1.55 * s} L${0.32 * s} ${1.55 * s} Z`, fill: 'kite', class: 'kite-pen', 'stroke-width': 1.2, 'stroke-linejoin': 'round' as const },
  ]
}
</script>

<style scoped>
.village-kite-play {
  position: absolute;
  left: 0;
  bottom: 0;
}

.kite-pen,
.kite-limb-pen {
  stroke: var(--village-ink);
}

.kite-limb-pen,
.kite-limb-fill {
  fill: none;
  stroke-linecap: round;
}

.kite-limb-fill {
  stroke: var(--village-mask);
}

.kite-fill {
  fill: var(--village-mask);
}

.kite-ink {
  fill: var(--village-ink);
}

.kite-soft {
  fill: var(--village-soft);
}

.kite-soft-line {
  fill: none;
  stroke: var(--village-soft);
}

.kite-string {
  fill: none;
  stroke: var(--village-ink);
  stroke-width: 1;
}

.kite-sway {
  transform-box: fill-box;
  transform-origin: 50% 60%;
}

@media (prefers-reduced-motion: no-preference) {
  .kite-sway {
    animation: kite-sway 3.4s ease-in-out infinite alternate;
  }
}

@keyframes kite-sway {
  from {
    transform: rotate(-6deg);
  }

  to {
    transform: rotate(6deg);
  }
}
</style>
