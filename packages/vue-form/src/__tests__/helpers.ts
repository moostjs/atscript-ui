import type { TAtscriptAnnotatedType } from "@atscript/typescript/utils";
import { defineAnnotatedType } from "@atscript/typescript/utils";
import {
  createFormDef,
  createFormData,
  type CreateFormDefOptions,
  type TOptionalMode,
} from "@atscript/ui";
import { mount, type DOMWrapper, type VueWrapper } from "@vue/test-utils";
import { defineComponent, h, markRaw, nextTick, reactive, type VNode } from "vue";
import AsForm from "../components/as-form.vue";
import { createDefaultTypes } from "../composables/create-default-types";

// ── Type builders (for tests that need inline types) ─────────

function annotate(h: ReturnType<typeof defineAnnotatedType>, meta?: Record<string, unknown>) {
  if (meta) {
    for (const [k, v] of Object.entries(meta)) h.annotate(k as keyof AtscriptMetadata, v as never);
  }
}

export function stringProp(meta?: Record<string, unknown>) {
  const h = defineAnnotatedType().designType("string");
  annotate(h, meta);
  return h.$type;
}

export function numberProp(meta?: Record<string, unknown>) {
  const h = defineAnnotatedType().designType("number");
  annotate(h, meta);
  return h.$type;
}

export function phantomProp(meta?: Record<string, unknown>) {
  const h = defineAnnotatedType().designType("phantom");
  annotate(h, meta);
  return h.$type;
}

export function objectType(
  props: Record<string, TAtscriptAnnotatedType>,
  meta?: Record<string, unknown>,
) {
  const h = defineAnnotatedType("object");
  for (const [name, prop] of Object.entries(props)) h.prop(name, prop);
  annotate(h, meta);
  return h.$type;
}

export function arrayType(itemType: TAtscriptAnnotatedType, meta?: Record<string, unknown>) {
  const h = defineAnnotatedType("array").of(itemType);
  annotate(h, meta);
  return h.$type;
}

export function tupleType(
  items: TAtscriptAnnotatedType[],
  meta?: Record<string, unknown>,
  optional = false,
) {
  const h = defineAnnotatedType("tuple").optional(optional);
  for (const item of items) h.item(item);
  annotate(h, meta);
  return h.$type;
}

export function unionType(items: TAtscriptAnnotatedType[], meta?: Record<string, unknown>) {
  const h = defineAnnotatedType("union");
  for (const item of items) h.item(item);
  annotate(h, meta);
  return h.$type;
}

export const threeFields = () =>
  objectType({ first: stringProp(), second: stringProp(), third: stringProp() });

/** A field component rendering a control out of the tab order (`"out-of-tab-order"` in the focus specs). */
export const OutOfTabOrder = defineComponent({
  setup: () => () => h("input", { name: "skipped", tabindex: "-1" }),
});

// ── Mount helper ────────────────────────────────────────────

export function mountForm(
  type: TAtscriptAnnotatedType,
  opts?: {
    formContext?: Record<string, unknown>;
    components?: Record<string, unknown>;
    types?: Record<string, unknown>;
    errors?: Record<string, string>;
    initialValue?: unknown;
    trackChanges?: boolean;
    /** Options for `createFormDef` (e.g. `mode: "edit"`). */
    defOptions?: CreateFormDefOptions;
    /** Render probe content into the `form.before` slot (inside AsForm providers; gets the slot props). */
    slot?: (slotProps: any) => VNode | VNode[];
    /** Mount into the document (focus / `document.activeElement` need it). */
    attachTo?: Element;
    /** `<AsForm optional-mode>` — `"technical"` pins the tri-state. */
    optionalMode?: TOptionalMode;
  },
) {
  const def = createFormDef(type, opts?.defOptions);
  const formData = reactive(
    opts?.initialValue !== undefined ? { value: opts.initialValue } : createFormData(type),
  ) as { value: Record<string, any> };
  const types = (opts?.types ?? createDefaultTypes()) as any;

  const wrapper = mount(AsForm as any, {
    props: {
      def,
      formData,
      types,
      formContext: opts?.formContext,
      components: opts?.components,
      errors: opts?.errors,
      trackChanges: opts?.trackChanges,
      optionalMode: opts?.optionalMode,
    },
    slots: opts?.slot ? { "form.before": opts.slot } : undefined,
    attachTo: opts?.attachTo,
  });

  return { wrapper, def, formData };
}

// ── In-form probe mount ─────────────────────────────────────

/**
 * Mount `<AsForm>` with probe content in the `form.before` slot — a descendant
 * of AsForm's providers, so composables called inside it resolve the form
 * context (state, root data, path prefix). Exercises container-renderer
 * composables outside an AsField.
 */
export function mountFormWithProbe(
  type: TAtscriptAnnotatedType,
  slot: () => VNode | VNode[],
  opts?: {
    formContext?: Record<string, unknown>;
    initialValue?: unknown;
    optionalMode?: TOptionalMode;
  },
) {
  return mountForm(type, { ...opts, slot });
}

/** A control that renders nothing and records the props AsField hands it, by field name. */
export function recorder(seen: Record<string, Record<string, unknown>>) {
  return markRaw(
    defineComponent({
      inheritAttrs: false,
      setup(_, { attrs }) {
        return () => {
          seen[attrs.name as string] = { ...attrs };
          return h("i");
        };
      },
    }),
  );
}

// ── DOM lookups ─────────────────────────────────────────────

/** The field (`.as-default-field`) whose label reads `label` — a required `*` aside. */
export function fieldOf(wrapper: VueWrapper, label: string): DOMWrapper<Element> {
  const field = wrapper.findAll(".as-default-field").find((f) => {
    const own = f.find(".as-field-label");
    return own.exists() && own.text().replace(/\s*\*$/, "") === label;
  });
  if (!field) throw new Error(`no field labelled ${label}`);
  return field;
}

/** The section (`<details>`) of the object / array / tuple titled `title`. */
export function sectionOf(wrapper: VueWrapper, title: string): DOMWrapper<Element> {
  const section = wrapper
    .findAll("details")
    .find((d) => d.find(".as-collapsible-title, .as-collapsible-title-nested").text() === title);
  if (!section) throw new Error(`no section titled ${title}`);
  return section;
}

/** Switch the union `wrapper` shows to the variant labelled `label` through its picker. */
export async function pickVariant(wrapper: Pick<VueWrapper, "find" | "findAll">, label: string) {
  await wrapper.find(".as-variant-trigger").trigger("click");
  await nextTick();
  const item = wrapper.findAll(".as-dropdown-item").find((b) => b.text().includes(label));
  await item!.trigger("click");
  await nextTick();
}
