import { TextInput } from "./TextInput";

/** Two native date inputs. Both empty or both set; start not after end. */
export function DateRange({
  start,
  end,
  onChange,
  startLabel,
  endLabel,
}: {
  start: string | null;
  end: string | null;
  onChange: (start: string | null, end: string | null) => void;
  startLabel: string;
  endLabel: string;
}) {
  return (
    <div className="grid grid-cols-2 gap-3">
      <TextInput
        type="date"
        label={startLabel}
        value={start ?? ""}
        max={end ?? undefined}
        onChange={(e) => {
          const v = e.target.value || null;
          onChange(v, v && !end ? v : v ? end : null);
        }}
      />
      <TextInput
        type="date"
        label={endLabel}
        value={end ?? ""}
        min={start ?? undefined}
        onChange={(e) => {
          const v = e.target.value || null;
          onChange(v && !start ? v : v ? start : null, v);
        }}
      />
    </div>
  );
}
