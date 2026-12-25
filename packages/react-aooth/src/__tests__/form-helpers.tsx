import type { ReactNode } from "react";
import type { TAtscriptAnnotatedType } from "@atscript/typescript/utils";
import {
  AsForm,
  AsLocaleProvider,
  createAsFormDef,
  createDefaultTypes,
  type AsLocaleProviderProps,
  type AsFieldComponent,
  type UseAsFormOptions,
} from "@atscript/react-form";
import { reactive } from "@atscript/ui-core/reactivity";
import { render } from "../../../react-form/src/__tests__/helpers";

const types = createDefaultTypes();

type Options = Partial<Omit<UseAsFormOptions<any>, "formData" | "def">> & {
  locale?: Omit<AsLocaleProviderProps, "children">;
};

/** Renders a form with `component` for the fields that name it. */
export async function renderForm(
  type: TAtscriptAnnotatedType,
  component: AsFieldComponent<never>,
  { value, ...options }: Options & { value?: object } = {},
) {
  const { def, formData } = createAsFormDef(type);
  if (value) Object.assign(formData.value as object, value);
  const page = ({ locale, ...props }: Options): ReactNode => (
    <AsLocaleProvider {...locale}>
      <AsForm
        def={def}
        formData={formData as { value: unknown }}
        types={types}
        components={{
          consents: component,
          providers: component,
          text: component,
          passkey: component,
        }}
        {...props}
      />
    </AsLocaleProvider>
  );
  const rendered = await render(page(options));
  return {
    ...rendered,
    form: rendered.container.querySelector("form")!,
    data: (reactive(formData) as { value: any }).value,
    set: (more: Options) => rendered.rerender(page({ ...options, ...more })),
  };
}
