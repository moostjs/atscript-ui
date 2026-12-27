import {
  computed,
  reactive,
  shallowRef,
  type ComputedRef,
  type Ref,
  type Unit,
} from "../reactivity";
import type { ClientLike } from "@atscript/db-client";
import {
  fieldText,
  META_LABEL,
  serverErrors,
  UI_FORM_SUBMIT_TEXT,
  validatorErrorsToMap,
  type FormDef,
  type TErrorsOf,
  type UiTexts,
} from "@atscript/ui";
import type { ActionFormRequest, ActionFormState } from "./types";
import { intentToScope, rowsLabel } from "@atscript/ui-table";
import { createWatcher, startUnits } from "../units";

/** What was loaded for one request. */
interface Loaded {
  request: ActionFormRequest;
  loading: boolean;
  error: string | null;
  def: FormDef | null;
  data: { value: Record<string, unknown> } | null;
}

/** The run of a submitted form: under way, or refused. */
export interface ActionFormRun {
  request: ActionFormRequest;
  busy: boolean;
  errors?: Record<string, string>;
}

/**
 * A refused run as the form's errors: the server's field errors (`errors: [{ path, message }]`
 * on the client's error, or in its `body`), else the message at form level. `of` is what was
 * sent: the messages then say numbers and fields as the form shows them (`serverErrors`).
 */
export function actionRefusal(error: Error, of?: TErrorsOf): Record<string, string> {
  const { errors, body } = error as { errors?: unknown; body?: { errors?: unknown } };
  const list = [errors, body?.errors].find((e) => Array.isArray(e) && e.length > 0) ?? [];
  const said = list as { path: string; message: string }[];
  const found = (of ? serverErrors(said, of) : said).filter(({ message }) => message);
  return validatorErrorsToMap(found.length > 0 ? found : [{ path: "", message: error.message }]);
}

/**
 * `state.actionForm`: the input form of each action-form request, loaded as
 * it is raised, shown for the request on display (`actionFormDisplay`, kept
 * while the dialog leaves). A load answers only the request it was started
 * for, so one superseded meanwhile never shows a stale form.
 */
export function createActionForm(opts: {
  request: Ref<ActionFormRequest | null>;
  display: Ref<ActionFormRequest | null>;
  run: Ref<ActionFormRun | null>;
  client: () => ClientLike;
  texts: UiTexts;
  /** The UI locale the client asks in — see `CreateTableStateOptions.locale`. */
  locale: string | undefined;
  /** `state.identifierText` — how the dialog names each targeted row. */
  identifierText: (id: Record<string, unknown>) => string;
}): Unit & { actionForm: ComputedRef<ActionFormState | null> } {
  const { t } = opts.texts;
  const loaded = shallowRef<Loaded | null>(null);

  // `sync`: a request reads as loading the moment it is raised.
  const load = createWatcher(
    opts.request,
    async (request) => {
      // `null` is the dialog closing: what was loaded stays for the leaving surface.
      if (request === null) return;
      // Lands only while its request is the live one: a superseded load never shows.
      const settle = (patch: Partial<Loaded>) => {
        if (opts.request.value !== request) return;
        loaded.value = { request, loading: false, error: null, def: null, data: null, ...patch };
      };
      if (!request.action.inputForm) {
        settle({ error: t("UI_ACTION_NO_FORM") });
        return;
      }
      settle({ loading: true });
      try {
        const { loadActionForm } = await import("./load-action-form");
        const form = await loadActionForm(
          opts.client(),
          request.action.name,
          opts.texts,
          opts.locale,
        );
        settle(
          form
            ? { def: form.def, data: reactive(form.data) }
            : { error: `Form schema "${request.action.inputForm}" not registered on server.` },
        );
      } catch (err) {
        settle({ error: err instanceof Error ? err.message : String(err) });
      }
    },
    { flush: "sync" },
  );
  // The surface has left: the form (and what the user typed) goes with it.
  const release = createWatcher(opts.display, (display) => {
    if (display !== null) return;
    loaded.value = null;
    opts.run.value = null;
  });

  // Named once per request, not again on each of its load transitions.
  const identifierTexts = computed(
    () => opts.display.value?.identifiers.map(opts.identifierText) ?? [],
  );

  const actionForm = computed(() => {
    const request = opts.display.value;
    if (request === null) return null;
    const own = loaded.value?.request === request ? loaded.value : null;
    const def = own?.def ?? null;
    const run = opts.run.value?.request === request ? opts.run.value : null;
    // A form schema the server translated is shown as served; a compiled one is translated here.
    const text = def?.served ? undefined : t;
    const formText = (key: string) =>
      def ? (fieldText(def.type, key, text) as string | undefined) : undefined;
    const label = formText(META_LABEL) ?? request.action.label ?? request.action.name;
    return {
      request,
      identifierTexts: identifierTexts.value,
      loading: own?.loading ?? false,
      error: own?.error ?? null,
      def,
      data: own?.data ?? null,
      busy: run?.busy ?? false,
      errors: run?.errors,
      // A query-targeted run has no ids to list: the title carries its count.
      title:
        request.count === undefined
          ? label
          : `${label} · ${rowsLabel(request.count, t, opts.texts.locale())}`,
      // The default verb avoids colliding with "Cancel" on a negative-intent
      // action ("Cancel" vs "Cancel orders"); the scope carries the semantic.
      submitText: formText(UI_FORM_SUBMIT_TEXT) || t("UI_ACTION_PROCEED"),
      scope: intentToScope(request.action.intent),
    };
  });

  return { actionForm, start: () => startUnits([load, release]) };
}
