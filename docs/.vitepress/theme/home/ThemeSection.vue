<script setup lang="ts">
import MockField from "./MockField.vue";
import SectionHead from "./SectionHead.vue";
import { CHOICES, theme } from "./theme";

const KNOBS = [
  ["primary", "Colour", ["Blue", "Teal", "Red", "Black"]],
  ["radius", "Corners", ["Soft", "Square", "Round"]],
  ["height", "Height of inputs and buttons", ["Normal", "Compact", "Tall"]],
] as const;
</script>

<template>
  <section class="slant">
    <div class="inner split">
      <div>
        <SectionHead title="Your brand in one config." more="/styling/theme" about="themes">
          <template #line
            >Set the colour, corners and sizes once, and every form and table follows.<span
              class="needs-script"
            >
              Try it here.</span
            ></template
          >
        </SectionHead>
        <div class="knobs needs-script">
          <fieldset v-for="[knob, title, names] in KNOBS" :key="knob">
            <legend>{{ title }}</legend>
            <label v-for="(value, i) in CHOICES[knob]" :key="value">
              <input
                v-model="theme[knob]"
                type="radio"
                class="visually-hidden"
                :name="`theme-${knob}`"
                :value="value"
              />
              <i v-if="knob === 'primary'" :style="{ background: value }"></i>{{ names[i] }}
            </label>
          </fieldset>
        </div>
      </div>

      <div class="result">
        <figure>
          <figcaption>uno.config.ts</figcaption>
          <pre><code>presets: asPresetVunor({
  palette: { colors: { primary: <b>"{{ theme.primary }}"</b> } },
  baseRadius: <b>"{{ theme.radius }}"</b>,
  fingertip: { m: <b>"{{ theme.height }}"</b> },
}),</code></pre>
        </figure>
        <div class="stage" aria-hidden="true">
          <div class="ui ui-frame">
            <div class="ui-section">Refund order 1042</div>
            <div class="pair">
              <MockField label="Amount" required number prefix="€" value="240.00" focus />
              <MockField label="Reason" required value="late" icon="down" />
            </div>
            <span class="ui-row"
              ><i class="ui-box on"><i class="ui-icon check"></i></i>Tell the customer</span
            >
            <div class="ui-row buttons">
              <span class="ui-btn quiet">Cancel</span><span class="ui-btn">Refund</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
/* Without JavaScript the drawings stay in the default theme. */
html:not([data-framework]) .needs-script {
  display: none;
}
.knobs {
  display: grid;
  gap: 14px;
  margin-top: 26px;
}
fieldset {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin: 0;
  padding: 0;
  border: 0;
}
legend {
  margin-bottom: 6px;
  padding: 0;
  font-size: 14px;
  font-weight: 650;
}
label {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 5px 14px;
  border: 1px solid var(--vp-c-divider);
  border-radius: 8px;
  background: var(--vp-c-bg);
  font-size: 14px;
  cursor: pointer;
}
label i {
  width: 14px;
  height: 14px;
  border: 1px solid rgba(255, 255, 255, 0.35);
  border-radius: 50%;
}
label:has(:checked) {
  border-color: var(--vp-c-brand-1);
  box-shadow: inset 0 0 0 1px var(--vp-c-brand-1);
}
label:has(:focus-visible) {
  outline: 2px solid var(--vp-c-brand-1);
  outline-offset: 2px;
}
/* The colour that is chosen, all around the form. */
.stage {
  margin-top: 20px;
  padding: 30px 24px;
  border-radius: 10px;
  background: var(--ui-primary);
  transition: background-color 0.25s;
}
.stage .ui-frame {
  border-color: transparent;
}
figure {
  margin: 0;
  border: 1px solid var(--vp-c-divider);
  border-radius: 10px;
  background: var(--vp-c-bg);
}
figcaption {
  padding: 0 16px;
  border-bottom: 1px solid var(--vp-c-divider);
  font-family: var(--vp-font-family-mono);
  font-size: 13px;
  line-height: 42px;
}
pre b {
  color: var(--vp-c-brand-1);
  font-weight: 600;
}
.result .ui {
  display: flex;
  flex-direction: column;
  gap: 16px;
  width: min(420px, 100%);
  margin: 0 auto;
  padding: 22px;
}
.pair {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 14px;
}
.buttons {
  justify-content: flex-end;
}
</style>
