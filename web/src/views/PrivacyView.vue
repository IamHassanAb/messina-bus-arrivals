<script setup>
// Every statement here is about what the built site does; a browser test checks the main ones.
import MotionButton from '../components/MotionButton.vue';
import SceneDrawing from '../components/SceneDrawing.vue';
import SiteFooter from '../components/SiteFooter.vue';
import SiteHeader from '../components/SiteHeader.vue';
import { useDrawing } from '../composables/useDrawing.js';

const { drawn, moving } = useDrawing();
</script>

<template>
  <SiteHeader current="privacy" />
  <main :class="['page', { drawn }]">
    <div v-if="drawn" class="art">
      <div class="picture" role="img" aria-label="Drawing: a phone and a laptop exchange data with BusOne, OpenFreeMap and the site host. A second line to BusOne stays open. The location pin stays under a dome above the phone.">
        <SceneDrawing view="privacy" :moving="moving" @failed="drawn = false" />
      </div>
      <MotionButton v-model="moving" />
    </div>
    <div class="intro">
      <p class="prompt" aria-hidden="true">$ privacy</p>
      <h1>What leaves your phone or laptop</h1>
      <p class="muted">No accounts, no cookies, no analytics.</p>
    </div>
    <div class="tiles">
      <section class="tile">
        <h2>Your location</h2>
        <p>Used in your browser to find the stops near you and to work out directions, along with any start and destination you pick. The app does not send them. The map then moves to show you, or the start, the destination and the way between, so the map images it loads show roughly where those are. If you switch on live position, it is followed only while the page is in sight and is not stored (the last one is held for directions until you leave the page); the map images loaded on the way show roughly your path.</p>
      </section>
      <section class="tile">
        <h2>Live times</h2>
        <p>The app asks BusOne for the whole city's live data every 30 seconds while a stop or directions are on screen, naming this project and the page's address. While the map shows, it also keeps a connection to BusOne open, to hear when there are new bus positions, and fetches them then. BusOne is not told which stop or destination you picked.</p>
      </section>
      <section class="tile">
        <h2>The map</h2>
        <p>OpenFreeMap serves the map images around the area you look at, so it can tell roughly where that is.</p>
      </section>
      <section class="tile">
        <h2>The site itself</h2>
        <p>Cloudflare hosts it and sees the address you open, which can include a stop number. Fonts and code are served from here too.</p>
      </section>
      <section class="tile">
        <h2>Kept on your device</h2>
        <p>Only your light or dark choice, if you use the switch.</p>
      </section>
      <section class="tile">
        <h2>Questions</h2>
        <p>BusOne, OpenFreeMap and Cloudflare each see your IP address, as any website does. Write to <a href="mailto:hello@hassanab.com">hello@hassanab.com</a>.</p>
      </section>
    </div>
  </main>
  <SiteFooter />
</template>
