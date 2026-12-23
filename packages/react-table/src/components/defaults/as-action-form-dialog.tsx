import { useEffect, useId, useMemo, useRef } from "react";
import { Dialog } from "radix-ui";
import { focusFirstField } from "@atscript/ui-core/form";
import { AsForm, createDefaultTypes } from "@atscript/react-form";
import { useAsLocale } from "@atscript/react-form/locale";
import { cx } from "../../class-names";
import {
  useAsActionForm,
  useAsChipRow,
  useAsTableMaps,
  type UseAsActionFormReturn,
} from "../../hooks";
import { AsDialog, CloseButton } from "../internal/as-dialog";

type ActionForm = NonNullable<UseAsActionFormReturn["form"]>;

const SCOPES: Readonly<Record<string, string>> = {
  good: "as-action-form-submit-good",
  warn: "as-action-form-submit-warn",
  error: "as-action-form-submit-error",
  primary: "as-action-form-submit-primary",
  secondary: "as-action-form-submit-secondary",
  neutral: "as-action-form-submit-neutral",
};

/** The form of an action that needs input, before it runs. */
export function AsActionFormDialog() {
  const { form, isOpen, submit, dismiss, release } = useAsActionForm();
  return (
    <AsDialog
      open={isOpen}
      onClose={dismiss}
      onLeft={release}
      onOpenAutoFocus={focusFirstField}
      overlayClassName="as-action-form-overlay"
      className="as-action-form-content"
    >
      {form && <Content form={form} onSubmit={submit} onCancel={dismiss} />}
    </AsDialog>
  );
}

interface ContentProps {
  form: ActionForm;
  onSubmit: (input: unknown) => void;
  onCancel: () => void;
}

function Content({ form, onSubmit, onCancel }: ContentProps) {
  const { t } = useAsLocale();
  const formId = `as-action-form-${useId()}`;
  const { formTypes, formComponents } = useAsTableMaps();
  const types = useMemo(() => formTypes ?? createDefaultTypes(), [formTypes]);
  const { description } = form.request.action;
  // The form may arrive after the dialog has opened.
  const header = useRef<HTMLElement>(null);
  useEffect(() => {
    if (form.def) focusFirstField(header.current?.parentElement);
  }, [form.def]);
  return (
    <>
      <header ref={header} className="as-action-form-header">
        <Dialog.Title className="as-action-form-title">{form.title}</Dialog.Title>
        <Targets texts={form.identifierTexts} />
        <CloseButton className="as-action-form-close" />
      </header>
      <div className="as-action-form-body">
        <Dialog.Description className={description ? "as-action-form-description" : "as-sr-only"}>
          {description || t("UI_ACTION_PROVIDE_INPUT", { action: form.title })}
        </Dialog.Description>
        {form.loading ? (
          <p className="as-action-form-status">{t("UI_ACTION_LOADING_FORM")}</p>
        ) : form.error ? (
          <p className="as-action-form-error">{form.error}</p>
        ) : (
          form.def &&
          form.formData && (
            <AsForm
              id={formId}
              def={form.def}
              formData={form.formData}
              errors={form.errors}
              loading={form.busy}
              types={types}
              components={formComponents}
              hideRootTitle
              hideSubmit
              onSubmit={onSubmit}
            />
          )
        )}
      </div>
      {form.def && (
        <footer className="as-action-form-footer">
          <button type="button" className="as-action-form-cancel" onClick={onCancel}>
            {t("UI_CANCEL")}
          </button>
          <button
            type="submit"
            form={formId}
            className={cx("as-action-form-submit", form.scope && SCOPES[form.scope])}
            disabled={form.busy}
          >
            {form.submitText}
          </button>
        </footer>
      )}
    </>
  );
}

/** The rows the action is for, as many as fit on a line. */
function Targets({ texts }: { texts: readonly string[] }) {
  const { t } = useAsLocale();
  const { rowRef, measureRef, visible, hiddenCount, measured } = useAsChipRow(texts);
  return (
    <>
      <div ref={rowRef} className="as-action-form-ids">
        {visible.map((text, index) => (
          <span key={index} className="as-action-form-id">
            {text}
          </span>
        ))}
        {hiddenCount > 0 && (
          <span className="as-action-form-id-more">
            {t("UI_ACTION_MORE_IDS", { count: hiddenCount })}
          </span>
        )}
      </div>
      {measured.length > 1 && (
        <div ref={measureRef} className="as-action-form-ids-measure" aria-hidden="true">
          {measured.map((text, index) => (
            <span key={index} data-id-chip="" className="as-action-form-id">
              {text}
            </span>
          ))}
          <span data-id-more="" className="as-action-form-id-more">
            {t("UI_ACTION_MORE_IDS", { count: texts.length })}
          </span>
        </div>
      )}
    </>
  );
}
