import { vi } from "vitest";
import type { AsPasskeyRequest } from "../aooth/types";

/** One call to the browser: as open as the dialog, or the autofill, that it stands for. */
export interface PasskeyCall {
  kind: "get" | "create";
  publicKey: Record<string, unknown>;
  mediation: string | undefined;
  signal: AbortSignal;
  isOpen: boolean;
  answer: (credential?: unknown) => Promise<void>;
  fail: (name: string) => Promise<void>;
}

export const pause = (ms = 5) => new Promise<void>((done) => setTimeout(done, ms));

/** The JSON that {@link credential} gives. */
export const ANSWER = JSON.stringify({ id: "AQID", type: "public-key" });
export const credential = () => ({ toJSON: () => JSON.parse(ANSWER) as unknown });

export const loginRequest = (challenge = "AAAA") =>
  ({
    kind: "login",
    options: {
      challenge,
      rpId: "shop.example",
      allowCredentials: [],
      userVerification: "required",
    },
  }) satisfies AsPasskeyRequest;

export const addRequest = (challenge = "AAAA") =>
  ({
    kind: "add",
    options: {
      challenge,
      rp: { id: "shop.example", name: "Shop" },
      user: { id: "AQID", name: "ann", displayName: "Ann" },
      pubKeyCredParams: [{ type: "public-key", alg: -7 }],
    },
  }) satisfies AsPasskeyRequest;

/**
 * A browser with passkeys, without the functions for their JSON. As a real one it takes one call
 * at a time, and an aborted one ends a moment later.
 */
export function stubPasskeys({ autofill = true, knowsSignal = true } = {}) {
  const calls: PasskeyCall[] = [];
  const open = () => calls.filter((call) => call.isOpen);

  function ask(kind: PasskeyCall["kind"]) {
    return (options: { publicKey: never; signal: AbortSignal; mediation?: string }) =>
      new Promise<unknown>((resolve, reject) => {
        const { publicKey, signal, mediation } = options;
        const isRefused = open().length > 0;
        const end = async (settle: () => void) => {
          call.isOpen = false;
          settle();
          await pause();
        };
        const call: PasskeyCall = {
          kind,
          publicKey,
          mediation,
          signal,
          isOpen: !isRefused,
          answer: (given = credential()) => end(() => resolve(given)),
          fail: (name) => end(() => reject(new DOMException(`the ${name}`, name))),
        };
        calls.push(call);
        if (isRefused) reject(new DOMException("A request is already pending.", "OperationError"));
        else if (knowsSignal) {
          signal.addEventListener("abort", () => setTimeout(() => call.fail("AbortError")));
        }
      });
  }

  vi.stubGlobal(
    "PublicKeyCredential",
    class {
      static isConditionalMediationAvailable = async () => autofill;
    },
  );
  Object.defineProperty(navigator, "credentials", {
    configurable: true,
    value: { get: ask("get"), create: ask("create") },
  });
  return {
    calls,
    open,
    /** The one call that is open. */
    current(): PasskeyCall {
      const [call, more] = open();
      if (!call || more) throw new Error(`${open().length} calls are open`);
      return call;
    },
  };
}

/** A browser without passkeys, as each spec starts with. */
export function removePasskeys(): void {
  vi.unstubAllGlobals();
  Reflect.deleteProperty(navigator, "credentials");
}
