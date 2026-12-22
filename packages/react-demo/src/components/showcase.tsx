import type { ReactNode } from "react";
import type { TAtscriptAnnotatedType } from "@atscript/typescript/utils";
import {
  AsForm,
  createDefaultTypes,
  useAsForm,
  useAsFormDef,
  type TOptionalMode,
} from "@atscript/react-form";
import { DemoPage, FormPreview } from "./demo-page";

export const types = createDefaultTypes();

/** A page with one form with our components, and its data. */
export function Showcase({
  type,
  name,
  title,
  lead,
  form: { testId = `${name}-form`, ...options } = {},
}: {
  type: TAtscriptAnnotatedType;
  /** What its test ids start with. */
  name: string;
  title: string;
  lead: ReactNode;
  form?: { testId?: string; hideRootTitle?: boolean; optionalMode?: TOptionalMode };
}) {
  const { hideRootTitle = true, optionalMode } = options;
  const { def, formData } = useAsFormDef(type);
  const form = useAsForm({
    def,
    formData,
    optionalMode,
    firstValidation: "on-submit",
    onSubmit: (data) => console.log(`${title} submitted:`, data),
  });
  return (
    <DemoPage title={title} lead={lead}>
      <AsForm form={form} types={types} hideRootTitle={hideRootTitle} data-testid={testId} />
      <FormPreview form={form} testId={`${name}-preview`} />
    </DemoPage>
  );
}

/** `?mode=business` shows optional fields as plain inputs, the page itself with "Not set". */
export const modeOf = (search: string): TOptionalMode =>
  new URLSearchParams(search).get("mode") === "business" ? "business" : "technical";
