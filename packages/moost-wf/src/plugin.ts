import type {
  AtscriptDoc,
  SemanticNode,
  SemanticPropNode,
  TAtscriptPlugin,
  TMessages,
  Token,
} from "@atscript/core";
import {
  AnnotationSpec,
  isConst,
  isGroup,
  isPrimitive,
  isRef,
  isStructure,
  isTuple,
} from "@atscript/core";

const PATH_RE = /^[a-zA-Z_$][a-zA-Z0-9_$]*(\.[a-zA-Z_$][a-zA-Z0-9_$]*)*$/;
const COPY_PRIMITIVES = ["string", "number", "boolean"] as const;
type CopyPrimitive = (typeof COPY_PRIMITIVES)[number];

/**
 * ATScript plugin that registers workflow-specific annotations:
 * - `@wf.context.pass` — whitelist context keys to send to the client form
 * - `@wf.action.withData` — action that sends form data with deep-partial validation
 * - `@wf.store.fromContext` — wf-store: copy a context value into a top-level
 *   column on every `set()` (shadow column for indexable queries)
 *
 * Install in your `atscript.config.ts`:
 * ```ts
 * import wfPlugin from '@atscript/moost-wf/plugin'
 *
 * export default {
 *   plugins: [wfPlugin()],
 * }
 * ```
 */
export default function wfPlugin(): TAtscriptPlugin {
  return {
    name: "moost-wf",
    config() {
      return {
        annotations: {
          wf: {
            context: {
              pass: new AnnotationSpec({
                description:
                  "Whitelist a workflow context key to pass to the client form. " +
                  "Only keys listed here are extracted from workflow state and " +
                  "included in the `inputRequired` response. Prevents accidental " +
                  "leakage of internal state to the browser.",
                nodeType: ["interface", "type"],
                multiple: true,
                mergeStrategy: "append",
                argument: {
                  name: "key",
                  type: "string",
                  description: "Context key name to whitelist",
                },
              }),
            },
            action: {
              withData: new AnnotationSpec({
                description:
                  "Form action that sends partial form data with deep-partial validation. " +
                  "Workflow-only — the server validates filled fields but allows missing ones. " +
                  "Use for actions like 'save draft' where partial data is useful. " +
                  "A `@ui.form.action` with the same id on the field gives the action its link label; " +
                  "a different id there is an error.",
                nodeType: ["prop", "type"],
                argument: {
                  name: "id",
                  type: "string",
                  description: "The action name",
                },
                validate: validateWithData,
              }),
            },
            store: {
              fromContext: new AnnotationSpec({
                description:
                  "Copy a value from `state.context` to a top-level column on every `set()`. " +
                  "Use to add indexable shadow columns (e.g. `approver`) for UIs and queries " +
                  "without forking the base wf-state schema. The JSON `state` blob remains the " +
                  "source of truth — columns are derived. Path: dot-notation only " +
                  "(`approval.approver`); no array indices or wildcards. Field type must be " +
                  "string | number | boolean. Field must be optional or have a default — " +
                  "context shape varies between flow steps and a path-miss writes null.",
                nodeType: ["prop"],
                // Declares a derived shadow column on the DECLARING store
                // interface — a field referencing it must not inherit the
                // context-copy behavior into its own table.
                passedWhenReferred: false,
                multiple: false,
                argument: {
                  name: "path",
                  type: "string",
                  description:
                    "Dot-notation path into state.context (e.g. 'approver' or 'approval.approver').",
                },
                validate: validateStoreFromContext,
              }),
            },
          },
        },
      };
    },
  };
}

// A same-id `@ui.form.action` gives the withData action its link label (only it
// carries one). Different ids: the link fires an action withData never declared.
function validateWithData(token: Token, args: Token[]): TMessages {
  const id = args[0]?.text;
  const linkId = token.parentNode?.annotations?.find((a) => a.name === "ui.form.action")?.args[0]
    ?.text;
  if (id === undefined || linkId === undefined || linkId === id) return [];
  return [
    {
      message:
        `@ui.form.action '${linkId}' and @wf.action.withData '${id}' name different actions — ` +
        "a field's action link and its withData must name the same action",
      severity: 1,
      range: token.range,
    },
  ];
}

/** What a type is once its names and parentheses are resolved; `undefined` for an unknown name. */
function resolvedType(def: SemanticNode | undefined, doc: AtscriptDoc): SemanticNode | undefined {
  if (isRef(def)) return def.id ? doc.unwindType(def.id, def.chain as Token[])?.def : undefined;
  const isBracketed = isGroup(def) && !isStructure(def) && !isTuple(def) && def.length === 1;
  return isBracketed ? resolvedType(def.first, doc) : def;
}

const validateStoreFromContext: NonNullable<
  ConstructorParameters<typeof AnnotationSpec>[0]["validate"]
> = (token, args, doc) => {
  const errors: ReturnType<NonNullable<typeof validateStoreFromContext>> = [];
  const field = token.parentNode as SemanticPropNode | undefined;
  if (!field) return errors;
  const ann = "@wf.store.fromContext";

  // 1. Path syntax — dot-notation only.
  const path = args[0]?.text;
  if (path !== undefined && !PATH_RE.test(path)) {
    errors.push({
      message: `${ann} '${path}': invalid path — only plain dot-notation is supported (e.g. 'a.b'); arrays, wildcards, and bracket access are not`,
      severity: 1,
      range: token.range,
    });
  }

  // 2. PK rejection — never overwrite the primary key.
  if (field.countAnnotations("meta.id") > 0) {
    errors.push({
      message: `${ann} cannot be applied to @meta.id (primary key) fields — shadow columns must not overwrite the row identifier`,
      severity: 1,
      range: token.range,
    });
  }

  // 3. Field must be optional or have a default — context can be missing between steps.
  const isOptional = (field as unknown as { has(k: string): boolean }).has("optional");
  const hasDefault =
    field.countAnnotations("meta.default") > 0 || field.countAnnotations("db.default") > 0;
  if (!isOptional && !hasDefault) {
    errors.push({
      message: `${ann}: field must be optional (\`?:\`) or carry @meta.default / @db.default — workflow context shape varies between steps and path-misses write null`,
      severity: 1,
      range: token.range,
    });
  }

  // 4. What the store copies (`AsWfStore.resolveFieldPrimitive`): a string, a number (a timestamp
  // is one) or a boolean, and one literal of them. It skips a union, of literals too.
  const type = resolvedType(field.getDefinition(), doc);
  if (type && isPrimitive(type)) {
    const { type: declared } = type.config;
    const baseType =
      typeof declared !== "object"
        ? declared
        : declared.kind === "final"
          ? declared.value
          : declared.kind;
    if (!COPY_PRIMITIVES.includes(baseType as CopyPrimitive)) {
      errors.push({
        message: `${ann} is not compatible with type "${baseType}" — only ${COPY_PRIMITIVES.join(" | ")} are supported (no arrays, objects, or decimal)`,
        severity: 1,
        range: token.range,
      });
    }
  } else if (type && !isConst(type)) {
    errors.push({
      message: `${ann}: field must be a primitive — got non-primitive type`,
      severity: 1,
      range: token.range,
    });
  }

  return errors;
};
