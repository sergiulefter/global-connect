import { useId, type InputHTMLAttributes } from "react";

/** Label above, 44 px high, raised. */
export function TextInput({ label, className = "", ...props }: InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  const id = useId();
  return (
    <div className={`flex min-w-0 flex-col gap-2 ${className}`}>
      <label htmlFor={id} className="text-xs text-text-muted">
        {label}
      </label>
      <input
        id={id}
        {...props}
        className="h-11 min-w-0 rounded-control bg-raised px-3 text-base text-text outline-none placeholder:text-text-subtle focus-visible:ring-1 focus-visible:ring-line-strong"
      />
    </div>
  );
}
