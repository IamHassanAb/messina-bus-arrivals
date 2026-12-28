<script setup>
// The warning, the credits and the ways to reach us. The map screen gets a short one:
// its map shows the map credits itself.
defineProps({ compact: Boolean });

const version = __APP_VERSION__;
const base = import.meta.env.BASE_URL;
const code = 'https://github.com/IamHassanAb/messina-bus-arrivals';
const report = 'mailto:hello@hassanab.com?subject=Messina%20bus%20arrivals%3A%20problem';
const licences = `${base}third-party-licences.txt`;
</script>

<template>
  <footer :class="['site-footer', { compact }]">
    <div class="inner">
      <p>Not an official ATM app, and times can be wrong. Buses only: trams are not shown.</p>
      <ul v-if="!compact" class="links">
        <li><a :href="report">Report a problem</a></li>
        <li><a :href="`${base}contact/`">Contact</a></li>
        <li><a :href="`${base}privacy/`">Privacy</a></li>
        <li><a :href="code">Source code</a></li>
      </ul>
      <div class="credits">
        <!-- BusOne asks for these words, address included. -->
        <p>
          Data: <a href="https://busone.app">BusOne (https://busone.app)</a> e fonte originale,
          Azienda Trasporti Messina S.p.A.
        </p>
        <p v-if="!compact">
          Map: <a href="https://openfreemap.org">OpenFreeMap</a>,
          © <a href="https://openmaptiles.org">OpenMapTiles</a>,
          data © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>
        </p>
      </div>
      <p v-if="compact" class="meta">
        <a :href="report">Report a problem</a> · <a :href="licences">Licences</a> · Version {{ version }}.
      </p>
      <p v-else class="meta">
        Version {{ version }}. Made by <a href="https://github.com/IamHassanAb">IamHassanAb</a> ·
        <a :href="`${code}/blob/main/LICENSE`">MIT licence</a> · <a :href="licences">Third-party licences</a>
      </p>
    </div>
  </footer>
</template>
