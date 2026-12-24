<script setup lang="ts">
import CodePane from "./CodePane.vue";
import MockField from "./MockField.vue";
import SectionHead from "./SectionHead.vue";
import SignInServer from "./snippets/sign-in.server.md";
</script>

<template>
  <section class="slant night">
    <div class="inner">
      <div class="split">
        <SectionHead
          title="Multi-step forms, led by your server."
          line="For sign-in, invitations or checkout, your server decides which step comes next. One component shows the form for each step."
          more="/workflows/"
          about="workflows"
        />
        <CodePane file="sign-in.flow.ts"><SignInServer /></CodePane>
      </div>

      <p class="component" aria-hidden="true">
        &lt;AsWfForm&gt; <span>shows each step in turn</span>
      </p>
      <div class="steps" aria-hidden="true">
        <div class="step">
          <p>password</p>
          <div class="ui ui-frame">
            <b class="ui-title">Sign in</b>
            <MockField label="Email" required value="mira@okapi.example" />
            <MockField label="Password" required value="••••••••••" />
            <span class="ui-btn">Continue</span>
          </div>
        </div>
        <div class="step maybe">
          <p>code <span>only if ctx.usesCodes</span></p>
          <div class="ui ui-frame">
            <b class="ui-title">Enter your code</b>
            <MockField label="6-digit code" required value="482913" error="This code has expired" />
            <span class="ui-link">Send a new code</span>
            <span class="ui-btn">Verify</span>
          </div>
        </div>
        <div class="step">
          <p>welcome</p>
          <div class="ui ui-frame">
            <span class="message">Welcome back, Mira.</span>
            <span class="ui-btn go">Open the orders</span>
            <span class="ui-muted go">Continuing in 3…</span>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.landing .night {
  padding-block: 92px 88px;
}
.landing .night::before {
  background: #23184d;
}
.component {
  margin: 36px 0 0;
  color: var(--vp-c-brand-1);
  font-family: var(--vp-font-family-mono);
  font-size: 18px;
  font-weight: 600;
}
.component span {
  margin-left: 8px;
  color: var(--vp-c-text-2);
  font-family: var(--vp-font-family-base);
  font-size: 15px;
  font-weight: 500;
}
.steps {
  display: grid;
  gap: 32px;
  margin-top: 20px;
}
.step > p {
  position: relative;
  margin: 0 0 14px;
  color: var(--vp-c-text-1);
  font-family: var(--vp-font-family-mono);
  font-size: 14px;
  font-weight: 600;
}
.step > p span {
  margin-left: 8px;
  color: var(--vp-c-brand-1);
  font-size: 12.5px;
  font-weight: 400;
}
.step .ui {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 20px;
}
.step .ui-btn {
  align-self: end;
}
.step .go {
  align-self: center;
}
.maybe .ui {
  outline: 2px dashed var(--vp-c-brand-1);
  outline-offset: 5px;
}
.message {
  padding: 0.7em 0.9em;
  border: 1px solid #a9c9a2;
  border-radius: var(--ui-radius);
  background: #d9e8d5;
  color: #23451c;
}
.dark .message {
  border-color: #3c5a35;
  background: #24331f;
  color: #cfe5c9;
}
@media (min-width: 700px) {
  .steps {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 0 clamp(20px, 3vw, 40px);
    align-items: start;
  }
  /* The way of a run, from step to step. */
  .step > p {
    padding-top: 32px;
  }
  .step > p::before {
    content: "";
    position: absolute;
    top: 10px;
    left: 0;
    width: 12px;
    height: 12px;
    border-radius: 50%;
    background: var(--vp-c-brand-1);
  }
  .step:not(:last-child) > p::after {
    content: "";
    position: absolute;
    top: 15px;
    left: 12px;
    width: calc(100% - 12px + clamp(20px, 3vw, 40px));
    border-top: 2px solid var(--vp-c-brand-1);
  }
  .maybe > p::before {
    border: 2px solid var(--vp-c-brand-1);
    background: #23184d;
  }
}
</style>
