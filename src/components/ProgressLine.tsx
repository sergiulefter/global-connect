export function ProgressLine({ busy, label, className }: { busy: boolean; label: string; className: string }) {
  return (
    <div
      data-busy={busy}
      className={`grid transition-[grid-template-rows,opacity] duration-(--duration-base) ease-out ${
        busy ? "grid-rows-[1fr] opacity-100 motion-safe:delay-100" : "grid-rows-[0fr] opacity-0"
      }`}
    >
      <span className="sr-only" role="status" aria-atomic="true">{busy ? label : null}</span>
      <div className="min-h-0 overflow-clip" aria-hidden="true">
        <div className={`flex items-center gap-3 text-xs font-medium text-text-muted ${className}`}>
          <span>{label}</span>
          <span className="h-0.5 flex-1 overflow-hidden rounded-full bg-meter-track">
            <span className="composer-sweep block h-full w-1/2" />
          </span>
        </div>
      </div>
    </div>
  );
}
