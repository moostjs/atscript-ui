import { useEffect, useSyncExternalStore } from "react";
import { allowedStorage } from "@atscript/vue-demo/src/client/api/stored";

const STORAGE_KEY = "atscript-ui:demo:appearance";
const changed = new EventTarget();
const preferred = () => window.matchMedia("(prefers-color-scheme: dark)");

function subscribe(onChange: () => void) {
  const media = preferred();
  media.addEventListener("change", onChange);
  changed.addEventListener("change", onChange);
  return () => {
    media.removeEventListener("change", onChange);
    changed.removeEventListener("change", onChange);
  };
}

function isDark(): boolean {
  const stored = allowedStorage()?.getItem(STORAGE_KEY);
  return stored === "dark" || (stored !== "light" && preferred().matches);
}

export function DarkToggle() {
  const dark = useSyncExternalStore(subscribe, isDark, () => false);
  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
  }, [dark]);
  return (
    <button
      type="button"
      className="inline-grid place-items-center h-fingertip-s w-fingertip-s rounded-base border-1 layer-0 cursor-pointer text-current/70 hover:text-current-hl hover:border-current-hl transition-all duration-120"
      aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
      title={dark ? "Light mode" : "Dark mode"}
      onClick={() => {
        allowedStorage()?.setItem(STORAGE_KEY, dark ? "light" : "dark");
        changed.dispatchEvent(new Event("change"));
      }}
    >
      <span className={`${dark ? "i-as-sun" : "i-as-moon"} text-[1.1em]`} aria-hidden="true" />
    </button>
  );
}
