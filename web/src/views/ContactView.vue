<script setup>
import SiteFooter from '../components/SiteFooter.vue';
import SiteHeader from '../components/SiteHeader.vue';
</script>

<template>
  <SiteHeader current="contact" />
  <main class="page">
    <div class="intro">
      <p class="prompt" aria-hidden="true">$ contact</p>
      <h1>Say hello</h1>
      <p class="muted">A wrong time, a missing stop or an idea: write to me.</p>
      <a class="button" href="mailto:hello@hassanab.com?subject=Messina%20bus%20arrivals%3A%20problem">Report a problem</a>
      <p class="muted">Made by Hassan Abbas. This is not an ATM service: for tickets and complaints, contact ATM Messina.</p>
    </div>
    <dl class="tiles">
      <div class="tile wide"><dt>Email</dt><dd><a href="mailto:hello@hassanab.com">hello@hassanab.com</a></dd></div>
      <div class="tile"><dt>Based in</dt><dd>Messina, Italy</dd></div>
      <div class="tile"><dt>Code</dt><dd><a href="https://github.com/IamHassanAb">github.com/IamHassanAb</a></dd></div>
      <div class="tile"><dt>Work</dt><dd><a href="https://linkedin.com/in/iamhassanab">linkedin.com/in/iamhassanab</a></dd></div>
      <div class="tile"><dt>Portfolio</dt><dd><a href="https://portfolio.hassanab.com">portfolio.hassanab.com</a></dd></div>
    </dl>
  </main>
  <SiteFooter />
</template>
