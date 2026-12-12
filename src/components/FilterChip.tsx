import { X } from "lucide-react";

/** A Filter that has a value: label, value and a remove button. */
export function FilterChip({
  label,
  value,
  onRemove,
  removeLabel,
}: {
  label: string;
  value: string;
  onRemove?: () => void;
  removeLabel: string;
}) {
  return (
    <span className="inline-flex h-8 max-w-full items-center gap-1 rounded-full bg-raised pr-1 pl-3 text-xs">
      <span className="text-text-subtle">{label}</span>
      <span className="truncate font-medium text-text">{value}</span>
      {onRemove ? (
        <button
          type="button"
          onClick={onRemove}
          aria-label={removeLabel}
          className="ml-0.5 grid size-6 shrink-0 place-items-center rounded-full text-text-subtle hover:bg-line-strong hover:text-text"
        >
          <X aria-hidden className="size-3.5" strokeWidth={2} />
        </button>
      ) : (
        <span className="w-2" />
      )}
    </span>
  );
}
