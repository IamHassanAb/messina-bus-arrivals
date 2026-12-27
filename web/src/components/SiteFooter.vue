<script setup>
const version = __APP_VERSION__;
</script>

<template>
  <footer>
    <p>Not an official ATM app, and times can be wrong. Buses only: trams are not shown. ≈ marks an estimated time.</p>
    <p>
      <a href="mailto:hello@hassanab.com?subject=Messina%20bus%20arrivals%3A%20problem">Report a problem</a>
      by email: hello@hassanab.com
    </p>
    <p>
      Data: <a href="https://busone.app">BusOne (https://busone.app)</a> e fonte originale,
      Azienda Trasporti Messina S.p.A.
    </p>
    <p>
      Map: <a href="https://openfreemap.org">OpenFreeMap</a>,
      © <a href="https://openmaptiles.org">OpenMapTiles</a>,
      data © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>,
      drawn with <a href="https://maplibre.org">MapLibre</a>.
    </p>
    <p>
      Version {{ version }}. Made by <a href="https://github.com/IamHassanAb">IamHassanAb</a> ·
      <a href="https://github.com/IamHassanAb/messina-bus-arrivals">source code</a>, MIT licence.
    </p>
  </footer>
</template>
