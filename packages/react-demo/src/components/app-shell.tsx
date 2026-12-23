import { useEffect, type ReactNode } from "react";
import { Link, NavLink, useNavigate } from "react-router";
import { on401 } from "@atscript/vue-demo/src/client/api/error-bus";
import { logout, setMe, useMe } from "../api/me";
import { DarkToggle } from "./dark-toggle";

const links: [to: string, icon: string, text: string][] = [
  ["/", "i-ph:house", "Dashboard"],
  ["/users", "i-ph:users", "Users"],
  ["/profile", "i-ph:user-circle", "Profile"],
];

/** The navigation around the pages for who has signed in; everybody else goes to the login page. */
export function AppShell({ children }: { children: ReactNode }) {
  const me = useMe();
  const navigate = useNavigate();
  useEffect(() => on401.on(() => setMe(null)), []);
  useEffect(() => {
    if (me === null) void navigate("/login");
  }, [me, navigate]);
  return (
    <div className="flex h-100vh overflow-hidden layer-1">
      <nav className="flex flex-col gap-[0.2em] p-$s w-[16em] layer-0 border-r-1 shrink-0">
        <Link to="/" className="nav-brand">
          <img src="/logo.svg" alt="" className="w-[1.5em] h-[1.5em]" />
          <span className="font-700 tracking-[-0.01em]">AtShop</span>
          <span className="ml-auto scope-grey font-mono text-callout text-current/50">demo</span>
        </Link>
        {links.map(([to, icon, text]) => (
          <NavLink
            key={to}
            to={to}
            end
            className={({ isActive }) => (isActive ? "nav-link nav-link-active" : "nav-link")}
          >
            <span className={icon} aria-hidden="true" />
            <span>{text}</span>
          </NavLink>
        ))}
        <div className="mt-auto pt-$s border-t-1 flex flex-col gap-[0.2em]">
          {me && (
            <div className="px-$s py-$xs text-callout text-current/70 truncate">
              Signed in as <strong>{me.username}</strong> ({me.roleName})
            </div>
          )}
          <DarkToggle />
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
      <main className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden">{children}</main>
    </div>
  );
}
