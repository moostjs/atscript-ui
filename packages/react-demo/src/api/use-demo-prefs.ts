import { useAppPrefs } from "@atscript/react-table";
import { clientFactory } from "@atscript/vue-demo/src/client/api/client-factory";

/** The user's preferences: one request for all that read them. */
export const useDemoPrefs = () => useAppPrefs({ url: "/api/db/_presets", clientFactory });
