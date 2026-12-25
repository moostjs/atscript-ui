import { afterEach, describe, expect, it, vi } from "vitest";
import {
  answerText,
  creationOptionsOf,
  fromBase64Url,
  requestOptionsOf,
  toBase64Url,
} from "./webauthn-json";

const hex = (text: string) =>
  Uint8Array.from(text.match(/../g) ?? [], (byte) => parseInt(byte, 16));
const bytes = (...values: number[]) => new Uint8Array(values).buffer;
const text = (value: BufferSource) => new TextDecoder().decode(value);
const ascii = (value: string) => new TextEncoder().encode(value).buffer as ArrayBuffer;

/** WebAuthn Level 3, 16.1.1 "ES256 Credential with No Attestation". */
const W3C = {
  challenge: "00c30fb78531c464d2b6771dab8d7b603c01162f2fa486bea70f283ae556e130",
  // As it stands in the vector's `clientDataJSON`.
  challengeText: "AMMPt4UxxGTStncdq417YDwBFi8vpIa-pw8oOuVW4TA",
};

afterEach(() => vi.unstubAllGlobals());
const browser = (statics: object = {}) =>
  vi.stubGlobal("PublicKeyCredential", Object.assign(class {}, statics));

describe("base64url", () => {
  // RFC 4648, section 10, and the two characters that differ from base64.
  it.each([
    ["", ""],
    ["f", "Zg"],
    ["fo", "Zm8"],
    ["foo", "Zm9v"],
    ["foob", "Zm9vYg"],
    ["fooba", "Zm9vYmE"],
    ["foobar", "Zm9vYmFy"],
  ])("%j is %j, with or without padding", (plain, encoded) => {
    expect(toBase64Url(ascii(plain))).toBe(encoded);
    expect(text(fromBase64Url(encoded))).toBe(plain);
    expect(text(fromBase64Url(encoded.padEnd(Math.ceil(encoded.length / 4) * 4, "=")))).toBe(plain);
  });

  it("has - and _ for + and /, and reads both", () => {
    expect(toBase64Url(bytes(0xfb, 0xff, 0xbf))).toBe("-_-_");
    expect(toBase64Url(fromBase64Url("+/+/"))).toBe("-_-_");
  });

  it("the vector of the standard", () => {
    expect(toBase64Url(hex(W3C.challenge))).toBe(W3C.challengeText);
    expect(new Uint8Array(fromBase64Url(W3C.challengeText))).toEqual(hex(W3C.challenge));
  });

  it("a view is its own part of the buffer; a long value", () => {
    expect(toBase64Url(new Uint8Array(bytes(1, 2, 3, 4, 5), 1, 3))).toBe("AgME");
    const long = new Uint8Array(200_000).fill(7);
    expect(fromBase64Url(toBase64Url(long)).byteLength).toBe(200_000);
  });

  it("refuses what is none", () => {
    expect(() => fromBase64Url("a*b")).toThrow();
  });
});

describe("the options", () => {
  it("to sign in: the binary fields, all others as they are", () => {
    browser();
    const options = requestOptionsOf({
      challenge: W3C.challengeText,
      timeout: 3_600_000,
      rpId: "shop.example",
      allowCredentials: [
        { type: "public-key", id: "AQI", transports: ["internal", "hybrid"] },
        { type: "public-key", id: "Aw" },
      ],
      userVerification: "required",
      hints: ["client-device"],
      extensions: {
        appid: "https://shop.example",
        prf: { eval: { first: "AQ" }, evalByCredential: { AQI: { first: "Ag", second: "Aw" } } },
        largeBlob: { read: true },
        later: { some: "text" },
      },
      later: "kept",
    } as never);
    expect(options).toEqual({
      challenge: hex(W3C.challenge).buffer,
      timeout: 3_600_000,
      rpId: "shop.example",
      allowCredentials: [
        { type: "public-key", id: bytes(1, 2), transports: ["internal", "hybrid"] },
        { type: "public-key", id: bytes(3) },
      ],
      userVerification: "required",
      hints: ["client-device"],
      extensions: {
        appid: "https://shop.example",
        prf: {
          eval: { first: bytes(1) },
          evalByCredential: { AQI: { first: bytes(2), second: bytes(3) } },
        },
        largeBlob: { read: true },
        later: { some: "text" },
      },
      later: "kept",
    });
  });

  it("to add one", () => {
    browser();
    const rest = {
      rp: { id: "shop.example", name: "Shop" },
      pubKeyCredParams: [{ type: "public-key" as const, alg: -7 }],
      timeout: 600_000,
      authenticatorSelection: {
        residentKey: "required",
        requireResidentKey: true,
        userVerification: "required",
      },
      attestation: "none",
      attestationFormats: ["packed"],
    };
    const options = creationOptionsOf({
      ...rest,
      challenge: "AQ==",
      user: { id: "AgM", name: "ann", displayName: "Ann" },
      excludeCredentials: [{ type: "public-key", id: "BA" }],
      extensions: { credProps: true, largeBlob: { write: "BQ" } },
    } as never);
    expect(options).toEqual({
      ...rest,
      challenge: bytes(1),
      user: { id: bytes(2, 3), name: "ann", displayName: "Ann" },
      excludeCredentials: [{ type: "public-key", id: bytes(4) }],
      extensions: { credProps: true, largeBlob: { write: bytes(5) } },
    });
  });

  it("without the fields that may be missing, none is added", () => {
    browser();
    expect(requestOptionsOf({ challenge: "AQ" })).toEqual({ challenge: bytes(1) });
  });

  it("the browser's own functions come first, and get the options as they are", () => {
    const json = { challenge: "AQ" };
    const parse = vi.fn(function (this: unknown, _json: unknown) {
      return { by: this === PublicKeyCredential };
    });
    browser({ parseRequestOptionsFromJSON: parse, parseCreationOptionsFromJSON: parse });
    expect(requestOptionsOf(json)).toEqual({ by: true });
    expect(creationOptionsOf(json as never)).toEqual({ by: true });
    expect(parse.mock.calls).toEqual([[json], [json]]);
    expect(parse.mock.calls[0]![0]).toBe(json);
  });
});

describe("the answer", () => {
  const base = {
    id: "AQI",
    rawId: bytes(1, 2),
    type: "public-key",
    authenticatorAttachment: "platform",
    getClientExtensionResults: () => ({
      credProps: { rk: true },
      prf: { results: { first: bytes(9) } },
    }),
  };
  const extensions = { credProps: { rk: true }, prf: { results: { first: "CQ" } } };
  const signedIn = {
    ...base,
    response: {
      clientDataJSON: ascii('{"a":1}'),
      authenticatorData: bytes(3),
      signature: bytes(4),
      userHandle: bytes(5),
    },
  };
  const parsed = (credential: object) =>
    JSON.parse(answerText(credential as PublicKeyCredential)) as { response: object };

  it("of the browser itself, where it has one", () => {
    expect(parsed({ ...signedIn, toJSON: () => ({ id: "own" }) })).toEqual({ id: "own" });
  });

  it("to a sign-in", () => {
    expect(parsed(signedIn)).toEqual({
      id: "AQI",
      rawId: "AQI",
      type: "public-key",
      authenticatorAttachment: "platform",
      clientExtensionResults: extensions,
      response: {
        clientDataJSON: "eyJhIjoxfQ",
        authenticatorData: "Aw",
        signature: "BA",
        userHandle: "BQ",
      },
    });
  });

  it("without a user, and with a `toJSON` that throws", () => {
    const response = { ...signedIn.response, userHandle: null };
    const toJSON = () => {
      throw new TypeError("Illegal invocation");
    };
    expect(parsed({ ...signedIn, response, toJSON }).response).not.toHaveProperty("userHandle");
  });

  it("to a new passkey", () => {
    const response = {
      clientDataJSON: ascii("{}"),
      attestationObject: bytes(6),
      getAuthenticatorData: () => bytes(7),
      getTransports: () => ["internal"],
      getPublicKey: () => null,
      getPublicKeyAlgorithm: () => -7,
    };
    expect(parsed({ ...base, response }).response).toEqual({
      clientDataJSON: "e30",
      attestationObject: "Bg",
      authenticatorData: "Bw",
      transports: ["internal"],
      publicKeyAlgorithm: -7,
    });
  });

  it("to a new passkey, of a browser that has little more than the answer", () => {
    const { getClientExtensionResults: _, authenticatorAttachment: __, ...old } = base;
    const response = { clientDataJSON: ascii("{}"), attestationObject: bytes(6) };
    expect(parsed({ ...old, response })).toEqual({
      id: "AQI",
      rawId: "AQI",
      type: "public-key",
      clientExtensionResults: {},
      response: { clientDataJSON: "e30", attestationObject: "Bg", transports: [] },
    });
  });
});
