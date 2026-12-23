import { useEffect } from "react";
import { Outlet, useNavigate } from "react-router";
import { AsLocaleProvider } from "@atscript/react-form";
import { AsCellLocaleProvider, AsPresetsAppProvider } from "@atscript/react-table";
import { on401 } from "@atscript/vue-demo/src/client/api/error-bus";
import { setMe, useMe } from "../api/me";
import { useDemoPrefs } from "../api/use-demo-prefs";
import { ServerErrorDialog } from "./server-error-dialog";
import { SidebarNav } from "./sidebar-nav";
import { ToastStack } from "./toast-stack";
import { WfExpiryBanner } from "./wf-expiry-banner";

/**
 * What is around the pages for who has signed in: the navigation, the messages, and the user's
 * language and time zone. Everybody else goes to the login page.
 */
export default function AppShell() {
  return (
    // The Vue demo's name: both have the same presets.
    <AsPresetsAppProvider app="vuedemo">
      <Shell />
    </AsPresetsAppProvider>
  );
}

function Shell() {
  const me = useMe();
  const navigate = useNavigate();
  const { language, timezone } = useDemoPrefs().prefs;
  useEffect(() => on401.on(() => setMe(null)), []);
  useEffect(() => {
    if (me === null) void navigate("/login");
  }, [me, navigate]);
  return (
    <AsLocaleProvider locale={language}>
      <AsCellLocaleProvider language={language} timezone={timezone}>
        <div className="flex h-100vh overflow-hidden layer-1">
          <SidebarNav />
          <main className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden">
            <Outlet />
          </main>
          <ToastStack />
          <WfExpiryBanner />
          <ServerErrorDialog />
        </div>
      </AsCellLocaleProvider>
    </AsLocaleProvider>
  );
}
