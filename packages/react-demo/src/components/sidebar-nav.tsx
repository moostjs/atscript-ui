import { useEffect, useSyncExternalStore, type ReactNode } from "react";
import { NavLink } from "react-router";
import { filterNavByPermissions } from "@atscript/vue-demo/src/client/domain/nav-filter";
import { DEMO_PAGES } from "@atscript/vue-demo/src/client/domain/pages";
import { DEMO_TABLES } from "@atscript/vue-demo/src/client/domain/tables";
import { logout, useMe } from "../api/me";
import { useDemoPrefs } from "../api/use-demo-prefs";

const media = () => window.matchMedia("(prefers-color-scheme: dark)");

function subscribe(onChange: () => void) {
  const query = media();
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

function useIsDark(appearance: string | undefined): boolean {
  const prefers = useSyncExternalStore(
    subscribe,
    () => media().matches,
    () => false,
  );
  return appearance === "dark" || (appearance !== "light" && prefers);
}

const linkClass = ({ isActive }: { isActive: boolean }) =>
  isActive ? "nav-link nav-link-active" : "nav-link";

function Item({ to, icon, children }: { to: string; icon: string; children: ReactNode }) {
  return (
    <NavLink to={to} end className={linkClass}>
      <span className={icon} aria-hidden="true" />
      <span>{children}</span>
    </NavLink>
  );
}

export function SidebarNav() {
  const me = useMe();
  const { prefs, save } = useDemoPrefs();
  const dark = useIsDark(prefs.appearance);
  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
  }, [dark]);
  return (
    <nav className="max-sm:hidden overflow-y-auto flex flex-col gap-[0.2em] p-$s w-[16em] layer-0 border-r-1 shrink-0">
      <NavLink to="/" end className="nav-brand">
        <img src="/logo.svg" alt="" className="w-[1.5em] h-[1.5em]" />
        <span className="font-700 tracking-[-0.01em]">AtShop</span>
        <span className="ml-auto scope-grey font-mono text-callout text-current/50">demo</span>
      </NavLink>
      <Item to="/" icon="i-ph:house">
        Dashboard
      </Item>
      {DEMO_PAGES.map(({ path, label, icon }) => (
        <Item key={path} to={path} icon={icon}>
          {label}
        </Item>
      ))}
      <div className="nav-section">Tables</div>
      {filterNavByPermissions(DEMO_TABLES, me?.permissions).map((table) => (
        <Item key={table.path} to={`/${table.path}`} icon={table.icon}>
          {table.label}
        </Item>
      ))}
      <div className="mt-auto pt-$s border-t-1 flex flex-col gap-[0.2em]">
        {me && (
          <div className="px-$s py-$xs text-callout text-current/70 truncate">
            Signed in as <strong>{me.username}</strong> ({me.roleName})
          </div>
        )}
        <Item to="/preferences" icon="i-ph:gear-six">
          Preferences
        </Item>
        <button
          type="button"
          className="c8-flat scope-grey nav-link cursor-pointer border-0 bg-transparent text-left w-full font-inherit"
          aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
          onClick={() => void save({ appearance: dark ? "light" : "dark" })}
        >
          <span className={dark ? "i-ph:sun" : "i-ph:moon"} aria-hidden="true" />
          <span>{dark ? "Light mode" : "Dark mode"}</span>
        </button>
        {me && (
          <button
            type="button"
            className="c8-flat scope-error nav-link cursor-pointer border-0 bg-transparent text-left w-full font-inherit"
            onClick={() => void logout()}
          >
            <span className="i-ph:sign-out" aria-hidden="true" />
            <span>Log out</span>
          </button>
        )}
      </div>
    </nav>
  );
}
