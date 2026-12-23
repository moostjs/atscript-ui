import { useState, type ChangeEvent, type ReactNode } from "react";
import { useAppPrefs } from "@atscript/react-table";
import { useDemoPrefs } from "../api/use-demo-prefs";

type Prefs = ReturnType<typeof useAppPrefs>["prefs"];

const CHOICES: [
  field: keyof Prefs,
  label: string,
  fallback: string | number,
  options: [value: string | number, text: string][],
][] = [
  [
    "appearance",
    "Appearance",
    "system",
    [
      ["system", "system"],
      ["light", "light"],
      ["dark", "dark"],
    ],
  ],
  [
    "density",
    "Density",
    "cozy",
    [
      ["compact", "compact"],
      ["cozy", "cozy"],
      ["comfortable", "comfortable"],
    ],
  ],
  [
    "dateFormat",
    "Date format",
    "iso",
    [
      ["iso", "iso"],
      ["us", "us"],
      ["eu", "eu"],
    ],
  ],
  [
    "firstDayOfWeek",
    "First day of week",
    1,
    [
      [0, "Sunday"],
      [1, "Monday"],
      [6, "Saturday"],
    ],
  ],
];
const [APPEARANCE, ...FORMATS] = CHOICES;

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** The preferences of the signed-in user, which follow them to other browsers. */
export default function Page() {
  const { prefs, loading, error, available, save, reload, reset } = useDemoPrefs();
  const [pending, setPending] = useState<keyof Prefs>();
  const [failed, setFailed] = useState<string>();

  async function update(field: keyof Prefs, value: string | number | undefined) {
    setPending(field);
    setFailed(undefined);
    try {
      await save({ [field]: value });
    } catch (reason) {
      setFailed(messageOf(reason));
    } finally {
      setPending(undefined);
    }
  }

  const isDisabled = (field: keyof Prefs) => !available || pending === field;
  const choice = ([field, label, fallback, options]: (typeof CHOICES)[number]) => (
    <Labelled key={field} label={label}>
      <select
        className="i8-input h-fingertip-m px-$s rounded-base"
        disabled={isDisabled(field)}
        value={prefs[field] ?? fallback}
        onChange={({ target }) =>
          void update(field, typeof fallback === "number" ? Number(target.value) : target.value)
        }
      >
        {options.map(([value, text]) => (
          <option key={value} value={value}>
            {text}
          </option>
        ))}
      </select>
    </Labelled>
  );
  const text = (field: "language" | "timezone", label: string, max: number, hint: string) => (
    <Labelled label={label}>
      <Committed
        value={prefs[field] ?? ""}
        onCommit={(value) => void update(field, value || undefined)}
      >
        {(input) => (
          <input
            {...input}
            type="text"
            className="i8-input h-fingertip-m px-$s rounded-base"
            maxLength={max}
            placeholder={hint}
            disabled={isDisabled(field)}
            onKeyDown={(event) => event.key === "Enter" && input.onBlur()}
          />
        )}
      </Committed>
    </Labelled>
  );

  return (
    <div className="p-6 max-w-[640px]">
      <h1 className="text-lg font-semibold mb-1">Preferences</h1>
      <p className="text-sm opacity-60 mb-6">
        The settings of the signed-in user for the whole app, kept with <code>useAppPrefs</code>:
        written to <code>/db/_presets</code>, and to <code>localStorage</code>, so that the next
        visit starts with them.
      </p>
      {!available && (
        <div className="mb-4 p-3 rounded-base layer-2 text-sm">
          Sign in to read or write your preferences. (The API returned 401/403.)
        </div>
      )}
      {loading && <div className="mb-4 text-xs opacity-60">Loading…</div>}
      {error !== null && <Problem>{messageOf(error)}</Problem>}
      {failed && <Problem>Save failed: {failed}</Problem>}
      <div className="flex flex-col gap-5">
        {APPEARANCE && choice(APPEARANCE)}
        {text("language", "Language (BCP-47, max 5 chars)", 5, "en, en-US, fr-FR")}
        {text("timezone", "Timezone (IANA, max 64 chars)", 64, "America/New_York, Europe/Berlin")}
        {FORMATS.map(choice)}
        <Labelled label="Custom JSON (escape hatch, max 1024 chars)">
          <Committed
            value={prefs.customJson ?? ""}
            onCommit={(value) => void update("customJson", value || undefined)}
          >
            {(input) => (
              <textarea
                {...input}
                rows={4}
                maxLength={1024}
                className="i8-input p-$s rounded-base font-mono text-xs"
                disabled={isDisabled("customJson")}
                placeholder={'{"foo": "bar"}'}
              />
            )}
          </Committed>
        </Labelled>
      </div>
      <div className="mt-6 flex items-center gap-2">
        <button
          type="button"
          className="c8-flat scope-grey h-fingertip-m px-$m rounded-base font-500 cursor-pointer"
          disabled={!available || loading}
          onClick={() => void reload()}
        >
          Reload from server
        </button>
        <button
          type="button"
          className="c8-flat scope-error h-fingertip-m px-$m rounded-base font-500 cursor-pointer"
          onClick={() => reset()}
        >
          Clear cache + state
        </button>
      </div>
      <details className="mt-8">
        <summary className="text-xs opacity-60 cursor-pointer">Raw state</summary>
        <pre className="text-xs mt-2 p-3 rounded-base layer-2 overflow-auto">
          {JSON.stringify(prefs, null, 2)}
        </pre>
      </details>
    </div>
  );
}

const Labelled = ({ label, children }: { label: string; children: ReactNode }) => (
  <label className="flex flex-col gap-1">
    <span className="font-500 text-sm">{label}</span>
    {children}
  </label>
);

const Problem = ({ children }: { children: ReactNode }) => (
  <div className="mb-4 p-3 rounded-base scope-error layer-2 text-sm text-current-hl">
    {children}
  </div>
);

type TextElement = HTMLInputElement | HTMLTextAreaElement;

interface CommittedProps {
  value: string;
  onCommit: (value: string) => void;
  children: (input: {
    value: string;
    onChange: (event: ChangeEvent<TextElement>) => void;
    onBlur: () => void;
  }) => ReactNode;
}

/** A text that is written when the user leaves it, not with every letter. */
function Committed({ value, onCommit, children }: CommittedProps) {
  const [draft, setDraft] = useState<string>();
  return children({
    value: draft ?? value,
    onChange: (event) => setDraft(event.target.value),
    onBlur() {
      if (draft !== undefined && draft !== value) onCommit(draft);
      setDraft(undefined);
    },
  });
}
