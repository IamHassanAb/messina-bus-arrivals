<script setup>
import SiteFooter from '../components/SiteFooter.vue';
import SiteHeader from '../components/SiteHeader.vue';

const app = `${import.meta.env.BASE_URL}app/`;
</script>

<template>
  <SiteHeader current="home" />
  <main class="home">
    <section class="hero" aria-label="Start">
      <p class="prompt" aria-hidden="true">$ next-bus --city messina</p>
      <h1>When is the next bus?</h1>
      <p class="muted">Live times and buses on the map for ATM Messina stops. Free, and no account.</p>
      <p><a class="button primary" :href="app">Open live map</a></p>
    </section>

    <section class="card">
      <h2>Live times at your stop</h2>
      <ol class="board" aria-label="Example">
        <li><span class="route">1</span><span class="headsign">Torre Faro</span><span class="time">14:05<small class="live">live · on time</small></span></li>
        <li><span class="route violet">24</span><span class="headsign">C.da Badessa</span><span class="time">14:12<small>scheduled</small></span></li>
        <li><span class="route">1</span><span class="headsign">Torre Faro</span><span class="time">14:23<small class="live">live · 2 min late</small></span></li>
      </ol>
      <p>Where a bus is being tracked you see its live time, otherwise the timetable. Always labelled. These are example times.</p>
    </section>

    <section class="card">
      <h2>Watch your bus come</h2>
      <p>Pick a stop and see the buses that have yet to reach it, on the map.</p>
    </section>

    <section class="card">
      <h2>Noon at the Duomo</h2>
      <p>At midday the lion on the bell tower waves the city's flag and roars, and the rooster crows. Dina and Clarenza strike the quarter hours.</p>
      <p>Check your bus home before the show ends.</p>
    </section>

    <section class="card">
      <h2>Between lectures</h2>
      <p>Via Cesare Battisti · Università, stop 103, by the university's central campus.</p>
      <p><a class="button primary" :href="`${app}?stop=103`">Open this stop</a></p>
    </section>

    <section class="card">
      <h2>Up to Torre Faro</h2>
      <p>Every ATM bus stop in the city, on your phone or your laptop. Trams are not shown.</p>
      <p><a class="button" :href="app">Find your stop</a></p>
    </section>

    <section class="card">
      <h2>Made by a student</h2>
      <p>Free, open source and not an ATM service. Tell me when a time is wrong.</p>
      <p><a class="button" :href="`${app.replace('app/', 'contact/')}`">Contact</a></p>
    </section>
  </main>
  <SiteFooter />
</template>
