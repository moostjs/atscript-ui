import { config } from "@vue/test-utils";

// `mount` makes the props it gets deeply reactive, the components in `types` and `components`
// too, and Vue warns of each. An app hands them over as they are, so only this warning says
// nothing; printed with the props of every component above, it made most of the log of the tests.
const REACTIVE_COMPONENT = "Vue received a Component that was made a reactive object.";

config.global.config.warnHandler = (message, _instance, trace) => {
  if (message.startsWith(REACTIVE_COMPONENT)) return;
  console.warn(`[Vue warn]: ${message}`, `\n${trace}`);
};
