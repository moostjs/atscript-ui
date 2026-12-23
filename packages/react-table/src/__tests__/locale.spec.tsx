import { StrictMode, Suspense, startTransition, useState, type ReactNode } from "react";
import { AsLocaleProvider, useAsLocale } from "@atscript/react-form";
import type { ClientFactory } from "@atscript/ui";
import { expect, it } from "vitest";
import { AsCellLocaleProvider, AsTable, AsTableRoot, useCellLocale } from "../index";
import { click, render } from "./helpers";
import { server } from "./server";

/** A server that notes the language of every `/meta` and of every page it is asked for. */
function multilingual() {
  const api = server();
  const asked: string[] = [];
  const clientFactory: ClientFactory = (url, options) => {
    const client = api.clientFactory(url, options);
    return {
      ...client,
      meta: () => {
        asked.push(`meta ${options?.locale}`);
        return client.meta();
      },
      pages: (...args: Parameters<typeof client.pages>) => {
        asked.push(`pages ${options?.locale}`);
        return client.pages(...args);
      },
    } as typeof client;
  };
  return { url: api.url, clientFactory, asked };
}

const textIn = (_id: string, _params: unknown, locale?: string) => `text-${locale}`;

/** An app that keeps its locale in its own state, with a button for each. */
function App({ children }: { children: (locale: string) => ReactNode }) {
  const [locale, setLocale] = useState("en");
  return (
    <>
      <button type="button" data-to="de" onClick={() => setLocale("de")} />
      <button type="button" data-to="fr" onClick={() => setLocale("fr")} />
      <button type="button" data-to="ja" onClick={() => startTransition(() => setLocale("ja"))} />
      <AsLocaleProvider locale={locale} translate={textIn}>
        <AsCellLocaleProvider locale={locale}>{children(locale)}</AsCellLocaleProvider>
      </AsLocaleProvider>
    </>
  );
}
const to = (root: ParentNode, locale: string) =>
  click(root.querySelector<HTMLElement>(`[data-to="${locale}"]`)!);

it.each([false, true])(
  "a table keyed on the app's locale asks in the new language at once (StrictMode: %s)",
  async (strict) => {
    const api = multilingual();
    const page = (
      <App>
        {(locale) => (
          <AsTableRoot key={locale} url={api.url} clientFactory={api.clientFactory}>
            <AsTable />
          </AsTableRoot>
        )}
      </App>
    );
    const { container } = await render(strict ? <StrictMode>{page}</StrictMode> : page);
    expect(new Set(api.asked)).toEqual(new Set(["meta en", "pages en"]));
    api.asked.length = 0;
    await to(container, "de");
    expect(api.asked.filter((line) => line.startsWith("meta"))).toEqual(["meta de"]);
    expect(api.asked).not.toContain("pages en");
  },
);

it("a table that stays asks nothing at a switch, and shows its texts in the new language", async () => {
  const api = multilingual();
  const { container } = await render(
    <App>
      {() => (
        <AsTableRoot url={api.url} clientFactory={api.clientFactory}>
          <AsTable />
          <Said />
        </AsTableRoot>
      )}
    </App>,
  );
  api.asked.length = 0;
  await to(container, "de");
  expect(api.asked).toEqual([]);
  expect(container.querySelector("output")!.textContent).toBe("de de");
});

function Said() {
  const { locale } = useAsLocale();
  return <output>{`${locale} ${useCellLocale().locale}`}</output>;
}

function Seen({ expected, see }: { expected: string; see: (line: string) => void }) {
  const { locale, t } = useAsLocale();
  const cell = useCellLocale();
  see([expected, locale, t("UI_CANCEL"), cell.locale, cell.timeZone].join(" "));
  return null;
}

it("everything below has the locale and the translator of the same render", async () => {
  const seen: string[] = [];
  const see = (line: string) => void seen.push(line);
  const page = (locale: string, timeZone: string) => (
    <AsLocaleProvider locale={locale} translate={() => `own-${locale}`}>
      <AsCellLocaleProvider locale={locale} timeZone={timeZone}>
        <Seen expected={locale} see={see} />
      </AsCellLocaleProvider>
    </AsLocaleProvider>
  );
  const { rerender } = await render(page("en", "UTC"));
  await rerender(page("de", "Europe/Berlin"));
  expect([...new Set(seen)]).toEqual(["en en own-en en UTC", "de de own-de de Europe/Berlin"]);
});

it("a render React did not finish changes nothing on the page", async () => {
  const { container } = await render(
    <Suspense>
      <App>
        {(locale) => (
          <>
            <Counter />
            <Waits locale={locale} />
          </>
        )}
      </App>
    </Suspense>,
  );
  const counter = () => container.querySelector<HTMLElement>("[data-count]")!;
  await to(container, "ja");
  await click(counter());
  expect(counter().textContent).toBe("1 en text-en en");
  await to(container, "fr");
  expect(counter().textContent).toBe("1 fr text-fr fr");
});

const never = new Promise(() => {});
function Waits({ locale }: { locale: string }) {
  if (locale === "ja") throw never;
  return null;
}

function Counter() {
  const [count, setCount] = useState(0);
  const { locale, t } = useAsLocale();
  const cell = useCellLocale();
  return (
    <button type="button" data-count onClick={() => setCount(count + 1)}>
      {`${count} ${locale} ${t("UI_CANCEL")} ${cell.locale}`}
    </button>
  );
}
