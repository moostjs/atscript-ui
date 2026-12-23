import type { TAtscriptAnnotatedType } from "@atscript/typescript/utils";
import type { TFieldEvaluated, TFnScope } from "@atscript/ui-fns";
import {
  createFormData,
  createFormValueResolver,
  getByPath as _getByPath,
  joinPath as _joinPath,
  setByPath as _setByPath,
} from "@atscript/ui";
import { computed, unref, type ComputedRef } from "../reactivity";
import type { FieldScope, FormHandle } from "./context";
import { defaultErrors } from "./derived-values";

/** The path segment of a row that left its array. Nothing is there, and nothing is written there. */
export const LEFT_ROW = "-1";
const LEFT_ROW_RE = /(?:^|\.)-1(?:\.|$)/;

/** Whether an absolute path is in a row that left its array. */
export const isInLeftRow = (path: string): boolean => LEFT_ROW_RE.test(path);

/** Paths, reads and writes of the fields at one position of a form. */
export interface FieldAccess {
  /** The form-data container `{ value: domainData }`. */
  rootFormData: () => Record<string, unknown>;
  /** The app's form context; `{}` for none. */
  formContext: ComputedRef<Record<string, unknown>>;
  /** The absolute path of `segment` below the position, reactive. */
  joinPath: (segment: string | (() => string)) => ComputedRef<string>;
  /** The absolute path of `segment` below the position now. */
  buildPath: (segment: string) => string;
  /** The value at an absolute path. */
  getByPath: (path: string) => unknown;
  /** The value at an absolute path as it shows ({@link FormHandle.shownData}). */
  shownAt: (path: string) => unknown;
  /** Writes nothing below a row that left its array ({@link LEFT_ROW}). */
  setByPath: (path: string, value: unknown) => void;
  /**
   * The value the empty-form preparation (`createFormData`) gives `type`:
   * annotation defaults included, `@ui.form.fn.value` read against the
   * form's current data and context; an added date input starts unset
   * (`added`). `needsValue`: only the value shows what was added — an
   * optional field switched on, an optional union's variant, an array's
   * union item (its variant is read off the value) — so a date keeps its `0`.
   * `at`: where the value goes, for what a function throws.
   */
  emptyValueOf: (type: TAtscriptAnnotatedType, at: string, needsValue?: boolean) => unknown;
  /** The scope a `@ui.form.fn.*` runs in, for the value `v`. */
  buildScope: (v?: unknown, entry?: TFieldEvaluated) => TFnScope;
}

export function createFieldAccess(form: FormHandle, scope: FieldScope): FieldAccess {
  const { data, shownData = data, context, t } = form;
  const { path: prefix } = scope;
  const rootFormData = () => data.value as Record<string, unknown>;
  const shown = () => shownData.value as Record<string, unknown>;
  const formContext = computed(() => (context.value ?? {}) as Record<string, unknown>);
  return {
    rootFormData,
    formContext,
    joinPath: (segment) =>
      computed(() => _joinPath(prefix.value, typeof segment === "function" ? segment() : segment)),
    buildPath: (segment) => _joinPath(prefix.value, segment),
    getByPath: (path) => _getByPath(rootFormData(), path),
    shownAt: (path) => _getByPath(shown(), path),
    setByPath(path, value) {
      if (!isInLeftRow(path)) _setByPath(rootFormData(), path, value);
    },
    emptyValueOf(type, at, needsValue = false) {
      const resolver = createFormValueResolver(
        (rootFormData().value ?? {}) as Record<string, unknown>,
        formContext.value,
      );
      const onError = defaultErrors(form.onError, at);
      return createFormData(type, resolver, { added: !needsValue, onError }).value;
    },
    // `t`: the app's texts (fns translate with it; their text results too).
    buildScope: (v, entry) => ({
      v,
      data: shown().value as Record<string, unknown>,
      context: formContext.value,
      entry,
      t,
    }),
  };
}

let reportedWrite = false;

/** Runs `write`, a write to a field's `model` whose change the caller reports itself (`form.change`). */
export function writeReported(write: () => void): void {
  reportedWrite = true;
  try {
    write();
  } finally {
    reportedWrite = false;
  }
}

/** Whether the write being made is one of {@link writeReported}. */
export function isReportedWrite(): boolean {
  return reportedWrite;
}

/**
 * Whether the position is locked: the structured field being rendered is
 * disabled or read-only, its own or an ancestor's — the state it hands to the
 * fields inside it. Its value cannot change through it: the one lock reader of
 * the array, tuple, union and optional fields.
 */
export function isLocked({ lock }: FieldScope): ComputedRef<boolean> {
  return computed(() => !!lock && (unref(lock.disabled) || unref(lock.readonly)));
}

let movingRows = false;

/** Runs `move`, which takes rows out of an array and changes their keys, one after the other. */
export function moveRows(move: () => void): void {
  movingRows = true;
  try {
    move();
  } finally {
    movingRows = false;
  }
}

/** Whether the rows and their keys do not fit just now ({@link moveRows}): a row reads another's value. */
export function isMovingRows(): boolean {
  return movingRows;
}
