<script setup lang="ts">
import MockField from "./MockField.vue";
import SectionHead from "./SectionHead.vue";
</script>

<template>
  <section>
    <div class="inner split">
      <SectionHead
        title="No lost edits."
        line="With change tracking, two people can edit one order: the form saves only the fields you changed, and names those you both edited."
        more="/forms/change-tracking"
        about="change tracking"
      />
      <div class="merge">
        <div class="person you">
          <b>You</b>
          <dl>
            <dt>Status</dt>
            <dd><s>open</s> paid</dd>
            <dt>Note</dt>
            <dd>Call before delivery</dd>
          </dl>
        </div>
        <div class="person other">
          <b>Your colleague</b>
          <dl>
            <dt>Due</dt>
            <dd><s>14 March</s> 21 March</dd>
            <dt>Note</dt>
            <dd>Leave at the desk</dd>
          </dl>
        </div>
        <div class="ui ui-frame" aria-hidden="true">
          <b class="ui-title">Order 1042</b>
          <MockField class="you" label="Status" required value="paid" icon="down" />
          <MockField class="other" label="Due" required value="21/03/2026" icon="date" />
          <MockField class="you both" label="Note" value="Call before delivery" />
        </div>
        <code class="conflicts">conflicts: ["note"]</code>
      </div>
    </div>
  </section>
</template>

<style scoped>
.merge {
  --you: #6240dd;
  --other: #ffb224;

  display: grid;
  gap: 16px;
}
.person {
  position: relative;
  padding: 16px 20px 18px;
  border-radius: 12px;
  background: var(--you);
  color: #fff;
}
.person.other {
  background: var(--other);
  color: #261a00;
}
.person > b {
  font-family: var(--font-display);
  font-stretch: 110%;
  font-size: 18px;
  font-weight: 760;
}
dl {
  display: grid;
  grid-template-columns: max-content minmax(0, 1fr);
  gap: 4px 16px;
  margin: 8px 0 0;
  font-size: 14.5px;
  line-height: 1.5;
}
dt,
dd {
  margin: 0;
}
dd {
  font-weight: 650;
}
s {
  margin-right: 4px;
  font-weight: 400;
}
.ui {
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 20px 24px 24px;
}
/* Whose value it is. */
.ui-field {
  position: relative;
}
.ui-field::before {
  content: "";
  position: absolute;
  inset: 0 auto 0 -12px;
  width: 5px;
  border-radius: 3px;
  background: var(--you);
}
.ui-field.other::before {
  background: var(--other);
}
.ui-field.both::before {
  background: linear-gradient(var(--you) 50%, var(--other) 50%);
}
.landing .conflicts {
  justify-self: end;
  padding: 5px 14px;
  border-radius: 999px;
  background: var(--other);
  color: #261a00;
  font-family: var(--vp-font-family-mono);
  font-size: 13.5px;
  font-weight: 600;
}
@media (min-width: 640px) {
  .merge {
    grid-template-columns: minmax(0, 5fr) minmax(0, 6fr);
    gap: 16px 56px;
  }
  .person {
    align-self: center;
  }
  /* Into the form. */
  .person::after {
    content: "";
    position: absolute;
    top: 50%;
    left: 100%;
    width: 56px;
    border-top: 3px solid var(--you);
  }
  .person.other::after {
    border-color: var(--other);
  }
  .ui {
    grid-area: 1 / 2 / 3;
  }
  .conflicts {
    grid-column: 2;
  }
}
</style>
