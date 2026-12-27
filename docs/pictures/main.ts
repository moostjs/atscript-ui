/// <reference types="vite/client" />
import "@unocss/reset/tailwind.css";
import "virtual:uno.css";
import "./shell.css";
import { installDynamicResolver } from "@atscript/ui-fns";
import { AS_PRESETS_APP } from "@atscript/vue-table";
import { type Component, createApp } from "vue";

installDynamicResolver();
const pages = import.meta.glob<{ default: Component }>("./pages/*.vue");
const query = new URLSearchParams(location.search);
const { style } = document.documentElement;
if (query.has("width")) style.setProperty("--picture-width", `${query.get("width")}px`);
if (query.has("room")) style.setProperty("--picture-room", `${query.get("room")}px`);
document.documentElement.classList.toggle("dark", query.has("dark"));

const page = pages[`./pages/${query.get("page")}.vue`];
if (!page) throw new Error(`No page "${query.get("page")}", only ${Object.keys(pages).join(", ")}`);
const props = JSON.parse(query.get("props") ?? "{}");
if (props.type) {
  const { types } = await import("./from-docs/index");
  props.type = await types[props.type as keyof typeof types]();
}
createApp((await page()).default, props)
  .provide(AS_PRESETS_APP, "shop")
  .mount("#app");
