interface ChartKindsProps<T extends string> {
  label: string;
  /** The kinds with their names. */
  kinds: Record<T, string>;
  kind: T;
  onChange: (kind: T) => void;
}

/** Buttons to see a chart drawn in another way. */
export function ChartKinds<T extends string>({ label, kinds, kind, onChange }: ChartKindsProps<T>) {
  return (
    <div className="as-sorter-segment" role="group" aria-label={label}>
      {(Object.keys(kinds) as T[]).map((value) => (
        <button
          key={value}
          type="button"
          className="as-chart-ref"
          aria-pressed={kind === value}
          onClick={() => onChange(value)}
        >
          {kinds[value]}
        </button>
      ))}
    </div>
  );
}
