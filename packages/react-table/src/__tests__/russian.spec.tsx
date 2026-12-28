import { AsLocaleProvider } from "@atscript/react-form";
import { expect, it, vi } from "vitest";
import { RUSSIAN_ROWS, russian } from "../../../ui-core/src/__tests__/russian";
import { AsExportButton, AsTableRoot } from "../index";
import { click, render, settle } from "./helpers";
import { products, server } from "./server";

it.each(RUSSIAN_ROWS)("the word for %i rows is that of the app's language", async (count, text) => {
  const { url, clientFactory } = server(products(count));
  const { container } = await render(
    <AsLocaleProvider locale="ru" translate={russian}>
      <AsTableRoot url={url} clientFactory={clientFactory}>
        <AsExportButton format="xlsx" />
      </AsTableRoot>
    </AsLocaleProvider>,
  );
  await settle();
  await click(container.querySelector<HTMLElement>(".as-export-button-btn")!);
  await vi.waitFor(() => expect(document.querySelector("[role=dialog]")).toBeTruthy());
  await settle();
  expect(document.querySelector("[role=dialog]")!.textContent).toContain(text);
});
