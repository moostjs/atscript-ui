import {
  useState,
  type ChangeEvent,
  type ClipboardEvent,
  type CompositionEvent,
  type KeyboardEvent,
} from "react";
import { addTag, isArrayField, keyInTags, type FormFieldDef } from "@atscript/ui";
import { isComposing } from "./composing";
import { useAsControlUse } from "./use-as-control-use";
import type { ValueProps } from "./use-live-field";

type Tag = string | number;

export interface UseAsTagsOptions extends ValueProps<Tag[]> {
  /** The field of the array: whether it takes each tag once, and whether they are numbers. */
  field?: FormFieldDef | undefined;
  /** The user left the input, or removed a tag without being in it. */
  onBlur?: (() => void) | undefined;
}

export interface UseAsTagsReturn {
  tags: readonly Tag[];
  /** The index of the marked tag, the one Backspace removes. */
  marked: number | undefined;
  remove: (index: number) => void;
  /** For the text input behind the tags. */
  inputProps: {
    value: string;
    onChange: (event: ChangeEvent<HTMLInputElement>) => void;
    onCompositionEnd: (event: CompositionEvent<HTMLInputElement>) => void;
    onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void;
    onPaste: (event: ClipboardEvent<HTMLInputElement>) => void;
    onFocus: () => void;
    onBlur: () => void;
  };
}

/**
 * Tags the user types, in one text input: Enter or a comma adds one, so does leaving the input; a
 * pasted text is split at its commas. Backspace marks the last tag, then removes it.
 */
export function useAsTags({ value, onChange, field, onBlur }: UseAsTagsOptions): UseAsTagsReturn {
  const [text, setText] = useState("");
  const [marked, setMarked] = useState<number>();
  const { onInputFocus, onInputBlur, onEdited } = useAsControlUse(onBlur);
  const tags = value ?? [];
  const array = field && isArrayField(field) ? field : undefined;

  /** Adds typed tags; a refused one stays in the input. */
  function add(typed: readonly string[], rest = "") {
    let next: Tag[] | undefined;
    let refused = rest;
    for (const tag of typed) {
      const added = addTag(next ?? tags, tag, array);
      if (added) next = added;
      else refused = tag;
    }
    if (next && next.length > tags.length) onChange(next);
    setText(refused);
  }

  function remove(index: number) {
    onChange(tags.filter((_tag, at) => at !== index));
    onEdited();
  }

  function onText(typed: string) {
    setMarked(undefined);
    if (typed.includes(",")) add([typed.replace(",", "")].filter((tag) => tag.trim() !== ""));
    else setText(typed);
  }

  return {
    tags,
    marked,
    remove,
    inputProps: {
      value: text,
      onChange({ currentTarget, nativeEvent }) {
        // A comma of an input method is not typed yet.
        if ((nativeEvent as InputEvent).isComposing) setText(currentTarget.value);
        else onText(currentTarget.value);
      },
      onCompositionEnd: ({ currentTarget }) => onText(currentTarget.value),
      onKeyDown(event) {
        if (isComposing(event)) return;
        if (event.key === "Enter") {
          if (text === "") return;
          event.preventDefault();
          add([text]);
          return;
        }
        const input = event.currentTarget;
        const key = keyInTags(event.key, {
          marked,
          count: tags.length,
          atStart: input.selectionStart === 0 && input.selectionEnd === 0,
          rtl: getComputedStyle(input).direction === "rtl",
        });
        if (key.handled) event.preventDefault();
        if (key.remove !== undefined) remove(key.remove);
        setMarked(key.marked);
      },
      onPaste(event) {
        event.preventDefault();
        add(event.clipboardData.getData("text").split(","), text);
      },
      onFocus: onInputFocus,
      onBlur() {
        setMarked(undefined);
        if (text !== "") add([text]);
        onInputBlur();
      },
    },
  };
}
