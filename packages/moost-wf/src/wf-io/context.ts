import { NAV_PROP_ANNOTATIONS } from "@atscript/core/nav";
import type { TAtscriptAnnotatedType, TAtscriptTypeObject } from "@atscript/typescript/utils";

export const WF_CONTEXT_PASS = "wf.context.pass";
const UI_FORM_ACTION = "ui.form.action";
const WF_ACTION_WITH_DATA = "wf.action.withData";

export interface TFormActions {
  actions: string[];
  actionsWithData: string[];
}

const formActionsCache = new WeakMap<TAtscriptAnnotatedType, TFormActions>();

/**
 * Extract whitelisted context keys from workflow state.
 * Reads `@wf.context.pass` annotations from the form type metadata.
 */
export function extractPassContext(
  type: TAtscriptAnnotatedType,
  wfContext: Record<string, unknown>,
): Record<string, unknown> {
  const passKeys = type.metadata.get(WF_CONTEXT_PASS as never) as string[] | undefined;
  if (!passKeys?.length) return {};
  const context: Record<string, unknown> = {};
  for (const key of passKeys) {
    if (key in wfContext) {
      context[key] = wfContext[key];
    }
  }
  return context;
}

/**
 * Read declared action names from `@ui.form.action` and `@wf.action.withData` annotations,
 * those inside nested objects included (one rendered inline puts its buttons in the form).
 * One action per field; `@wf.action.withData` wins, as on the client
 * (`getDeclaredFormActions`): a same-id `@ui.form.action` next to it only gives
 * the action its link label. Results are cached per type identity.
 */
export function getFormActions(type: TAtscriptAnnotatedType): TFormActions {
  let result = formActionsCache.get(type);
  if (!result) {
    result = { actions: [], actionsWithData: [] };
    collectActions(type, result, new Set());
    formActionsCache.set(type, result);
  }
  return result;
}

/** `seen`: the object types walked — a recursive one is walked once. */
function collectActions(
  type: TAtscriptAnnotatedType,
  out: TFormActions,
  seen: Set<TAtscriptAnnotatedType["type"]>,
): void {
  if (type.type.kind !== "object" || seen.has(type.type)) return;
  seen.add(type.type);
  for (const fieldType of (type.type as TAtscriptTypeObject).props.values()) {
    const wfAction = fieldType.metadata.get(WF_ACTION_WITH_DATA as never) as string | undefined;
    if (wfAction) {
      out.actionsWithData.push(wfAction);
      continue;
    }

    const formAction = fieldType.metadata.get(UI_FORM_ACTION as never) as
      | { id: string; label?: string }
      | string
      | undefined;
    if (formAction) out.actions.push(typeof formAction === "string" ? formAction : formAction.id);
    // Related rows are not the form's own fields.
    else if (!NAV_PROP_ANNOTATIONS.some((key) => fieldType.metadata.has(key as never))) {
      collectActions(fieldType, out, seen);
    }
  }
}
