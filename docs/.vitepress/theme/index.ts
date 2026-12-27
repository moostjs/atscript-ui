import type { Theme } from "vitepress";
import DefaultTheme from "vitepress/theme";
import { nextTick } from "vue";
import { provideFramework } from "./framework";
import DocsLayout from "./DocsLayout.vue";

import "./style.css";
import "./picture.css";

function colorizeAtscriptAnnotations() {
  if (typeof window === "undefined") {
    return;
  }
  const lines = window.document.querySelectorAll(".language-atscript code .line");
  lines.forEach((line: Element) => {
    const spans = line.querySelectorAll("span");
    spans.forEach((span: HTMLElement) => {
      if (span.textContent && span.textContent.trim().startsWith("@")) {
        span.style.color = "#2baac4ff";
        span.style.fontWeight = "600";
      }
    });
  });
}

export default {
  extends: DefaultTheme,
  Layout: DocsLayout,
  enhanceApp: provideFramework,
} satisfies Theme;

// Apply colorization on client side
if (typeof window !== "undefined") {
  const observer = new MutationObserver(() => {
    void nextTick(colorizeAtscriptAnnotations);
  });
  if (document.body) {
    observer.observe(document.body, { childList: true, subtree: true });
  } else {
    document.addEventListener("DOMContentLoaded", () => {
      observer.observe(document.body, { childList: true, subtree: true });
    });
  }
}
