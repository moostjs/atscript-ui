/// <reference types="vite/client" />
import "@unocss/reset/tailwind.css";
import "virtual:uno.css";
import "./shell.css";
import { type Component, createApp } from "vue";

const pages = import.meta.glob<{ default: Component }>("./pages/*.vue");
const query = new URLSearchParams(location.search);
document.documentElement.classList.toggle("dark", query.has("dark"));

const page = pages[`./pages/${query.get("page")}.vue`];
if (!page) throw new Error(`No page "${query.get("page")}", only ${Object.keys(pages).join(", ")}`);
createApp((await page()).default, JSON.parse(query.get("props") ?? "{}")).mount("#app");
