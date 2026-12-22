import { setDefaultClientFactory } from "@atscript/ui";
import { installDynamicResolver } from "@atscript/ui-fns";
import { clientFactory } from "@atscript/vue-demo/src/client/api/client-factory";

/** What both entries need before a form renders. */
export function setup() {
  // `@ui.form.fn.*` and `@ui.form.validate`
  installDynamicResolver();
  setDefaultClientFactory(clientFactory);
}
