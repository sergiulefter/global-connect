import { ArrowUp } from "lucide-react";
import { useState } from "react";
import type { Translate } from "@/app/providers";
import { PITCH_REQUEST_MAX, type Pitch } from "@/shared/api";
import { Button } from "./Button";
import { Notice } from "./Notice";
import { ProgressLine } from "./ProgressLine";
import { Skeleton } from "./Skeleton";

export function PitchLoading({ t }: { t: Translate }) {
  return (
    <>
      <div className="flex flex-col gap-2" aria-busy>
        <Skeleton className="h-6 w-3/4" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-5/6" />
        <Skeleton className="h-4 w-2/3" />
      </div>
      <ProgressLine t={t} kind="pitch" className="pt-3" />
    </>
  );
}

export function PitchDraft({ t, pitch, newIdea, revising = false, reviseError, onRevise }: {
  t: Translate;
  pitch: Pitch;
  newIdea: boolean;
  revising?: boolean;
  reviseError?: string | null;
  onRevise?: (request: string) => void;
}) {
  return (
    <div>
      <div className={`transition-opacity duration-(--duration-base) ${revising ? "opacity-50" : ""}`} aria-busy={revising}>
        <h4 className="text-lg font-semibold text-balance">{pitch.title}</h4>
        <p className="mt-2 text-base text-text-muted">{pitch.text}</p>
      </div>
      <ProgressLine t={t} kind={revising ? "revision" : null} className="pt-3" />
      {reviseError && (
        <div className="mt-3">
          <Notice kind="error">{t(`errors.${reviseError}` as "errors.internal")}</Notice>
        </div>
      )}
      <PitchRequests t={t} newIdea={newIdea} disabled={revising} onRevise={onRevise} />
    </div>
  );
}

/** Revising the idea (ai.md): three ready requests and one typed in. */
function PitchRequests({ t, disabled, onRevise, newIdea }: { t: Translate; newIdea: boolean; disabled: boolean; onRevise?: (request: string) => void }) {
  const [text, setText] = useState("");
  const ready = ["card.pitchAnother", "card.pitchBolder", "card.pitchExisting"] as const;
  const send = () => {
    const request = text.trim();
    if (!request || disabled) return;
    onRevise?.(request);
    setText("");
  };
  return (
    <div inert={!onRevise} className="mt-4 flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        {ready.filter((key) => !newIdea || key !== "card.pitchExisting").map((key) => (
          <Button key={key} size="sm" disabled={disabled} onClick={() => onRevise?.(t(key))}>
            {t(key)}
          </Button>
        ))}
      </div>
      <form
        className="flex items-center gap-2 rounded-control bg-raised pl-3"
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={PITCH_REQUEST_MAX}
          aria-label={t("card.pitchRequestLabel")}
          placeholder={t("card.pitchRequestPlaceholder")}
          className="h-11 min-w-0 flex-1 bg-transparent text-base text-text outline-none placeholder:text-text-subtle lg:h-9"
        />
        <Button type="submit" variant="ghost" size="sm" disabled={disabled || !text.trim()} aria-label={t("card.pitchSend")}>
          <ArrowUp aria-hidden className="size-4" />
        </Button>
      </form>
    </div>
  );
}
