<template>
  <!--
    The mark is built from flat fills only — no stroke. A stroked version needs its
    weight re-tuned at every size and goes muddy under 24px. Every colour is a --mascot-*
    token, so one copy serves both themes: one light fur with knocked-out features on dark,
    rust fur with white markings and black features on light (DAR-UI-131).

    Three things carry the species: ears set wide and tilted out, a broad fluffy
    head, and the tear stripes running from each eye to the jaw. Drafts that shrank
    the ears or added brow spots read as a bear and a mouse respectively.

    The viewBox is deliberately larger than the artwork's own 0-64 grid. Measured, the
    ears run from -4.8 to 68.8, so on a plain 0 0 64 64 box both were sliced flat down
    their outer edges — invisible while a pill sat behind them, obvious the moment the
    character stood on its own. The margin also leaves room for the ears to rotate when
    listening without clipping at the extremes.
  -->
  <svg
    class="mascot"
    :class="[`mascot--d${detail}`, {
      'mascot--listening': listening,
      'mascot--speaking': speaking,
      'mascot--alerting': alerting,
      'mascot--alerted': alerted,
      'mascot--wearing-bow': bow !== null,
      'mascot--held': held,
      'mascot--wearing-hat': hat,
      'mascot--festive': hat,
      [`mascot--look-${look}`]: look !== null,
    }]"
    viewBox="-6 -9 76 76"
    focusable="false"
    aria-hidden="true"
  >
    <!-- DAR-UI-178. In season the hat takes the ears' place: Aditi's pick on the design canvas. -->
    <g v-if="!hat" class="mascot-ear mascot-ear--l">
      <ellipse class="mascot-ear-out" cx="11" cy="17" rx="11.5" ry="12" transform="rotate(-28 11 17)" />
      <ellipse
        v-if="detail >= 2"
        class="mascot-ear-in"
        cx="11.5"
        cy="18.5"
        rx="5.6"
        ry="6"
        transform="rotate(-28 11.5 18.5)"
      />
    </g>
    <g v-if="!hat" class="mascot-ear mascot-ear--r">
      <ellipse class="mascot-ear-out" cx="53" cy="17" rx="11.5" ry="12" transform="rotate(28 53 17)" />
      <ellipse
        v-if="detail >= 2"
        class="mascot-ear-in"
        cx="52.5"
        cy="18.5"
        rx="5.6"
        ry="6"
        transform="rotate(28 52.5 18.5)"
      />
    </g>

    <!--
      DAR-UI-119. The bow is the active tenant, worn. It is drawn BEFORE the head so the chin covers
      its top edge — that overlap is the whole illusion of wearing it — and it lives inside this svg
      so the warning hop and the listening tilt carry it; an overlay beside the face stayed put while
      the face moved. Hand-tied on purpose: uneven wings and a knot a few degrees off level. The knot
      holds the FULL name, wrapping to two lines rather than cutting it.
    -->
    <g v-if="bow" class="mascot-bow" data-mascot-bow>
      <g
        v-for="wing in bow.wings"
        :key="wing.side"
        :class="['mascot-bow-wing', `mascot-bow-wing--${wing.side}`]"
        :transform="wing.transform"
      >
        <path class="mascot-bow-lobe" :d="BOW_WING_LOBE" />
        <path v-for="fold in BOW_WING_FOLDS" :key="fold" class="mascot-bow-fold" :d="fold" />
      </g>
      <g :transform="bow.knotTransform">
        <rect
          class="mascot-bow-knot"
          :x="bow.knot.x"
          :y="bow.knot.y"
          :width="bow.knot.width"
          :height="bow.knot.height"
          :rx="BOW_KNOT_RADIUS"
        />
        <text class="mascot-bow-text" text-anchor="middle" dominant-baseline="central" :font-size="BOW_FONT_SIZE">
          <tspan v-for="line in bow.lines" :key="line.y" x="32" :y="line.y">{{ line.text }}</tspan>
        </text>
      </g>
    </g>

    <path
      class="mascot-head"
      d="M32 16c-12 0-21.5 5-24 14-1.5 5 .5 7-1 9.5-1.2 2.5 2 4 2.5 6.5.7 3.5 5.5 5 8.5 7 4 2.5 9 3.5 14 3.5s10-1 14-3.5c3-2 7.8-3.5 8.5-7 .5-2.5 3.7-4 2.5-6.5-1.5-2.5.5-4.5-1-9.5-2.5-9-12-14-24-14Z"
    />

    <path class="mascot-stripe" d="M21.4 40.2c-.6 3.8-2 7-3.8 9.4l-2.4-1.4c1.9-2.6 3.2-6 3.7-9.6z" />
    <path class="mascot-stripe" d="M42.6 40.2c.6 3.8 2 7 3.8 9.4l2.4-1.4c-1.9-2.6-3.2-6-3.7-9.6z" />

    <!-- DAR-UI-182. Republic Day: three painted stripes on each cheek, saffron, white and green. -->
    <g v-if="look === 'cheek-stripes'" class="mascot-cheeks" data-mascot-cheek-stripes>
      <g v-for="cheek in CHEEK_STRIPES.cheeks" :key="cheek.side" :transform="cheek.transform">
        <rect
          v-for="stripe in cheek.stripes"
          :key="stripe.colour"
          :class="`mascot-cheek-${stripe.colour}`"
          :x="stripe.x"
          :y="stripe.y"
          :width="CHEEK_STRIPES.stripe.width"
          :height="CHEEK_STRIPES.stripe.height"
          :rx="CHEEK_STRIPES.stripe.radius"
        />
      </g>
    </g>

    <!--
      Brows. Drawn the way the nose and mouth are — a filled path in the ground colour, no stroke,
      because the mark has none anywhere and a stroked brow would need its weight re-tuned at every
      size. They sit at y 27-29, clear of the lash fan below (29.4 down); the two must not touch or
      the upper-outer corner turns to mud at dock scale.

      TAPERED, thick at the outer end and thinning inward, so the brow carries an angle before
      anything rotates it — a level bar of even weight needs a bigger rotation to read, and there is
      not much room to rotate at 58px.

      The two are true mirrors about x=32 (19.9 <-> 44.1, 27.1 <-> 36.9). That makes them the one
      handed pair on the face: "inner end up" is a NEGATIVE rotation on the left and a POSITIVE one
      on the right, and getting a sign wrong reads as a drawing error rather than an expression.
      There is a test pinning both.
    -->
    <template v-if="detail >= 2">
      <path class="mascot-brow mascot-brow--l" d="M19.9 27.9 Q23.5 25.9 27.1 27.1 Q23.5 27.3 19.9 28.9 Z" />
      <path class="mascot-brow mascot-brow--r" d="M44.1 27.9 Q40.5 25.9 36.9 27.1 Q40.5 27.3 44.1 28.9 Z" />
    </template>

    <!--
      Lashes. Drawn in the feature colour, like the eyes (the page ground in the dark theme, black
      on rust in the light one). In the dark theme that is forced by the construction: the head is a solid currentColor fill and each eye is
      punched out of it, so a dark lash would be dark-on-dark the instant it left the patch.
      Light wedges leaving a light patch are the only version whose silhouette survives.

      Flat fills, no stroke, for the reason the mark has none anywhere: a stroked lash needs
      its weight re-tuned at every size and turns to mud at dock scale.

      There are two fans, one per eye state, because a fan cannot serve both. The open set is
      sampled off the eye ellipse at 105, 137 and 167 degrees — upper-outer only, since a fan
      reaching over the inner corner read as a startled brow — with bases at 0.8 of the radius
      so they sit inside the patch and leave no seam where the two fills meet. That spread is
      what breaks when the eye shuts: it spans y 33 to 35.8, all of it ABOVE the lid, so the
      lashes hung in the air over the U with a visible gap. The shut set is the same fan
      compressed to the one place a closed eye still has a rim — the outer corner of the U.

      Open and shut are two different shapes, swapped, rather than one shape squashed. An
      earlier version scaled a group about the eye line and two things went wrong at once:
      the nose had been swept into that group and got dragged nine units up the face, and the
      origin arithmetic was wrong besides, so the lid landed on the nose rather than the eyes.
      A swap has no transform, so nothing outside the shapes named here can move.

      The shut eye is a U on the eye's own footprint: outer edge is the eye ellipse's own
      3.3 x 3.7 rim taken through the bottom, inner edge a smaller arc back, leaving a band
      about 1.1 wide. Its right copy is the left path TRANSLATED by the 17 units between the
      centres, because translation keeps the arc sweeps valid where a mirror would need both
      flipped. The lash triangles have no handedness, so those are mirrored about x=32.
    -->
    <template v-if="blinking">
      <g v-if="detail >= 2" class="mascot-lashes">
        <path class="mascot-lash" d="M21.43 36.06 L20.12 33.30 L20.37 36.34 Z" />
        <path class="mascot-lash" d="M21.29 35.81 L18.78 34.08 L20.51 36.59 Z" />
        <path class="mascot-lash" d="M21.04 35.67 L18.00 35.42 L20.76 36.73 Z" />
        <path class="mascot-lash" d="M42.57 36.06 L43.88 33.30 L43.63 36.34 Z" />
        <path class="mascot-lash" d="M42.71 35.81 L45.22 34.08 L43.49 36.59 Z" />
        <path class="mascot-lash" d="M42.96 35.67 L46.00 35.42 L43.24 36.73 Z" />
      </g>
      <path class="mascot-eye-shut" d="M20.2 36 A3.3 3.7 0 0 0 26.8 36 L25.7 36 A2.2 2.55 0 0 1 21.3 36 Z" />
      <path class="mascot-eye-shut" d="M37.2 36 A3.3 3.7 0 0 0 43.8 36 L42.7 36 A2.2 2.55 0 0 1 38.3 36 Z" />
    </template>
    <template v-else>
      <g v-if="detail >= 2" class="mascot-lashes">
        <path class="mascot-lash" d="M23.22 33.06 L21.92 29.39 L22.43 33.30 Z" />
        <path class="mascot-lash" d="M21.88 33.67 L19.04 31.33 L21.31 34.34 Z" />
        <path class="mascot-lash" d="M21.05 34.89 L17.55 34.46 L20.87 35.79 Z" />
        <path class="mascot-lash" d="M40.78 33.06 L42.08 29.39 L41.57 33.30 Z" />
        <path class="mascot-lash" d="M42.12 33.67 L44.96 31.33 L42.69 34.34 Z" />
        <path class="mascot-lash" d="M42.95 34.89 L46.45 34.46 L43.13 35.79 Z" />
      </g>
      <ellipse class="mascot-eye" cx="23.5" cy="36" rx="3.3" ry="3.7" />
      <ellipse class="mascot-eye" cx="40.5" cy="36" rx="3.3" ry="3.7" />
      <!-- The glints are the whole reason it reads as alive rather than drawn: the dock
           translates them toward the pointer through --mascot-gaze-x/y. -->
      <circle class="mascot-glint" cx="24.6" cy="34.9" r="1.05" />
      <circle class="mascot-glint" cx="41.6" cy="34.9" r="1.05" />
    </template>

    <ellipse v-if="detail >= 2" class="mascot-nose" cx="32" cy="45.2" rx="3" ry="2.2" />
    <ellipse v-if="detail >= 3" class="mascot-mouth" cx="32" cy="49" rx="1.9" ry=".55" />

    <!--
      DAR-UI-178. The Santa hat, drawn LAST so the brim sits over the top of the head (the bow does
      the opposite and goes first). It lives inside this svg for the bow's reason: the warning hop
      and the listening tilt carry it. Shapes and placement are in lib/mascotSantaHat.ts.
    -->
    <g v-if="look === 'santa-hat'" class="mascot-hat" data-mascot-hat :transform="SANTA_HAT_TRANSFORM">
      <g :transform="SANTA_HAT_CONE_TRANSFORM">
        <path v-for="part in SANTA_HAT_CONE" :key="part.part" :class="`mascot-hat-${part.part}`" :d="part.d" />
        <path v-for="rib in SANTA_HAT_RIBS" :key="rib" class="mascot-hat-rib" :d="rib" />
      </g>
      <circle v-for="(puff, i) in SANTA_HAT_WOOL.edge" :key="`e${i}`" class="mascot-wool-edge" :cx="puff.cx" :cy="puff.cy" :r="puff.r" />
      <circle v-for="(puff, i) in SANTA_HAT_WOOL.under" :key="`u${i}`" class="mascot-wool-under" :cx="puff.cx" :cy="puff.cy" :r="puff.r" />
      <circle v-for="(puff, i) in SANTA_HAT_WOOL.top" :key="`t${i}`" class="mascot-wool-top" :cx="puff.cx" :cy="puff.cy" :r="puff.r" />
    </g>
    <!-- DAR-UI-182. New Year: the gold party hat, in the Santa hat's place and frame, and a gold blower. -->
    <g v-if="look === 'party-hat'" class="mascot-blower" data-mascot-blower>
      <path class="mascot-blower-body" :d="PARTY_BLOWER.body" />
      <path class="mascot-blower-shine" :d="PARTY_BLOWER.shine" />
      <path class="mascot-blower-curl" :d="PARTY_BLOWER.curl" />
    </g>
    <g v-if="look === 'party-hat'" class="mascot-hat mascot-hat--party" data-mascot-party-hat :transform="SANTA_HAT_TRANSFORM">
      <path v-for="part in PARTY_HAT_CONE" :key="part.part" :class="`mascot-hat-${part.part}`" :d="part.d" />
      <circle v-for="(puff, i) in PARTY_HAT_WOOL.edge" :key="`e${i}`" class="mascot-wool-edge" :cx="puff.cx" :cy="puff.cy" :r="puff.r" />
      <circle v-for="(puff, i) in PARTY_HAT_WOOL.under" :key="`u${i}`" class="mascot-wool-under" :cx="puff.cx" :cy="puff.cy" :r="puff.r" />
      <circle v-for="(puff, i) in PARTY_HAT_WOOL.top" :key="`t${i}`" class="mascot-wool-top" :cx="puff.cx" :cy="puff.cy" :r="puff.r" />
    </g>
  </svg>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { bowtieFor, BOW_FONT_SIZE, BOW_KNOT_RADIUS, BOW_WING_FOLDS, BOW_WING_LOBE } from '../../lib/mascotBowtie'
import { prefersReducedMotion } from '../../lib/reducedMotion'
import {
  SANTA_HAT_CONE,
  SANTA_HAT_CONE_TRANSFORM,
  SANTA_HAT_RIBS,
  SANTA_HAT_TRANSFORM,
  SANTA_HAT_WOOL,
} from '../../lib/mascotSantaHat'
import { PARTY_BLOWER, PARTY_HAT_CONE, PARTY_HAT_WOOL } from '../../lib/mascotPartyHat'
import { CHEEK_STRIPES } from '../../lib/mascotCheekStripes'
import type { TaraLook } from '../../lib/occasions'

/**
 * A blink lands somewhere in a 3-6s window rather than on a beat: a metronome reads as a
 * blinking cursor, which is a thing the eye tracks. Randomised, it reads as a live face
 * that happens to be still.
 */
const BLINK_GAP_MIN_MS = 3000
const BLINK_GAP_SPREAD_MS = 3000
/**
 * Long enough to see the lid land, short enough not to read as a wince. 120ms was the first
 * value and read as a glitch rather than a blink — the eye had barely registered as shut
 * before it was open again.
 */
const BLINK_HOLD_MS = 180

const props = withDefaults(
  defineProps<{
    /**
     * Detail drops on a schedule rather than by shrinking the full mark: 3 keeps
     * everything, 2 loses the mouth, 1 keeps only ears, head, eyes and stripes —
     * so 1 also drops the lashes, whose wedges go sub-pixel there.
     * Under 24px a smudge reads worse than a simpler shape.
     */
    detail?: 1 | 2 | 3
    listening?: boolean
    speaking?: boolean
    /** The bounded burst. Transient — the dock clears it once the hops are over. */
    alerting?: boolean
    /** The held posture. Persists until the warning is dismissed. */
    alerted?: boolean
    /** DAR-UI-119. The active tenant's name, worn as a bowtie. Blank or absent: no bow. */
    tenantLabel?: string | null
    /** DAR-UI-134. Being carried: every state change lands at once instead of tweening. */
    held?: boolean
    /** DAR-UI-178 / DAR-UI-182. What she wears for the day (occasions.ts); a hat takes the ears' place. The dock decides. */
    look?: TaraLook | null
  }>(),
  { detail: 3, listening: false, speaking: false, alerting: false, alerted: false, tenantLabel: null, held: false, look: null },
)

const bow = computed(() => bowtieFor(props.tenantLabel))
/** Either hat takes the ears' place and reaches past the frame; the bow matches it. */
const hat = computed(() => props.look === 'santa-hat' || props.look === 'party-hat')

const blinking = ref(false)
let timer: ReturnType<typeof setTimeout> | undefined

/**
 * Each blink schedules the next one. A single setInterval would keep firing while the tab
 * is backgrounded and then deliver its backlog in one burst of blinks on return.
 */
function scheduleBlink() {
  timer = setTimeout(
    () => {
      blinking.value = true
      timer = setTimeout(() => {
        blinking.value = false
        scheduleBlink()
      }, BLINK_HOLD_MS)
    },
    BLINK_GAP_MIN_MS + Math.random() * BLINK_GAP_SPREAD_MS,
  )
}

// Read once, at mount. Someone who changes the OS motion setting mid-session keeps blinking
// until the next reload; a live listener is a subscription to carry for a 120ms eyelid.
onMounted(() => {
  if (!prefersReducedMotion()) scheduleBlink()
})

onBeforeUnmount(() => {
  if (timer) clearTimeout(timer)
})
</script>

<style scoped>
/* --mascot-ink, not --text: on the light ground the character is drawn a step softer than
   the reading colour, or it lands as a solid dark mass and its own markings stop reading.
   Still a single colour taken through currentColor, so one copy of the mark works on every
   surface and in both themes — that property is what the fallback preserves. */
.mascot {
  display: block;
  width: 100%;
  height: 100%;
  color: var(--mascot-ink, var(--text));
  /* Pivot near the chin rather than the middle of the box, so listening reads as a head
     cocking on a neck instead of the whole drawing spinning. */
  transform-origin: 50% 84%;
  transition: transform 200ms ease;
}

/* Leaning in. The rotation is on the svg element, deliberately not on a group inside it:
   the artwork already runs to the edges of the viewBox — the ears span -4.8 to 68.8 of a
   -6..70 box — so rotating within it slices whichever ear swings outward. Rotating the
   element takes the viewport with the content and nothing clips.

   Counter-clockwise because the dock sits in the bottom-right corner: the page, and the term
   being explained, are up and to the left, so this tips the head toward what it is attending
   to. Tilting the other way reads as turning away from it.

   6deg, well under the 20 the motion sketch called for. At that size a small angle is the
   whole effect: it is enough to notice out of the corner of the eye, and it keeps the mark
   inside the fab, where the larger angles swung the raised ear out over the bubble. */
.mascot--listening {
  transform: rotate(-6deg);
}

.mascot-head,
.mascot-ear-out {
  fill: currentColor;
}

/* The bow hangs past the viewBox's bottom edge (y 67), and a two-line knot further still. The
   viewBox is not grown to hold it: that would shrink the face to make room for an accessory. */
.mascot--wearing-bow {
  overflow: visible;
}

/* DAR-UI-178. The hat rises past the viewBox top, the same way the bow hangs past its bottom. */
.mascot--wearing-hat {
  overflow: visible;
}

/* In season the bow matches the hat. Its wing and fold shades mix from --mascot-bow, so one
   override carries all three. */
.mascot--festive {
  --mascot-bow: var(--mascot-hat);
}

/* DAR-UI-182. The party hat is the Santa hat's construction in gold, so its shades mix from the same variable. */
.mascot--look-party-hat {
  --mascot-hat: var(--mascot-party-hat);
}

.mascot-blower-body {
  fill: var(--mascot-party-hat);
}

.mascot-blower-shine {
  fill: color-mix(in oklab, var(--mascot-party-hat) 30%, white);
}

.mascot-blower-curl {
  fill: none;
  stroke: var(--mascot-party-hat);
  stroke-width: 2.4;
  stroke-linecap: round;
}

.mascot-cheek-saffron {
  /* stylelint-disable-next-line scale-unlimited/declaration-strict-value -- the flag's own colour (Republic Day tricolour), not a theme role */
  fill: #ff9933;
}

/* The white stripe keeps a hairline edge so it still shows on the light theme's pale fur. */
.mascot-cheek-white {
  /* stylelint-disable-next-line scale-unlimited/declaration-strict-value -- the flag's own colour (Republic Day tricolour), not a theme role */
  fill: #ffffff;
  /* stylelint-disable-next-line scale-unlimited/declaration-strict-value -- a fixed hairline so the white stripe shows on pale fur in both themes */
  stroke: #c9c9c9;
  stroke-width: 0.25;
}

.mascot-cheek-green {
  /* stylelint-disable-next-line scale-unlimited/declaration-strict-value -- the flag's own colour (Republic Day tricolour), not a theme role */
  fill: #138808;
}

.mascot-hat-base {
  fill: var(--mascot-hat);
}

.mascot-hat-light {
  fill: color-mix(in oklab, var(--mascot-hat) 86%, white);
}

.mascot-hat-fold {
  fill: color-mix(in oklab, var(--mascot-hat) 66%, black);
}

.mascot-hat-rib {
  fill: color-mix(in oklab, var(--mascot-hat) 82%, black);
  opacity: 0.8;
}

.mascot-wool-edge {
  fill: var(--mascot-wool-edge);
}

.mascot-wool-under {
  fill: var(--mascot-wool-shade);
}

.mascot-wool-top {
  fill: var(--mascot-wool);
}

/* --mascot-bow is the rust in the dark theme and charcoal in the light one, where the fur itself is
   rust. The knot takes it, the wings a step darker so the knot reads in front, the folds darker
   again. Flat fills only. */
.mascot-bow-knot {
  fill: var(--mascot-bow);
}

.mascot-bow-lobe {
  fill: color-mix(in oklab, var(--mascot-bow) 86%, black);
}

.mascot-bow-fold {
  fill: color-mix(in oklab, var(--mascot-bow) 62%, black);
}

/* Near-white in both themes, which suits the rust knot and the charcoal one alike. */
.mascot-bow-text {
  fill: color-mix(in oklab, var(--mascot-bow) 6%, white);
  font-family: inherit;
}

/* Rust in the dark theme; white in the light one, where the fur takes the rust (DAR-UI-131). */
.mascot-ear-in,
.mascot-stripe {
  fill: var(--mascot-rust);
}

/* The features. In the dark theme they are knocked out in the page ground; in the light theme
   they are drawn black on rust fur, because knocking them out in white gave her white eyes with
   a dot for a pupil. */
.mascot-eye,
.mascot-eye-shut,
.mascot-lash,
.mascot-nose,
.mascot-mouth,
.mascot-brow {
  fill: var(--mascot-feature, var(--bg));
}

.mascot-glint {
  fill: var(--mascot-glint, currentColor);
  transform: translate(
    calc(var(--mascot-gaze-x, 0) * 1.5px),
    calc(var(--mascot-gaze-y, 0) * 1.3px)
  );
  transition: transform 90ms linear;
}

/* It moves when you move, and while it is listening. The one thing it does on its own is
   blink, which is a deliberate exception to the rule that used to sit here: a face that
   animates at rest pulls the eye off the data permanently. A blink survives that rule
   because it is punctuation rather than motion — 120ms, then nothing for seconds, with no
   travel across the page for peripheral vision to lock onto. Anything continuous still
   does not belong here. */
.mascot-ear {
  transform-box: fill-box;
  transform-origin: center bottom;
  transition: transform 200ms ease;
}

.mascot--listening .mascot-ear--l {
  transform: rotate(-9deg) translateY(-1.5%);
}

.mascot--listening .mascot-ear--r {
  transform: rotate(9deg) translateY(-1.5%);
}

.mascot-mouth {
  transform-box: fill-box;
  transform-origin: center;
  transition: transform 160ms ease;
}

/* Rotates about its own middle, so an angled brow pivots where a real one hinges rather than
   swinging from the face's centre line. */
.mascot-brow {
  transform-box: fill-box;
  transform-origin: center;
  transition: transform 200ms ease;
}

.mascot--speaking .mascot-mouth {
  transform: scaleY(2.1);
}

/* The states still land, they just stop being animated into — same treatment the ears and
   mouth already had. A tilt that snaps is still a tilt; one that sweeps is motion someone
   has explicitly asked not to see. */
/* The burst. Same bargain the blink strikes with the at-rest rule above: punctuation, not
   motion. Three hops and it is over for good — nothing re-triggers it while the warning
   stands, because what persists afterwards is .mascot--alerted, which does not move. */
@keyframes mascot-alert-hop {
  0%,
  100% {
    transform: translateY(0);
  }

  40% {
    transform: translateY(-14%);
  }

  70% {
    transform: translateY(-4%);
  }
}

.mascot--alerting {
  animation-name: mascot-alert-hop;
  animation-duration: 500ms;
  animation-timing-function: ease;
  animation-iteration-count: 3;
}

/* Built only from transforms on shapes the face already has, so the posture cannot drift away from
   the drawing. Deliberately unlike .mascot--listening's -6deg head tilt: listening means "I am
   about to answer you", this means "I need you", and the two must not read alike.

   The ears now go DOWN and back rather than up and out. Up-and-out ears are alert, interested,
   even pleased — the previous posture pointed the wrong way, and no amount of it would have read
   as distress. Down is the one animal posture nobody has to learn, and it changes the SILHOUETTE,
   which is what survives at 58px where an interior change of one unit does not. */
.mascot--alerted .mascot-ear--l {
  transform: rotate(14deg) translateY(6%);
}

.mascot--alerted .mascot-ear--r {
  transform: rotate(-14deg) translateY(6%);
}

/* Inner ends UP. Handed: negative on the left, positive on the right — see the mirror note on the
   shapes. */
.mascot--alerted .mascot-brow--l {
  transform: rotate(-15deg);
}

.mascot--alerted .mascot-brow--r {
  transform: rotate(15deg);
}

/* Pinched narrow rather than opened. An open mouth reads as surprise; this is closer to a face
   holding something in. */
.mascot--alerted .mascot-mouth {
  transform: scaleX(0.6);
}

/* DAR-UI-134. Held means no tween. Picking her up clears the store, so the head tilt, the ears and
   the mouth would otherwise ease back to rest while she is in the hand, and the glints would lag
   the pointer carrying her. The hop is an animation, not a transition, and is left alone. */
.mascot--held,
.mascot--held .mascot-glint,
.mascot--held .mascot-ear,
.mascot--held .mascot-mouth,
.mascot--held .mascot-brow {
  transition: none;
}

@media (prefers-reduced-motion: reduce) {
  .mascot,
  .mascot-glint,
  .mascot-ear,
  .mascot-mouth,
  .mascot-brow {
    transition: none;
  }

  /* Only the hops go. The posture is static, so it costs a reduced-motion reader nothing
     and carries the whole signal for them. */
  .mascot--alerting {
    animation: none;
  }
}
</style>
