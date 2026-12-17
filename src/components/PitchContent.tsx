import { PitchRequests, type Revise } from "./PitchRequests";
import type { PitchConstraint } from "@/shared/pitchConstraints";
import type { Translate } from "@/app/providers";
import type { Pitch } from "@/shared/api";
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

export function PitchDraft({ t, pitch, constraints = [], newIdea, revising = false, reviseError, onRevise }: {
  t: Translate;
  pitch: Pitch;
  newIdea: boolean;
  revising?: boolean;
  reviseError?: string | null;
  constraints?: PitchConstraint[];
  onRevise?: Revise;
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
          <Notice kind="error">{reviseError === "ai_invalid_output" ? t("pitchConstraints.failed") : t(`errors.${reviseError}` as "errors.internal")}</Notice>
        </div>
      )}
      <PitchRequests t={t} constraints={constraints} newIdea={newIdea} disabled={revising} onRevise={onRevise} />
    </div>
  );
}
