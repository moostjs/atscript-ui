<!-- The ready classes for a page. -->
<template>
  <main class="shop-parts">
    <header class="as-page-header">
      <div class="as-page-header-titles">
        <h1 class="as-page-header-title">Orders</h1>
        <p class="as-page-header-sub">132 in the last 45 days</p>
      </div>
      <div class="as-page-header-actions">
        <button type="button" class="as-page-toolbar-btn">Import</button>
      </div>
    </header>
    <div class="shop-row">
      <span class="as-status-badge scope-good">paid</span>
      <span class="as-status-badge scope-warn">open</span>
      <span class="as-status-badge scope-error">overdue</span>
    </div>
    <div class="shop-row">
      <span class="as-segment" role="group" aria-label="Show">
        <button type="button" class="as-segment-btn" aria-pressed="true">Week</button>
        <button type="button" class="as-segment-btn" aria-pressed="false">Month</button>
        <button type="button" class="as-segment-btn" aria-pressed="false">Year</button>
      </span>
    </div>
    <section class="as-card">
      <strong>Harbour Teas</strong>
      <p>Two parcels are ready to go.</p>
    </section>
    <div class="shop-row">
      <span class="as-fpill as-fpill-active">
        <span class="as-fpill-label as-fpill-label-active">Status</span>
        <span class="as-fpill-body">
          <span class="as-fpill-chips">
            <span class="as-fpill-chip">open</span>
            <span class="as-fpill-chip">paid</span>
          </span>
        </span>
      </span>
    </div>
  </main>
</template>
