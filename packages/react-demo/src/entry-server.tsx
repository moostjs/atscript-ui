import { renderToString } from "react-dom/server";
import { AsLocaleProvider, getAsServedTexts } from "@atscript/react-form";
import { pageOf } from "./app";
import { setup } from "./setup";

setup();

export async function render(url: string) {
  const page = await pageOf(new URL(url, "http://localhost"));
  const context = {};
  const html = renderToString(<AsLocaleProvider ssrContext={context}>{page}</AsLocaleProvider>);
  const state = { asTexts: getAsServedTexts(context) };
  // It goes into a <script>: no text may close that.
  return { html, state: JSON.stringify(state).replace(/</g, "\\u003c") };
}
