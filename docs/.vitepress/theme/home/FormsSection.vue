<script setup lang="ts">
import MockField from "./MockField.vue";
import NewOrder from "./snippets/new-order.md";
import SectionHead from "./SectionHead.vue";

const LINES = [
  ["Reading lamp", "2"],
  ["Desk clock", "1"],
] as const;
</script>

<template>
  <section class="slant">
    <div class="inner">
      <SectionHead
        title="Forms without form code."
        line="You don’t build the inputs yourself. Record pickers, lists, fields that show only when needed, and computed values are all described in the .as file."
        more="/forms/"
        about="forms"
      />

      <div class="specimen show">
        <NewOrder />
        <div class="ui ui-frame sheet" aria-hidden="true"></div>
        <div class="ui made" aria-hidden="true">
          <MockField label="Customer" required value="ha" icon="close" focus>
            <div class="ui-menu">
              <span class="on"><span class="ui-muted">1</span> Halvorsen Bikes — Oslo</span>
              <span><span class="ui-muted">5</span> Harbour Print — Cork</span>
            </div>
          </MockField>
        </div>
        <div class="ui made" aria-hidden="true">
          <div class="ui-section">
            Lines <span class="ui-chip end">2 items</span><i class="ui-icon down"></i>
          </div>
          <div v-for="[product, pieces] in LINES" :key="product" class="line">
            <MockField label="Product" required :value="product" />
            <MockField label="Pieces" required number :value="pieces" />
          </div>
          <span class="ui-btn dashed">Add line</span>
        </div>
        <div class="ui made" aria-hidden="true">
          <span class="ui-row"
            ><i class="ui-box on"><i class="ui-icon check"></i></i>This is a gift</span
          >
          <MockField label="Card text" value="Happy birthday, Noor!" />
        </div>
        <div class="ui made" aria-hidden="true">
          <MockField label="Pieces in total" number readonly value="3" />
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.specimen {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
}
/* The parts of the example become cells of this grid, each next to the field it makes. */
.specimen > :first-child,
.specimen :deep(:is([class*="language-"], pre, code)) {
  display: contents;
}
.specimen :deep(.part) {
  display: block;
  order: var(--row);
  padding: 20px 0 10px;
  font-family: var(--vp-font-family-mono);
  font-size: 14px;
  font-weight: 500;
  line-height: 1.6;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.specimen :deep(.part:nth-child(1)),
.made:nth-child(3) {
  --row: 1;
}
.specimen :deep(.part:nth-child(2)),
.made:nth-child(4) {
  --row: 2;
}
.specimen :deep(.part:nth-child(3)),
.made:nth-child(5) {
  --row: 3;
}
.specimen :deep(.part:nth-child(4)),
.made:nth-child(6) {
  --row: 4;
}
.sheet {
  display: none;
}
/* One column: each part is followed by its field. */
.made {
  z-index: 1;
  display: flex;
  order: var(--row);
  flex-direction: column;
  gap: 10px;
  padding: 16px 20px;
  border: 1px solid var(--ui-line);
  border-radius: 8px;
}
.end {
  margin-left: auto;
}
.line {
  display: grid;
  grid-template-columns: 7fr 5fr;
  gap: 12px;
  padding: 8px 12px 12px;
  border: 1px solid var(--ui-line);
  border-radius: calc(var(--ui-radius) * 1.5);
}
.dashed {
  align-self: start;
}

@media (min-width: 720px) {
  .specimen {
    --gap: clamp(36px, 6vw, 72px);

    grid-template-columns: minmax(0, 6fr) minmax(0, 5fr);
    column-gap: var(--gap);
  }
  .specimen :deep(.part) {
    position: relative;
    grid-column: 1;
    grid-row: var(--row);
    align-self: center;
    padding: 14px 18px;
    border-radius: 10px;
    background: var(--vp-c-bg);
  }
  /* From the lines to the field. */
  .specimen :deep(.part)::after {
    content: "";
    position: absolute;
    top: 50%;
    left: 100%;
    width: var(--gap);
    border-top: 2px solid var(--vp-c-brand-1);
  }
  .sheet {
    display: block;
    grid-column: 2;
    grid-row: 1 / 5;
  }
  .made {
    grid-column: 2;
    grid-row: var(--row);
    padding: 14px 24px;
    border: 0;
    border-radius: 0;
    background: none;
  }
  .made:nth-child(n + 4) {
    border-top: 1px solid var(--vp-c-divider);
  }
}
@media (min-width: 1100px) {
  .specimen :deep(.part) {
    font-size: 15px;
  }
}
</style>
