import { useRef } from "react";
import { expect, it, vi } from "vitest";
import {
  AsFormRoot,
  fieldOf,
  useAsField,
  useAsForm,
  useAsFormDef,
  useAsTextInput,
  type FormFieldDef,
} from "../index";
import { TwoFieldsForm } from "./fixtures/forms.as";
import { button, click, input, render, settle } from "./helpers";

function Text({ field }: { field: FormFieldDef<string> }) {
  const { value, onChange, onBlur, error } = useAsField(field);
  const { inputProps } = useAsTextInput(value, onChange);
  return <input {...inputProps} onBlur={onBlur} aria-invalid={!!error || undefined} />;
}

/** The lines of docs/forms/own-ui-react.md, as they stand there. */
function Page({ save }: { save: (data: TwoFieldsForm) => void }) {
  const { def, formData } = useAsFormDef(TwoFieldsForm);
  const root = useRef<HTMLDivElement>(null);
  const form = useAsForm({ def, formData, onSubmit: save, onError: focusFirstError });

  function focusFirstError() {
    // the errors are on the page in the next frame
    requestAnimationFrame(() => {
      root.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
    });
  }

  return (
    <AsFormRoot form={form}>
      <form {...form.formProps}>
        <div ref={root}>
          <Text field={fieldOf(def, "second")} />
          <Text field={fieldOf(def, "first")} />
        </div>
        <button type="submit">Save</button>
      </form>
    </AsFormRoot>
  );
}

it("a submit with errors puts the focus on the first one, with the lines of the docs", async () => {
  const save = vi.fn();
  const { container } = await render(<Page save={save} />);
  const [, first] = container.querySelectorAll("input");
  await click(button(container, "Save"));
  await new Promise((resolve) => requestAnimationFrame(resolve));
  expect(document.activeElement).toBe(first);
  input(first!, "a");
  await settle();
  await click(button(container, "Save"));
  expect(save).toHaveBeenCalledTimes(1);
});
