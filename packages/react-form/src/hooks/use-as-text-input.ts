import {
  useEffect,
  useLayoutEffect,
  useReducer,
  useState,
  type ChangeEvent,
  type CompositionEvent,
  type RefCallback,
} from "react";
import { DEV } from "@atscript/ui";
import { takenByHook } from "./filled-before";
import { useLatest } from "./use-latest";

type TextElement = HTMLInputElement | HTMLTextAreaElement;

export interface AsTextInputProps {
  /** Not there for a password or a one-time code: `ref` writes those, past the `value` attribute. */
  value?: string | number | undefined;
  /** For a ref of your own, call both. */
  ref: RefCallback<TextElement>;
  onChange: (event: ChangeEvent<TextElement>) => void;
  onCompositionEnd: (event: CompositionEvent<TextElement>) => void;
}

export interface UseAsTextInputReturn {
  /** For the `<input>` or the `<textarea>`. */
  inputProps: AsTextInputProps;
}

/** What tells a password or a one-time code; the props of a field's component have both. */
export interface UseAsTextInputOptions {
  type?: string | undefined;
  autocomplete?: string | undefined;
}

/**
 * The props of an `<input>` or a `<textarea>` for a text the form keeps:
 * `<input {...useAsTextInput(value, setValue).inputProps} />`. While an input method composes a character
 * (Japanese, an accent), the text stays in the input: the form would check half a word, and an
 * input it writes to loses the composition. `onText` gets the text once it is composed.
 *
 * React writes the `value` of an input into the HTML too, where a script that records the page
 * finds it. A password or a one-time code stays out of it: give the field's props as `options`.
 *
 * The number of an `<input type="number">` goes in as a number: `1.0`, typed, stays for a `1`.
 */
export function useAsTextInput(
  value: string | number | null | undefined,
  onText: (text: string, event: Event) => void,
  options: UseAsTextInputOptions = {},
): UseAsTextInputReturn {
  const [composed, setComposed] = useState<string>();
  const [foundSecret, setFoundSecret] = useState(false);
  const [, renderAgain] = useReducer((renders: number) => renders + 1, 0);
  const text = composed ?? value ?? "";
  const isSecret = foundSecret || isSecretInput(options.type, options.autocomplete);
  const latest = useLatest({ text, isSecret });
  const [input] = useState(() => createSecretInput(latest, () => setFoundSecret(true)));

  useLayoutEffect(() => input.commit());
  useEffect(() => {
    const typed = input.takeTyped();
    if (typed) onText(typed, new Event("input"));
  });

  const change = (typed: string, event: Event) => {
    onText(typed, event);
    // The input shows what the parent made of the text, also when that is what it had before.
    if (isSecret) renderAgain();
  };
  return {
    inputProps: {
      ...(isSecret ? undefined : { value: text }),
      ref: input.attach,
      onChange({ currentTarget, nativeEvent }) {
        if ((nativeEvent as InputEvent).isComposing) setComposed(currentTarget.value);
        else change(currentTarget.value, nativeEvent);
      },
      onCompositionEnd({ currentTarget, nativeEvent }) {
        setComposed(undefined);
        change(currentTarget.value, nativeEvent);
      },
    },
  };
}

const NOT_TOLD =
  "The text of a password input is in the HTML of the page until `useAsTextInput` knows what it " +
  "is for. Give it the props of the field: `useAsTextInput(value, onText, props)`.";

const isSecretInput = (type?: string, autocomplete?: string | null) =>
  type === "password" ||
  /(^|\s)(one-time-code|current-password|new-password)(\s|$)/i.test(autocomplete ?? "");

/** Writes a text into its input as a property: only that keeps it out of the HTML. */
function createSecretInput(
  latest: { readonly current: { text: string | number; isSecret: boolean } },
  onFound: () => void,
) {
  let element: TextElement | null = null;
  let known: TextElement | null = null;
  let hasTyped = false;

  function write() {
    if (!element || !latest.current.isSecret) return;
    takenByHook(element);
    if (hasTyped) return;
    // What React wrote before the input was known as a secret one.
    element.removeAttribute("value");
    const text = String(latest.current.text);
    if (!shows(element, text)) element.value = text;
  }
  // The browser empties the input after the event.
  const onReset = (event: Event) => {
    if (event.target === element?.form) setTimeout(write);
  };

  const attach: RefCallback<TextElement> = (next) => {
    if (!next) return undefined;
    element = next;
    // An input of the server's HTML: the user, or the browser, filled it in before React came.
    hasTyped = next !== known && latest.current.isSecret && next.value !== "";
    known = next;
    write();
    const root = next.getRootNode();
    root.addEventListener("reset", onReset, true);
    return () => {
      element = null;
      root.removeEventListener("reset", onReset, true);
    };
  };

  return {
    attach,
    /** After a render: writes the text, or finds out that the input is a secret one. */
    commit() {
      if (latest.current.isSecret) write();
      else if (element && isSecretInput(element.type, element.getAttribute("autocomplete"))) {
        if (DEV) console.error(`[react-form] ${NOT_TOLD}`);
        onFound();
      }
    },
    /** What was typed before the page was React's, once. */
    takeTyped(): string | undefined {
      if (!hasTyped) return undefined;
      hasTyped = false;
      return element?.value;
    },
  };
}

/** A number input keeps `012` for a 12: the user is typing. */
function shows({ type, value }: TextElement, text: string): boolean {
  if (type !== "number" || value === "" || text === "") return value === text;
  return Number(value) === Number(text);
}
