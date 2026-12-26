import { ArrowUp, X } from "lucide-react";
import { useState } from "react";
import type { Translate } from "@/app/providers";
import { PITCH_REQUEST_MAX } from "@/shared/api";
import { asksForAnother, mergeConstraints, maxPitchNotes, type PitchConstraint } from "@/shared/pitchConstraints";
import { Button } from "./Button";

export type Revise = (request: string, constraints: PitchConstraint[]) => void;

export function constraintLabel(c: PitchConstraint, t: Translate) {
  if (c.kind === "note") return c.text;
  if (c.kind === "duration") {
    const time = t(`pitchConstraints.${c.unit}`, { amount: c.amount });
    return c.limit === "exact" ? time : t(`pitchConstraints.${c.limit}`, { time });
  }
  const name = c.kind === "platform" ? c.name : t(`pitchConstraints.${c.name}`);
  return c.exclude ? t("pitchConstraints.without", { name: c.kind === "feature" ? name.toLowerCase() : name }) : name;
}

// A fresh editor mounts for each version. Removals affect only the next
// revision, so revisiting the original restores its requirements.
export function PitchRequests({ t, disabled, onRevise, newIdea, constraints }: {
  t: Translate; newIdea: boolean; disabled: boolean; onRevise?: Revise; constraints: PitchConstraint[];
}) {
  const [text, setText] = useState("");
  const [retained, setRetained] = useState(constraints);
  const [pin, setPin] = useState(false);
  const ready = ["card.pitchAnother", "card.pitchBolder", "card.pitchExisting"] as const;
  const request = text.trim();
  const detected = mergeConstraints([], request);
  const durationConflict = detected !== null && mergeConstraints(retained, request) === null;
  const conflict = detected === null || durationConflict;
  const notes = retained.filter((c) => c.kind === "note");
  const canPin = request && !asksForAnother(request) && detected?.length === 0 && notes.length < maxPitchNotes && !notes.some((c) => c.text === request);
  const send = () => {
    if (!request || disabled || conflict) return;
    onRevise?.(request, canPin && pin ? [...retained, { kind: "note", text: request }] : retained);
  };
  return (
    <div inert={!onRevise} className="mt-4 flex flex-col gap-2">
      {retained.length > 0 && (
        <div className="mb-1 grid min-w-0 gap-1">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="text-text-muted">{t("pitchConstraints.keep")}</span>
            <button type="button" aria-label={t("pitchConstraints.clearLabel")} className="min-h-9 shrink-0 underline underline-offset-4" disabled={disabled}
              onClick={() => setRetained([])}>{t("pitchConstraints.clear")}</button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {retained.map((c, i) => {
              const name = constraintLabel(c, t);
              return (
                <button key={i} type="button" disabled={disabled} aria-label={t("pitchConstraints.remove", { name })}
                  onClick={() => setRetained(retained.filter((_, n) => n !== i))}
                  className="flex min-h-10 max-w-full items-center gap-2 rounded-control border border-line-strong px-2 py-1 text-left text-xs hover:bg-raised disabled:opacity-50 lg:min-h-8">
                  <span className="min-w-0 wrap-anywhere">{name}</span>
                  <X className="size-3.5 shrink-0 text-text-muted" aria-hidden />
                </button>
              );
            })}
          </div>
          {notes.length > 0 && <p className="text-xs text-text-subtle">{t("pitchConstraints.custom")}</p>}
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        {ready.filter((key) => !newIdea || key !== "card.pitchExisting").map((key) => (
          <Button key={key} size="sm" disabled={disabled} onClick={() => onRevise?.(t(key), retained)}>
            {t(key)}
          </Button>
        ))}
      </div>
      <form className="flex items-center gap-2 rounded-control bg-raised pl-3"
        onSubmit={(e) => { e.preventDefault(); send(); }}>
        <input value={text} disabled={disabled} aria-invalid={conflict}
          onChange={(e) => { setText(e.target.value); setPin(false); }}
          maxLength={PITCH_REQUEST_MAX}
          aria-label={t("card.pitchRequestLabel")}
          placeholder={t("card.pitchRequestPlaceholder")}
          className="h-11 min-w-0 flex-1 bg-transparent text-base text-text outline-none placeholder:text-text-subtle lg:h-9"
        />
        <Button type="submit" variant="ghost" size="sm" disabled={disabled || !request || conflict} aria-label={t("card.pitchSend")}>
          <ArrowUp aria-hidden className="size-4" />
        </Button>
      </form>
      {conflict && <p role="alert" className="text-xs text-text">{t(durationConflict ? "pitchConstraints.durationConflict" : "pitchConstraints.conflict")}</p>}
      {!conflict && !!detected?.length && <p className="text-xs text-text-muted">
        {t("pitchConstraints.detected", { names: detected.map((c) => constraintLabel(c, t)).join(" · ") })}
      </p>}
      {canPin && <label className="flex min-h-8 items-center gap-2 text-xs text-text-muted">
        <input type="checkbox" checked={pin} onChange={(e) => setPin(e.target.checked)} disabled={disabled} />
        {t("pitchConstraints.pin")}
      </label>}
      {!!onRevise && !request && !retained.length && <p className="text-xs text-text-subtle">{t("pitchConstraints.automatic")}</p>}
    </div>
  );
}
