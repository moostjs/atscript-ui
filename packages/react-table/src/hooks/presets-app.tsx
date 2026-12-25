import { createContext, use, type ReactNode } from "react";

const PresetsAppContext = createContext<string | undefined>(undefined);

export interface AsPresetsAppProviderProps {
  /** The app's name on the server: one presets controller can serve several apps. */
  app: string;
  children?: ReactNode;
}

/** Names the app its table presets and its preferences belong to: one, around everything. */
export function AsPresetsAppProvider({ app, children }: AsPresetsAppProviderProps) {
  return <PresetsAppContext value={app}>{children}</PresetsAppContext>;
}

/** The app's name: `own`, else that of the provider. */
export function useRequiredPresetsApp(own: string | undefined): string {
  const provided = use(PresetsAppContext);
  const app = own || provided;
  if (app) return app;
  throw new Error(
    "[atscript-ui] Presets need the app's name: put <AsPresetsAppProvider app=…> around the app, " +
      "or pass `app`.",
  );
}

/** The name for a table, which needs one only with presets. */
export function usePresetsApp(preset: { app?: string } | undefined): string | undefined {
  const provided = use(PresetsAppContext);
  if (!preset) return undefined;
  const app = preset.app || provided;
  if (app) return app;
  throw new Error(
    "[atscript-ui] `preset` needs the app's name: put <AsPresetsAppProvider app=…> around the " +
      "app, or pass `preset.app`.",
  );
}
