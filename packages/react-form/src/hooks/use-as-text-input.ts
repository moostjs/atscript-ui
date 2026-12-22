import { useState, type ChangeEvent, type CompositionEvent } from "react";

type TextElement = HTMLInputElement | HTMLTextAreaElement;

export interface UseAsTextInputReturn {
  value: string | number;
  onChange: (event: ChangeEvent<TextElement>) => void;
  onCompositionEnd: (event: CompositionEvent<TextElement>) => void;
}

/**
 * The props of an `<input>` or a `<textarea>` for a text the form keeps:
 * `<input {...useAsTextInput(value, setValue)} />`. While an input method composes a character
 * (Japanese, an accent), the text stays in the input: the form would check half a word, and an
 * input it writes to loses the composition. `onText` gets the text once it is composed.
 *
 * The number of an `<input type="number">` goes in as a number: `1.0`, typed, stays for a `1`.
 */
export function useAsTextInput(
  value: string | number | null | undefined,
  onText: (text: string, event: Event) => void,
): UseAsTextInputReturn {
  const [composed, setComposed] = useState<string>();
  return {
    value: composed ?? value ?? "",
    onChange({ currentTarget, nativeEvent }) {
      if ((nativeEvent as InputEvent).isComposing) setComposed(currentTarget.value);
      else onText(currentTarget.value, nativeEvent);
    },
    onCompositionEnd({ currentTarget, nativeEvent }) {
      setComposed(undefined);
      onText(currentTarget.value, nativeEvent);
    },
  };
}
