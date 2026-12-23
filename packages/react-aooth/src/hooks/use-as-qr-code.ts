import { createQrCode, type QrCodeOptions } from "@atscript/ui-core/aooth";
import { computed } from "@atscript/ui-core/reactivity";
import { useAsUnitTexts, useTracked, useUnit } from "@atscript/react-form";

export interface UseAsQrCodeOptions {
  /** The text to encode, such as an `otpauth://` URI. */
  uri: string | undefined;
  /** Its width in pixels. Default 192. */
  size?: number;
  /** Default `"M"`. */
  errorCorrection?: ReturnType<QrCodeOptions["errorCorrection"]>;
}

export interface UseAsQrCodeReturn {
  /** The `<svg>` as text; `undefined` until it is there. */
  svg: string | undefined;
  /** The `secret` of an `otpauth://` URI, to type in by hand. */
  secret: string | undefined;
  error: string | undefined;
}

// Only when a code shows; and outside the hook, as the React Compiler takes no `import()`.
const load = () => import("qrcode");

/** A text as a QR code. Needs the optional package `qrcode`, which is loaded when the first one shows. */
export function useAsQrCode(options: UseAsQrCodeOptions): UseAsQrCodeReturn {
  const { t } = useAsUnitTexts();
  const create = (live: UseAsQrCodeOptions) => {
    const unit = createQrCode({
      uri: () => live.uri,
      size: () => live.size ?? 192,
      errorCorrection: () => live.errorCorrection ?? "M",
      load,
      t,
    });
    const { svg, secret, error } = unit;
    const shown = computed(() => ({ svg: svg.value, secret: secret.value, error: error.value }));
    return { ...unit, shown };
  };
  return useTracked(useUnit(create, options, [t]).shown);
}
