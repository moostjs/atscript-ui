/**
 * The optional package `qrcode`, loaded when the first code shows. In a `try`: there bundlers take
 * an awaited import they cannot resolve, so an app without the package, and without a code, still builds.
 */
export async function loadQrCode() {
  try {
    return await import("qrcode");
  } catch (cause) {
    throw new Error('The package "qrcode" is not installed.', { cause });
  }
}
