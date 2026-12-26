<script setup lang="ts">
/** The screens of "Your Design, Our Logic", drawn: the list, wide and on a phone, and one question. */
const ROWS = [
  ["A flat tire", "Jan 10, 2026", "Ada"],
  ["The brakes", "Feb 11, 2026", "Ben"],
  ["Something else", "Mar 12, 2026", "Cleo"],
];
</script>

<template>
  <div class="your-design" aria-hidden="true">
    <div class="screen">
      <div class="row head"><span>Problem ↕</span><span>Day ↕</span><span>Name ↕</span></div>
      <div v-for="row in ROWS" :key="row[0]" class="row">
        <span v-for="text in row" :key="text">{{ text }}</span>
      </div>
    </div>
    <div class="screen phone">
      <div v-for="row in ROWS.slice(0, 2)" :key="row[0]" class="card">
        <b>{{ row[0] }}</b>
        <span>{{ row[1] }}</span>
        <span>{{ row[2] }}</span>
      </div>
    </div>
    <div class="screen phone">
      <b>What is broken?</b>
      <div v-for="row in ROWS" :key="row[0]" class="choice">{{ row[0] }}</div>
    </div>
  </div>
</template>

<style scoped>
.your-design {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
  margin: 24px 0;
  font-size: 13px;
  line-height: 1.5;
}
.screen {
  flex: 1 1 260px;
  padding: 16px;
  border: 1px solid var(--vp-c-divider);
  border-radius: 12px;
}
.phone {
  display: grid;
  flex: 1 1 130px;
  align-content: start;
  gap: 10px;
}
.row {
  display: grid;
  gap: 8px;
  grid-template-columns: 1.3fr 1.1fr 0.6fr;
  padding: 9px 0;
  border-bottom: 2px solid;
}
.head {
  font-weight: 600;
}
.card,
.choice {
  background: #ffe45c;
  color: #1a1a1a;
}
.card {
  display: grid;
  padding: 10px 14px;
  border-radius: 14px;
}
.choice {
  padding: 7px;
  border-radius: 99px;
  text-align: center;
}
</style>
