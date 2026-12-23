import { useState, type ReactNode } from "react";
import { computed } from "@atscript/ui-core/reactivity";
import {
  FormContext,
  PositionContext,
  ROOT_POSITION,
  type FormContextValue,
} from "../hooks/context";
import { useFilledBefore } from "../hooks/filled-before";
import { coreOf, type AsFormHandle, type AsFormState } from "../hooks/form-handle";
import { useAsFormState } from "../hooks/use-as-form";
import { Start, useLive } from "../hooks/use-tracked";
import type { AsFieldComponents, AsTypeComponents } from "./types";

export interface AsFormRootProps<TFormData = unknown, TFormContext = unknown> {
  /** The form, from `useAsForm`. */
  form: AsFormHandle<TFormData, TFormContext>;
  /** The components `<AsField>` renders, by field type. Left out by a form without `<AsField>`. */
  types?: AsTypeComponents | undefined;
  /** Components by the name `@ui.form.component` gives. */
  components?: AsFieldComponents | undefined;
  /** Leaves out the form's title, where the page around it already shows it. */
  hideRootTitle?: boolean | undefined;
  /** The form's fields; or a function that gets what the form shows (`useAsFormState`). */
  children?: ReactNode | ((state: AsFormState<TFormData, TFormContext>) => ReactNode) | undefined;
}

/**
 * A form without any markup of its own: runs `form` while it is on the page, before its fields,
 * and hands it to the hooks and fields inside. `<AsForm>` is this one with our markup.
 */
export function AsFormRoot<TFormData = unknown, TFormContext = unknown>(
  props: AsFormRootProps<TFormData, TFormContext>,
) {
  // Another form is another tree: nothing inside keeps a part of the old one.
  return <Root key={coreOf(props.form).id} {...(props as unknown as AsFormRootProps)} />;
}

function Root({
  form: handle,
  types,
  components,
  hideRootTitle = false,
  children,
}: AsFormRootProps) {
  const live = useLive({ types, components });
  const [context] = useState((): FormContextValue => {
    const { form, clientFactory } = coreOf(handle);
    return {
      form,
      handle,
      clientFactory,
      types: computed(() => live.types ?? {}),
      components: computed(() => live.components),
      hideRootTitle,
    };
  });
  useFilledBefore(coreOf(handle).element);
  return (
    <FormContext value={context}>
      <PositionContext value={ROOT_POSITION}>
        <Start unit={coreOf(handle).unit} />
        {typeof children === "function" ? <WithState render={children} /> : children}
      </PositionContext>
    </FormContext>
  );
}

function WithState({ render }: { render: (state: AsFormState) => ReactNode }) {
  return render(useAsFormState());
}
