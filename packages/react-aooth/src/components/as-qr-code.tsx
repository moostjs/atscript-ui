import { AsFieldShell, type TAsComponentProps } from "@atscript/react-form";
import { useAsQrCode, type UseAsQrCodeOptions } from "../hooks";

export interface AsQrCodeProps
  extends TAsComponentProps<string>, Pick<UseAsQrCodeOptions, "size" | "errorCorrection"> {
  /** Shows the `secret` of an `otpauth://` URI below the code. Default `true`. */
  manualSecret?: boolean | undefined;
}

/** The field's text as a QR code. Needs the optional package `qrcode`. */
export function AsQrCode(props: AsQrCodeProps) {
  const { value: uri, size, errorCorrection, manualSecret = true } = props;
  const { svg, secret, error } = useAsQrCode({ uri, size, errorCorrection });
  return (
    <AsFieldShell {...props} fieldClass="as-qr-code" error={error}>
      {uri && (
        <div className="as-qr-code-stack">
          {svg && <div className="as-qr-code-svg" dangerouslySetInnerHTML={{ __html: svg }} />}
          {manualSecret && secret && <div className="as-qr-code-secret">{secret}</div>}
        </div>
      )}
    </AsFieldShell>
  );
}
