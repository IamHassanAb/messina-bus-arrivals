<script setup>
// One way there: when to leave, what to walk, which buses, where to change.
import { computed } from 'vue';
import RouteBadge from './RouteBadge.vue';
import { clock, duration, isEstimate, lateness } from '../lib/format.js';

const props = defineProps({
  journey: { type: Object, required: true }, // as lib/journey.js returns it
  stops: { type: Object, required: true },
  routes: { type: Object, required: true },
  now: { type: Number, required: true }, // seconds, counted like the journey's times
  mappable: Boolean, // there is a map, and more than one way to choose between
  shown: Boolean, // this is the way drawn on it
});
defineEmits(['choose', 'map']);

const at = (secs) => clock(secs) + (secs >= 86400 ? ' tomorrow' : '');
const stopTime = (time) => (isEstimate(time) ? '≈ ' : '') + at(time.secs);
const state = (time) => (time.live ? `live · ${lateness({ expected: time.secs, secs: time.scheduled })}` : 'scheduled');
const summary = computed(() => {
  const { leave, arrive, changes } = props.journey;
  const wait = Math.round((leave - props.now) / 60);
  let when = '';
  if (wait <= 0) when = 'Leave now';
  else if (wait <= 90) when = `Leave in ${wait} min`;
  const buses = changes ? `${changes} ${changes > 1 ? 'changes' : 'change'}` : 'no changes';
  return [when, duration(arrive - leave), buses].filter(Boolean).join(' · ');
});
</script>

<template>
  <article class="journey">
    <h2>{{ at(journey.leave) }} → {{ at(journey.arrive) }}</h2>
    <p class="details">{{ summary }}</p>
    <button v-if="mappable" type="button" class="on-card-map" :aria-pressed="shown" @click="$emit('map')">
      {{ shown ? 'Shown on the map' : 'Show on the map' }}
    </button>
    <p v-for="problem in journey.trouble" :key="problem" class="warning">{{ problem }}</p>
    <ol class="legs">
      <li v-for="(leg, i) in journey.legs" :key="i" :class="leg.type">
        <p v-if="leg.type === 'walk'">
          Walk {{ duration(leg.secs) }} to
          <button v-if="leg.to" type="button" class="to-stop" @click="$emit('choose', leg.to)">{{ stops[leg.to][0] }}</button>
          <template v-else>your destination</template>
        </p>
        <template v-else>
          <p>
            <RouteBadge :line="leg.route" :colour="routes[leg.routeId][2]" :text-colour="routes[leg.routeId][3]" />
            towards {{ leg.headsign }}
          </p>
          <p class="call">
            <span class="when">{{ stopTime(leg.on) }}</span>
            <button type="button" class="to-stop" @click="$emit('choose', leg.from)">{{ stops[leg.from][0] }}</button>
          </p>
          <p class="details" :class="{ live: leg.on.live }">{{ state(leg.on) }}</p>
          <p class="call">
            <span class="when">{{ stopTime(leg.off) }}</span>
            <button type="button" class="to-stop" @click="$emit('choose', leg.to)">{{ stops[leg.to][0] }}</button>
          </p>
          <p class="details" :class="{ live: leg.off.live }">{{ state(leg.off) }}</p>
        </template>
      </li>
    </ol>
  </article>
</template>

<style>
.journey { margin: .9rem 0; padding: .75rem; border: 1px solid var(--line); border-radius: 6px; background: var(--card); }
.journey h2 { margin: 0; font: 600 16px var(--mono); font-variant-numeric: tabular-nums; }
.journey .warning { margin: .5rem 0 0; }
.journey .on-card-map { margin-top: .5rem; font-size: 12px; }
.journey .on-card-map[aria-pressed='true'] { border-color: var(--sage); color: var(--sage); }
.journey .legs { margin: .5rem 0 0; }
.journey .legs li { display: block; padding: .45rem 0 .45rem .75rem; border: 0; border-left: 3px solid var(--sage); }
.journey .legs li + li { margin-top: .35rem; }
.journey .legs li.walk { border-left-style: dotted; border-left-color: var(--soft); color: var(--muted); font-size: 13px; }
.journey .legs p { margin: .1rem 0; }
.journey .call { display: flex; gap: .5rem; align-items: baseline; }
.journey .when { flex: none; font-weight: 600; font-variant-numeric: tabular-nums; }
.journey .details.live { color: var(--sage); font-weight: 600; }
.journey button.to-stop { min-height: 0; padding: .2rem 0; border: 0; border-radius: 0; background: none; color: inherit; font: inherit; text-align: left; text-decoration: underline; text-decoration-color: var(--soft); text-underline-offset: 3px; }
@media (pointer: coarse) {
  .journey button.to-stop { min-height: 32px; }
}
</style>
