import type { TAtscriptAnnotatedType } from "@atscript/typescript/utils";
import type { CreateFormDefOptions } from "@atscript/ui";
import { installDynamicResolver } from "@atscript/ui-fns";
import { reactive } from "@atscript/ui-core/reactivity";
import { AsForm, createAsFormDef, createDefaultTypes, type UseAsFormOptions } from "../index";
import { render } from "./helpers";

installDynamicResolver();

export const types = createDefaultTypes();

type Options = Partial<Omit<UseAsFormOptions<any>, "formData" | "def">>;

/** Renders `<AsForm>` of a type; `data` is what the form holds, as it changes. */
export async function renderForm(
  type: TAtscriptAnnotatedType,
  value?: Record<string, unknown>,
  options: Options = {},
  defOptions?: CreateFormDefOptions,
) {
  const { def, formData } = createAsFormDef(type, undefined, defOptions);
  if (value) Object.assign(formData.value as object, value);
  const page = (more: Options = {}) => (
    <AsForm
      def={def}
      formData={formData as { value: unknown }}
      types={types}
      {...options}
      {...more}
    />
  );
  const rendered = await render(page());
  return {
    ...rendered,
    form: rendered.container.querySelector("form")!,
    /** As the form sees it: what is set here shows. */
    data: (reactive(formData) as { value: any }).value,
    set: (more: Options) => rendered.rerender(page(more)),
  };
}

export async function submit(form: HTMLFormElement) {
  form.requestSubmit();
  await new Promise((resolve) => setTimeout(resolve, 0));
}
