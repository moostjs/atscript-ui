/**
 * The JSON forms of WebAuthn Level 3: binary values are base64url. The browser converts them
 * itself where it can (`parse…OptionsFromJSON`, `toJSON`), else this does. What it does not know,
 * it hands on as it is.
 */

/** Takes padding (`=`) and plain base64 too. */
export function fromBase64Url(text: string): ArrayBuffer {
  const binary = atob(text.replaceAll("-", "+").replaceAll("_", "/").replace(/=+$/, ""));
  return Uint8Array.from(binary, (char) => char.charCodeAt(0)).buffer;
}

export function toBase64Url(value: BufferSource): string {
  const bytes = ArrayBuffer.isView(value)
    ? new Uint8Array(value.buffer, value.byteOffset, value.byteLength)
    : new Uint8Array(value);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

const credentialOf = ({ id, ...rest }: PublicKeyCredentialDescriptorJSON) =>
  ({ ...rest, id: fromBase64Url(id) }) as PublicKeyCredentialDescriptor;

type Values = Record<string, unknown>;

/** Every text in `values` as bytes. */
const bytesIn = (values: Values): Values =>
  Object.fromEntries(
    Object.entries(values).map(([name, value]) => [
      name,
      typeof value === "string" ? fromBase64Url(value) : value,
    ]),
  );

/** The inputs of extensions. Two of them have binary values: `prf` and `largeBlob`. */
function extensionsOf(json: AuthenticationExtensionsClientInputsJSON) {
  const extensions: Values = { ...json };
  const { prf, largeBlob } = extensions as {
    prf?: { eval?: Values; evalByCredential?: Record<string, Values> };
    largeBlob?: Values;
  };
  if (prf) {
    const { eval: values, evalByCredential: byCredential } = prf;
    extensions.prf = {
      ...prf,
      ...(values && { eval: bytesIn(values) }),
      ...(byCredential && {
        evalByCredential: Object.fromEntries(
          Object.entries(byCredential).map(([id, each]) => [id, bytesIn(each)]),
        ),
      }),
    };
  }
  if (typeof largeBlob?.write === "string") {
    extensions.largeBlob = { ...largeBlob, write: fromBase64Url(largeBlob.write) };
  }
  return extensions as AuthenticationExtensionsClientInputs;
}

export function requestOptionsOf(
  json: PublicKeyCredentialRequestOptionsJSON,
): PublicKeyCredentialRequestOptions {
  if (typeof PublicKeyCredential.parseRequestOptionsFromJSON === "function") {
    return PublicKeyCredential.parseRequestOptionsFromJSON(json);
  }
  const { challenge, allowCredentials, extensions, ...rest } = json;
  return {
    ...(rest as Omit<PublicKeyCredentialRequestOptions, "challenge">),
    challenge: fromBase64Url(challenge),
    ...(allowCredentials && { allowCredentials: allowCredentials.map(credentialOf) }),
    ...(extensions && { extensions: extensionsOf(extensions) }),
  };
}

export function creationOptionsOf(
  json: PublicKeyCredentialCreationOptionsJSON,
): PublicKeyCredentialCreationOptions {
  if (typeof PublicKeyCredential.parseCreationOptionsFromJSON === "function") {
    return PublicKeyCredential.parseCreationOptionsFromJSON(json);
  }
  const { challenge, user, excludeCredentials, extensions, ...rest } = json;
  return {
    ...(rest as Omit<PublicKeyCredentialCreationOptions, "challenge" | "user">),
    challenge: fromBase64Url(challenge),
    user: { ...user, id: fromBase64Url(user.id) },
    ...(excludeCredentials && { excludeCredentials: excludeCredentials.map(credentialOf) }),
    ...(extensions && { extensions: extensionsOf(extensions) }),
  };
}

const isBinary = (value: unknown): value is BufferSource =>
  value instanceof ArrayBuffer || ArrayBuffer.isView(value);

/** The results of the extensions, with their binary values as text. */
function withoutBinary(value: unknown): unknown {
  if (isBinary(value)) return toBase64Url(value);
  if (Array.isArray(value)) return value.map(withoutBinary);
  if (typeof value !== "object" || value === null) return value;
  return Object.fromEntries(Object.entries(value).map(([key, each]) => [key, withoutBinary(each)]));
}

/** What the browser answered, as the text of its JSON. */
export function answerText(credential: PublicKeyCredential): string {
  let json: unknown;
  try {
    // The credential of a password manager may be an object of its own, on which this throws.
    json = credential.toJSON?.();
  } catch {}
  return JSON.stringify(json ?? answerOf(credential));
}

type AnyResponse = Pick<AuthenticatorResponse, "clientDataJSON"> &
  Partial<AuthenticatorAttestationResponse & AuthenticatorAssertionResponse>;

/** `undefined` values are left out of the text. */
function answerOf(credential: PublicKeyCredential): object {
  const response = credential.response as AnyResponse;
  const { attestationObject, authenticatorData, signature, userHandle } = response;
  const text = (value: BufferSource | null | undefined) => (value ? toBase64Url(value) : undefined);
  return {
    id: credential.id,
    rawId: toBase64Url(credential.rawId),
    type: credential.type,
    authenticatorAttachment: credential.authenticatorAttachment ?? undefined,
    clientExtensionResults: withoutBinary(credential.getClientExtensionResults?.() ?? {}),
    response: {
      clientDataJSON: toBase64Url(response.clientDataJSON),
      ...(attestationObject
        ? {
            attestationObject: toBase64Url(attestationObject),
            authenticatorData: text(response.getAuthenticatorData?.()),
            transports: response.getTransports?.() ?? [],
            publicKey: text(response.getPublicKey?.()),
            publicKeyAlgorithm: response.getPublicKeyAlgorithm?.(),
          }
        : {
            authenticatorData: text(authenticatorData),
            signature: text(signature),
            userHandle: text(userHandle),
          }),
    },
  };
}
