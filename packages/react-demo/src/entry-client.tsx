import { hydrateRoot } from "react-dom/client";
import { AsLocaleProvider, type AsServedTexts } from "@atscript/react-form";
import { pageOf } from "./app";
import { setup } from "./setup";
import "@unocss/reset/tailwind.css";
import "virtual:uno.css";
import "@atscript/vue-demo/src/styles/app.css";

setup();

const state = (window as { __SSR_STATE__?: { asTexts?: AsServedTexts } }).__SSR_STATE__;
const page = await pageOf(window.location);
hydrateRoot(
  document.querySelector("#app")!,
  <AsLocaleProvider served={state?.asTexts}>{page}</AsLocaleProvider>,
);
