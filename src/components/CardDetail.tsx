"use client";

import { motion, useReducedMotion } from "motion/react";
import { ArrowUp, ChevronLeft, ChevronRight } from "lucide-react";
import { useState, type ReactNode } from "react";
import { PITCH_REQUEST_MAX, type Answer, type Meta, type Pitch } from "@/shared/api";
import type { Opportunity } from "@/shared/opportunity";
import type { Translate } from "@/app/providers";
import { formatReach } from "@/i18n/format";
import { reasonSentence, riskSentence, unknownSentence, type Names } from "@/i18n/sentences";
import { Badge } from "./Badge";
import { Button } from "./Button";
import { differingFits } from "./compare";
import { divisionVar } from "./division";
import { Notice } from "./Notice";
import { divisionIndexOf, ProjectLine } from "./OpportunityCard";
import { ScoreMark } from "./ScoreMark";
import { Skeleton } from "./Skeleton";

/** The Pitch of a card: its versions in the order they were written, the one shown, and a revision on its way. */
export type PitchState =
  | { status: "loading" }
  | { status: "ready"; versions: Pitch[]; shown: number; revising: boolean; reviseError: string | null }
  | { status: "error"; code: string };

/** Revising the idea (ai.md): three ready requests and one typed in. */
function PitchRequests({ t, disabled, onRevise, newIdea }: { t: Translate; newIdea: boolean; disabled: boolean; onRevise: (request: string) => void }) {
  const [text, setText] = useState("");
  const ready = ["card.pitchAnother", "card.pitchBolder", "card.pitchExisting"] as const;
  const send = () => {
    const request = text.trim();
    if (!request || disabled) return;
    onRevise(request);
    setText("");
  };
  return (
    <div className="mt-4 flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        {ready.filter((key) => !newIdea || key !== "card.pitchExisting").map((key) => (
          <Button key={key} size="sm" disabled={disabled} onClick={() => onRevise(t(key))}>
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

const EASE_OUT = [0.22, 1, 0.36, 1] as const;
/** Timing of one hop of the metro line: half-line out, line, half-line in, next station. */
const HOP = { half: 0.07, line: 0.26 };
const HOP_TOTAL = HOP.half * 2 + HOP.line;

/** A station on the metro line: a ring in the Division colour, filled with the panel colour. */
function Station({ color, member, delay, reduce }: { color: string; member: boolean; delay: number; reduce: boolean }) {
  return (
    <motion.span
      className={`relative z-10 block shrink-0 rounded-full bg-panel ${member ? "size-3.5 border-[3px]" : "size-2.5 border-2"}`}
      style={{ borderColor: color }}
      initial={reduce ? false : { scale: 0, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ duration: 0.22, delay: reduce ? 0 : delay, ease: EASE_OUT }}
    />
  );
}

/** A piece of the line that draws downwards: solid in a colour or gradient, or dashed for no connection. */
function Rail({ background, dashed, delay, duration, reduce, className }: { background: string; dashed: boolean; delay: number; duration: number; reduce: boolean; className: string }) {
  if (dashed) {
    return (
      <motion.span
        className={`absolute left-1/2 block w-0 -translate-x-1/2 border-l-2 border-dashed border-text-subtle ${className}`}
        initial={reduce ? false : { opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.4, delay: reduce ? 0 : delay }}
      />
    );
  }
  return (
    <motion.span
      className={`absolute left-1/2 block w-[3px] -translate-x-1/2 origin-top ${className}`}
      style={{ background }}
      initial={reduce ? false : { scaleY: 0 }}
      animate={{ scaleY: 1 }}
      transition={{ duration, delay: reduce ? 0 : delay, ease: "linear" }}
    />
  );
}

/**
 * One Connection Path drawn as a metro line: a station per Talent (name and
 * Division beside it) and, between two stations, a line in the gradient of
 * their Divisions with the Project title beside it as quiet text.
 */
export function RouteView({
  path,
  delay,
  o,
  meta,
  t,
  names,
  reduce,
}: {
  path: Opportunity["connectionPaths"][number];
  delay: number;
  o: Opportunity;
  meta: Meta;
  t: Translate;
  names: Names;
  reduce: boolean;
}) {
  const ids = path.distance === 2 && path.viaTalentId ? [path.fromId, path.viaTalentId, path.toId] : [path.fromId, path.toId];
  const dashed = path.distance === null;
  const talentOf = (id: string) => meta.talents.find((x) => x.id === id);
  const colorOf = (id: string) => divisionVar(divisionIndexOf(meta, talentOf(id)?.divisionId ?? ""));
  const divNameOf = (id: string) => {
    const divId = talentOf(id)?.divisionId;
    return meta.divisions.find((d) => d.id === divId)?.name ?? "";
  };
  const inAnswer = (id: string) => o.members.some((m) => m.id === id);
  const sentence =
    path.distance === 1
      ? t("card.pathDirect", { a: names.talent(path.fromId), b: names.talent(path.toId), project: names.project(path.projectIds[0]) })
      : path.distance === 2
        ? `${names.talent(path.fromId)} → ${names.talent(path.viaTalentId ?? "")} → ${names.talent(path.toId)}: ${path.projectIds.map(names.project).join("; ")}`
        : `${names.talent(path.fromId)}, ${names.talent(path.toId)}: ${t("card.pathNone")}`;
  /** When hop i (from station i to station i + 1) starts. */
  const hopAt = (i: number) => delay + 0.12 + i * HOP_TOTAL;

  return (
    <figure>
      <figcaption className="sr-only">{sentence}</figcaption>
      <div aria-hidden className="flex flex-col">
        {ids.map((id, i) => {
          const member = inAnswer(id);
          const last = i === ids.length - 1;
          const project = path.projectIds[i];
          return (
            <div key={id}>
              <div className="flex min-h-7 items-center gap-3">
                <div className="relative flex w-5 shrink-0 items-center justify-center self-stretch">
                  {i > 0 && (
                    <Rail background={colorOf(id)} dashed={dashed} delay={hopAt(i - 1) + HOP.half + HOP.line} duration={HOP.half} reduce={reduce} className="top-0 h-1/2" />
                  )}
                  {!last && <Rail background={colorOf(id)} dashed={dashed} delay={hopAt(i)} duration={HOP.half} reduce={reduce} className="bottom-0 h-1/2" />}
                  <Station color={colorOf(id)} member={member} delay={i === 0 ? delay : hopAt(i - 1) + HOP_TOTAL - 0.04} reduce={reduce} />
                </div>
                <motion.div
                  className="flex min-w-0 flex-1 items-baseline gap-2"
                  initial={reduce ? false : { opacity: 0, x: -4 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.24, delay: reduce ? 0 : i === 0 ? delay : hopAt(i - 1) + HOP_TOTAL, ease: EASE_OUT }}
                >
                  <span className={`truncate text-base ${member ? "font-semibold text-text" : "font-medium text-text-muted"}`}>{names.talent(id)}</span>
                  <span className="shrink-0 text-xs text-text-subtle">{divNameOf(id)}</span>
                </motion.div>
              </div>

              {!last && (
                <div className="flex gap-3">
                  <div className="relative w-5 shrink-0">
                    <Rail
                      background={`linear-gradient(180deg, ${colorOf(id)}, ${colorOf(ids[i + 1])})`}
                      dashed={dashed}
                      delay={hopAt(i) + HOP.half}
                      duration={HOP.line}
                      reduce={reduce}
                      className="inset-y-0"
                    />
                  </div>
                  <motion.p
                    title={project ? names.project(project) : undefined}
                    className="line-clamp-2 min-w-0 flex-1 py-2 text-xs text-text-subtle"
                    initial={reduce ? false : { opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ duration: 0.3, delay: reduce ? 0 : hopAt(i) + HOP.half }}
                  >
                    {project ? names.project(project) : t("card.pathNone")}
                  </motion.p>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </figure>
  );
}

/** When the line of path i starts drawing: after the lines before it. */
function routeDelays(paths: Opportunity["connectionPaths"]): number[] {
  let at = 0.18;
  return paths.map((p) => {
    const start = at;
    const hops = p.distance === 2 && p.viaTalentId ? 2 : 1;
    at += 0.12 + hops * HOP_TOTAL + 0.1;
    return start;
  });
}

function Block({ title, children, id }: { title: string; children: ReactNode; id?: string }) {
  return (
    <section id={id} className="border-t border-line py-6">
      <h3 className="mb-4 text-xs font-medium text-text-subtle">{title}</h3>
      {children}
    </section>
  );
}

/** Title of the panel: one unit per member (dot, name, type, Division, External); the Anchor above. */
export function CardDetailTitle({ o, answer, meta, t, names }: { o: Opportunity; answer: Answer; meta: Meta; t: Translate; names: Names }) {
  return (
    <div>
      {o.project && <div className="mb-3">
        <a className="text-xl font-semibold hover:underline" href={`/app?anchorType=project&anchorId=${encodeURIComponent(o.project.id)}`} title={t("card.findForProject")}>{o.project.title}</a>
        <ProjectLine o={o} t={t} names={names} />
      </div>}
      {o.ideaType && <div className="mb-2">
        <p className="text-md font-semibold">{t("card.idea", { type: names.enumLabel("projectType", o.ideaType) })}</p>
        {!answer.query.projectType && <p className="text-xs text-text-muted">{t("card.ideaFormat")}</p>}
      </div>}
      {!o.ideaType && !o.project && answer.anchor && <p className="mb-2 truncate text-xs text-text-subtle">{t("card.forAnchor", { name: answer.anchor.name })}</p>}
      <h2 className="flex flex-wrap items-baseline gap-x-5 gap-y-1">
        {o.members.map((m) => (
          <span key={m.id} className="inline-flex max-w-full min-w-0 items-baseline gap-2 overflow-hidden whitespace-nowrap">
            <span
              aria-hidden
              className="size-2.5 shrink-0 self-center rounded-full"
              style={{ background: divisionVar(divisionIndexOf(meta, m.divisionId)) }}
            />
            <span className={`max-w-full shrink-0 truncate font-semibold ${o.members.length > 1 ? "text-lg" : "text-xl"}`}>{m.name}</span>
            <span className="shrink-0 text-xs font-normal text-text-muted">{names.enumLabel("talentType", m.type)}</span>
            <span className="min-w-0 truncate text-xs font-normal text-text-subtle">{m.divisionName}</span>
            {m.isExternal && (
              <span className="self-center">
                <Badge>{t("card.external")}</Badge>
              </span>
            )}
          </span>
        ))}
      </h2>
    </div>
  );
}

export function CardDetail({
  o,
  meta,
  aiOn,
  pitch,
  t,
  names,
  onRevise,
  onShowVersion,
}: {
  o: Opportunity;
  meta: Meta;
  aiOn: boolean;
  pitch: PitchState | undefined;
  t: Translate;
  names: Names;
  onRevise: (request: string) => void;
  onShowVersion: (index: number) => void;
}) {
  const reduce = useReducedMotion();
  const nameOf = (id: string) => o.members.find((m) => m.id === id)?.name ?? names.talent(id);
  const roles = o.reasons.find((r) => r.component === "roles");
  const skills = o.reasons.find((r) => r.component === "skills");
  const matchedSkills = skills?.component === "skills" ? skills.params.matchedSkillIds : [];
  const missingSkills = skills?.component === "skills" ? skills.params.missingSkillIds : [];
  const showRoles = (roles?.applicable ?? false) || (skills?.applicable ?? false);
  const expansion = o.audienceExpansion.filter((a) => a.segmentIds.length > 0);
  const roleWords = (list: readonly string[]) => names.list(list.map((r) => names.enumLabel("role", r)));
  // Per member when the members of a group for a Project do not fit the same Roles.
  const perMemberFits = differingFits(o);
  const delays = routeDelays(o.connectionPaths);

  return (
    <div>
      <div className="flex items-end justify-between gap-4 pb-6">
        <p className="max-w-64 text-xs text-text-subtle">{t("card.scoreNote")}</p>
        <ScoreMark score={o.score} size="2xl" count />
      </div>

      {o.connectionPaths.length > 0 && (
        <Block title={t("card.connected")}>
          <div className="flex flex-col gap-5">
            {o.connectionPaths.map((p, i) => (
              <RouteView key={i} path={p} delay={delays[i]} o={o} meta={meta} t={t} names={names} reduce={!!reduce} />
            ))}
          </div>
        </Block>
      )}

      {aiOn && (
        <Block title={t("card.pitch")} id="pitch">
          <div className="mb-3 flex items-center justify-between gap-3">
            <Badge>{t("card.aiLabel")}</Badge>
            {pitch?.status === "ready" && pitch.versions.length > 1 && (
              <div className="flex items-center gap-1 text-xs text-text-muted">
                <Button variant="ghost" size="sm" aria-label={t("card.pitchPrevious")} disabled={pitch.shown === 0} onClick={() => onShowVersion(pitch.shown - 1)}>
                  <ChevronLeft aria-hidden className="size-4" />
                </Button>
                <span className="tabular">{t("card.pitchVersion", { n: pitch.shown + 1, total: pitch.versions.length })}</span>
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label={t("card.pitchNext")}
                  disabled={pitch.shown === pitch.versions.length - 1}
                  onClick={() => onShowVersion(pitch.shown + 1)}
                >
                  <ChevronRight aria-hidden className="size-4" />
                </Button>
              </div>
            )}
          </div>
          {(!pitch || pitch.status === "loading") && (
            <div className="flex flex-col gap-2" aria-busy>
              <Skeleton className="h-6 w-3/4" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-5/6" />
              <Skeleton className="h-4 w-2/3" />
            </div>
          )}
          {pitch?.status === "error" && <Notice kind="error">{t(`errors.${pitch.code}` as "errors.internal")}</Notice>}
          {pitch?.status === "ready" && (
            <div>
              <div className={`transition-opacity duration-(--duration-base) ${pitch.revising ? "opacity-50" : ""}`} aria-busy={pitch.revising}>
                <h4 className="text-lg font-semibold text-balance">{pitch.versions[pitch.shown].title}</h4>
                <p className="mt-2 text-base text-text-muted">{pitch.versions[pitch.shown].text}</p>
              </div>
              {pitch.revising && (
                <div className="mt-3 flex items-center gap-3 text-xs font-medium text-text-muted">
                  <span>{t("card.pitchWriting")}</span>
                  <span className="h-0.5 flex-1 overflow-hidden rounded-full bg-meter-track">
                    <span className="composer-sweep block h-full w-1/2" />
                  </span>
                </div>
              )}
              {pitch.reviseError && (
                <div className="mt-3">
                  <Notice kind="error">{t(`errors.${pitch.reviseError}` as "errors.internal")}</Notice>
                </div>
              )}
              <PitchRequests t={t} newIdea={!!o.ideaType} disabled={pitch.revising} onRevise={onRevise} />
            </div>
          )}
        </Block>
      )}

      {o.assignments && <Block title={t("history.assigned")}>
        {o.assignments.map(({ talentId, role }) => (
          <p key={talentId}>{nameOf(talentId)} · {names.enumLabel("role", role)}</p>
        ))}
      </Block>}
      <Block title={t("card.whyScore")}>
        <ul className="flex flex-col gap-4">
          {o.reasons.map((r, i) => (
            <li key={r.component} className={r.applicable ? "" : "text-text-subtle"}>
              <div className="flex items-baseline justify-between gap-4 text-xs">
                <span className={r.applicable ? "text-text-muted" : ""}>{t(`reason.${r.component}.label`)}</span>
                {r.applicable && (
                  <span className="tabular text-text-muted">{t("card.points", { points: r.points, maxPoints: r.maxPoints })}</span>
                )}
              </div>
              <p className={`mt-1 text-base ${r.applicable ? "" : "text-text-subtle"}`}>{reasonSentence(r, o, names)}</p>
              {r.applicable && (
                <div className="mt-2 h-0.5 overflow-hidden rounded-full bg-meter-track">
                  <motion.div
                    className="h-full origin-left bg-meter-fill"
                    style={{ width: `${(r.points / r.maxPoints) * 100}%` }}
                    initial={reduce ? false : { scaleX: 0 }}
                    animate={{ scaleX: 1 }}
                    transition={{ duration: 0.24, delay: reduce ? 0 : 0.1 + i * 0.04, ease: [0.22, 1, 0.36, 1] }}
                  />
                </div>
              )}
            </li>
          ))}
        </ul>
      </Block>

      {showRoles && (
        <Block title={t("card.rolesSkills")}>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-base">
            {perMemberFits ? (
              <>
                <dt className="text-text-subtle">{t("card.fitsLabel")}</dt>
                <dd>
                  <ul className="flex flex-col gap-1">
                    {perMemberFits.map((item) => (
                      <li key={item.talentId}>
                        <span className="text-text-subtle">{nameOf(item.talentId)}: </span>
                        {item.roles.length > 0 ? roleWords(item.roles) : <span className="text-text-muted">{t("card.fitsNone")}</span>}
                      </li>
                    ))}
                  </ul>
                </dd>
              </>
            ) : (
              o.fitsRoles.length > 0 && (
                <>
                  <dt className="text-text-subtle">{t("card.fitsLabel")}</dt>
                  <dd>{roleWords(o.fitsRoles)}</dd>
                </>
              )
            )}
            {matchedSkills.length > 0 && (
              <>
                <dt className="text-text-subtle">{t("card.hasLabel")}</dt>
                <dd>{names.list(matchedSkills.map(names.skill))}</dd>
              </>
            )}
            {missingSkills.length > 0 && (
              <>
                <dt className="text-text-subtle">{t("card.missingLabel")}</dt>
                <dd className="text-text-muted">{names.list(missingSkills.map(names.skill))}</dd>
              </>
            )}
          </dl>
        </Block>
      )}

      {expansion.length > 0 && (
        <Block title={t("card.newAudience")}>
          <ul className="flex flex-col gap-2 text-base">
            {expansion.map((a) => (
              <li key={a.talentId}>{t("card.brings", { name: nameOf(a.talentId), segments: names.list(a.segmentIds.map(names.segment)) })}</li>
            ))}
          </ul>
        </Block>
      )}

      <Block title={t("card.persona")}>
        <ul className="flex flex-col gap-2 text-base">
          {o.members.map((m) => {
            const parts = [
              m.energyLevel && names.enumLabel("energyLevel", m.energyLevel),
              m.energyType && names.enumLabel("energyType", m.energyType),
              m.communicationStyle && names.enumLabel("communicationStyle", m.communicationStyle),
              m.reach != null && `${t("card.reach", { reach: formatReach(m.reach, names.lang) })}${m.reachTrend ? `, ${names.enumLabel("trend", m.reachTrend).toLowerCase()}` : ""}`,
            ].filter(Boolean);
            return (
              <li key={m.id}>
                {o.members.length > 1 && <span className="text-text-subtle">{m.name}: </span>}
                {parts.join(" · ")}
              </li>
            );
          })}
        </ul>
      </Block>

      {o.risks.length > 0 && (
        <Block title={t("card.risks")}>
          <div className="flex flex-col gap-2">
            {o.risks.map((r, i) => (
              <Notice key={i} kind="risk">
                {riskSentence(r, names)}
              </Notice>
            ))}
          </div>
        </Block>
      )}

      {o.unknowns.length > 0 && (
        <Block title={t("card.unknowns")}>
          <div className="flex flex-col gap-2">
            {o.unknowns.map((u, i) => (
              <Notice key={i} kind="unknown">
                {unknownSentence(u, names)}
              </Notice>
            ))}
          </div>
        </Block>
      )}
    </div>
  );
}
