import { useRef, useState } from "react";
import { ignoreHeldEnter } from "@atscript/react-form";
import { AsRef, type AsRefProps } from "@atscript/react-form/as-ref";
import { useAsLocale } from "@atscript/react-form/locale";
import { lazyPart } from "../internal/lazy-part";

const Dialog = lazyPart(async () => (await import("./as-value-help-dialog")).AsValueHelpDialog);

export type AsRefPickerProps = Omit<AsRefProps, "renderTrailing" | "renderListEnd">;

/**
 * The reference field with a dialog to pick from: a button next to the input, and "See all" below
 * the list. For the `types` of a form: `{ ...createDefaultTypes(), ref: AsRefPicker }`.
 */
export function AsRefPicker(props: AsRefPickerProps) {
  const { valueHelp, disabled, readonly, label, name } = props;
  const { t } = useAsLocale();
  // `search`: what was typed when it was opened. It stays while the dialog fades out.
  const [dialog, setDialog] = useState<{ open: boolean; search: string }>();
  // "See all" is gone with its list; the button stays and gets the focus back itself.
  const focusInput = useRef<(() => void) | undefined>(undefined);
  if (!valueHelp || disabled || readonly) return <AsRef {...props} />;
  const field = label ?? name;
  const title = t("UI_FORM_BROWSE", { field: field ?? "" });
  return (
    <AsRef
      {...props}
      renderTrailing={({ searchText, selectItem, scope, clientFactory, close }) => (
        <>
          <button
            type="button"
            className="as-ref-picker-browse"
            aria-label={title}
            title={title}
            onKeyDown={(event) => ignoreHeldEnter(event.nativeEvent)}
            onClick={() => {
              close();
              focusInput.current = undefined;
              setDialog({ open: true, search: searchText });
            }}
          >
            <span className="i-as-value-help" aria-hidden="true" />
          </button>
          {dialog && (
            <Dialog
              info={valueHelp}
              onFailed={(error) => {
                setDialog(undefined);
                console.error("[atscript-ui] The dialog of a picker could not be loaded.", error);
              }}
              open={dialog.open}
              onOpenChange={(open) => setDialog({ ...dialog, open })}
              onPick={selectItem}
              scope={scope}
              search={dialog.search}
              title={field}
              clientFactory={clientFactory}
              onCloseAutoFocus={(event) => {
                if (!focusInput.current) return;
                event.preventDefault();
                focusInput.current();
              }}
            />
          )}
        </>
      )}
      renderListEnd={({ searchText, close, focus }) => (
        <button
          type="button"
          className="as-ref-picker-see-all"
          onClick={() => {
            close();
            focusInput.current = focus;
            setDialog({ open: true, search: searchText });
          }}
        >
          {t("UI_FORM_SEE_ALL")}
        </button>
      )}
    />
  );
}
