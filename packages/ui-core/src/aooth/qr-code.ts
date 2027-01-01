import type { UiT } from "@atscript/ui";
import { ref, watch, type Ref, type Unit } from "../reactivity";

/** What `qrcode` (an optional package the app installs) is used for. */
export interface QrRenderer {
  toString: (
    text: string,
    options: {
      type: "svg";
      margin: number;
      width: number;
      errorCorrectionLevel: "L" | "M" | "Q" | "H";
    },
  ) => Promise<string>;
}

export interface QrCodeOptions {
  /** The text to encode, such as an `otpauth://` URI. */
  uri: () => string | undefined;
  size: () => number;
  errorCorrection: () => "L" | "M" | "Q" | "H";
  /** `() => import("qrcode")`, in the package that declares it. */
  load: () => Promise<QrRenderer | { default: QrRenderer }>;
  t: UiT;
}

/** While started, it renders the current `uri`. */
export interface QrCode extends Unit {
  svg: Ref<string | undefined>;
  /** The `secret` of an `otpauth://` URI, to type in by hand. */
  secret: Ref<string | undefined>;
  error: Ref<string | undefined>;
}

/**
 * The light border that a scanner needs around a code, in modules. It belongs to the picture, white
 * as the rest of it: on a dark page a code without it cannot be told from what is around.
 */
const QUIET_ZONE = 4;

// Match the secret query param without constructing a URL — `otpauth://` URIs
// have historically tripped strict URL parsers across engines.
const SECRET_RE = /[?&]secret=([^&]+)/;
function extractSecret(value: string): string | undefined {
  const m = SECRET_RE.exec(value);
  return m ? decodeURIComponent(m[1]!) : undefined;
}

export function createQrCode(opts: QrCodeOptions): QrCode {
  const svg = ref<string>();
  const secret = ref<string>();
  const error = ref<string>();

  // A slow render that a later one (or the stop) overtook must not land.
  let renderToken = 0;

  function fail(message: string, ...logged: unknown[]) {
    svg.value = undefined;
    secret.value = undefined;
    error.value = message;
    console.error(...logged);
  }

  async function render(value: string | undefined): Promise<void> {
    const token = ++renderToken;
    error.value = undefined;
    if (!value) {
      svg.value = undefined;
      secret.value = undefined;
      return;
    }
    secret.value = extractSecret(value);
    let lib: QrRenderer;
    try {
      const mod = await opts.load();
      lib = "default" in mod && mod.default ? mod.default : (mod as QrRenderer);
    } catch (err) {
      if (token !== renderToken) return;
      fail(
        "Install the optional 'qrcode' dependency to render QR codes.",
        "[atscript-ui] AsQrCode: qrcode peer dependency is not installed",
        err,
      );
      return;
    }
    try {
      const out = await lib.toString(value, {
        type: "svg",
        margin: QUIET_ZONE,
        width: opts.size(),
        errorCorrectionLevel: opts.errorCorrection(),
      });
      if (token === renderToken) svg.value = out;
    } catch (err) {
      if (token !== renderToken) return;
      fail(opts.t("UI_AOOTH_QR_FAILED"), "[atscript-ui] AsQrCode: failed to render QR code", err);
    }
  }

  return {
    svg,
    secret,
    error,
    start() {
      const stop = watch(opts.uri, render, { immediate: true });
      return () => {
        renderToken++;
        stop();
      };
    },
  };
}
