import "@unocss/reset/tailwind.css";
import "@atscript/ui-styles/css/all";
import { createRoot } from "react-dom/client";
import { App } from "./app";

createRoot(document.querySelector("#app")!).render(<App />);
