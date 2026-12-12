"use client";

/** For booleans and the AI Switch. The label is visible or given as aria-label. */
export function Switch({
  checked,
  onChange,
  label,
  showLabel = true,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  label: string;
  showLabel?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={showLabel ? undefined : label}
      onClick={() => onChange(!checked)}
      className="group inline-flex min-h-11 items-center gap-3 rounded-control text-xs text-text-muted hover:text-text lg:min-h-9"
    >
      {showLabel && <span>{label}</span>}
      <span
        className={`relative h-5 w-8 shrink-0 rounded-full transition-colors duration-200 ${checked ? "bg-text" : "bg-raised ring-1 ring-line-strong ring-inset"}`}
      >
        <span
          className={`absolute top-0.5 size-4 rounded-full transition-[left,background-color] duration-200 ease-out ${
            checked ? "left-3.5 bg-stage" : "left-0.5 bg-text-subtle"
          }`}
        />
      </span>
    </button>
  );
}
