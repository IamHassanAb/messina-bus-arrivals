<script setup>
import { ref } from 'vue';
import HomeScene from '../components/HomeScene.vue';
import SiteFooter from '../components/SiteFooter.vue';
import SiteHeader from '../components/SiteHeader.vue';

const app = `${import.meta.env.BASE_URL}app/`;

// Decided before the first paint, so the page doesn't move when the drawing arrives.
const drawn = ref(Boolean(document.createElement('canvas').getContext('webgl2')));
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const moving = ref(!calm.matches);
calm.addEventListener('change', (event) => { moving.value = !event.matches; });
</script>

<template>
  <HomeScene v-if="drawn" :moving="moving" @failed="drawn = false" />
  <SiteHeader current="home">
    <button v-if="drawn" id="motion" type="button" @click="moving = !moving">{{ moving ? 'Pause motion' : 'Play motion' }}</button>
  </SiteHeader>
  <main :class="['home', { drawn }]">
    <section class="stage hero" aria-label="Start">
      <div class="copy">
        <p class="prompt" aria-hidden="true">$ next-bus --city messina</p>
        <h1>When is the next bus?</h1>
        <p class="muted">Live times and buses on the map for ATM Messina stops. Free, and no account.</p>
        <p><a class="button primary" :href="app">Open live map</a></p>
      </div>
    </section>

    <section class="stage">
      <div class="card">
        <h2>Live times at your stop</h2>
        <ol class="board" aria-label="Example">
          <li><span class="route">1</span><span class="headsign">Torre Faro</span><span class="time">14:05<small class="live">live · on time</small></span></li>
          <li><span class="route violet">24</span><span class="headsign">C.da Badessa</span><span class="time">14:12<small>scheduled</small></span></li>
          <li><span class="route">1</span><span class="headsign">Torre Faro</span><span class="time">14:23<small class="live">live · 2 min late</small></span></li>
        </ol>
        <p>Where a bus is being tracked you see its live time, otherwise the timetable. Always labelled. These are example times.</p>
      </div>
    </section>

    <section class="stage">
      <div class="card">
        <h2>Watch your bus come</h2>
        <p>Pick a stop and see the buses that have yet to reach it, on the map.</p>
      </div>
    </section>

    <section class="stage">
      <div class="card">
        <h2>Noon at the Duomo</h2>
        <p>At midday the lion on the bell tower waves the city's flag and roars, and the rooster crows. Dina and Clarenza strike the quarter hours.</p>
        <p>Check your bus home before the show ends.</p>
      </div>
    </section>

    <section class="stage">
      <div class="card">
        <h2>Between lectures</h2>
        <p>Via Cesare Battisti · Università, stop 103, by the university's central campus.</p>
        <p><a class="button primary" :href="`${app}?stop=103`">Open this stop</a></p>
      </div>
    </section>

    <section class="stage">
      <div class="card">
        <h2>Up to Torre Faro</h2>
        <p>Every ATM bus stop in the city, on your phone or your laptop. Trams are not shown.</p>
        <p><a class="button" :href="app">Find your stop</a></p>
      </div>
    </section>

    <section class="stage">
      <div class="card">
        <h2>Made by a student</h2>
        <p>Free, open source and not an ATM service. Tell me when a time is wrong.</p>
        <p><a class="button" :href="`${app.replace('app/', 'contact/')}`">Contact</a></p>
      </div>
    </section>
  </main>
  <SiteFooter />
</template>
