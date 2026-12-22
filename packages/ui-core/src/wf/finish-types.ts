/**
 * What the server sends when a workflow ends: the client's own copy of the types
 * `@atscript/moost-wf` declares, so that an app without the server packages has them.
 * `finish-types.spec.ts` fails when the two differ.
 */
export interface WfFinished<TData = unknown> {
  finished: true;
  data?: TData;
  message?: WfMessage;
  next?: WfNext;
  aborted?: boolean;
  reason?: string;
}

export interface WfMessage {
  level: "info" | "success" | "warn" | "error";
  text: string;
}

export type WfNext =
  | { trigger: "immediate"; action: WfActionRequest }
  | {
      trigger: "auto";
      timeoutMs: number;
      action: WfActionRequest;
      skipButton?: { label: string; behavior?: "now" | "cancel" };
    }
  | {
      trigger: "manual";
      /** Optional: without one, all `options` have the same visual weight. */
      primary?: WfButton;
      options?: WfButton[];
    };

export interface WfButton {
  label: string;
  action: WfActionRequest;
}

export type WfActionRequest =
  | { type: "redirect"; target: string; reason?: string }
  | { type: "reload" }
  | { type: "dismiss" };
