"use client";

import { motion, useReducedMotion } from "motion/react";
import type { ReactNode } from "react";
import type { Answer, Meta, Pitch } from "@/shared/api";
import type { Opportunity } from "@/shared/opportunity";
import type { Translate } from "@/app/providers";
import { formatReach } from "@/i18n/format";
import { reasonSentence, riskSentence, unknownSentence, type Names } from "@/i18n/sentences";
import { Badge } from "./Badge";
import { divisionVar } from "./division";
import { Notice } from "./Notice";
import { divisionIndexOf } from "./OpportunityCard";
import { ScoreMark } from "./ScoreMark";
import { Skeleton } from "./Skeleton";

export type PitchState = { status: "loading" } | { status: "ready"; pitch: Pitch } | { status: "error"; code: string };

/** A sphere like the ones on the Disc, in a Division colour. */
export function Sphere({ divisionIndex, label, size = "md" }: { divisionIndex: number; label: string; size?: "md" | "lg" }) {
  const c = divisionVar(divisionIndex);
  return (
    <span
      aria-hidden
      className={`grid shrink-0 place-items-center rounded-full font-semibold text-text shadow-float ${size === "lg" ? "size-11 text-xs" : "size-9 text-xs"}`}
      style={{
        background: `radial-gradient(circle at 34% 28%, color-mix(in srgb, ${c} 55%, var(--color-text)) 0%, ${c} 26%, color-mix(in srgb, ${c} 62%, var(--color-stage)) 74%, color-mix(in srgb, ${c} 38%, var(--color-stage)) 100%)`,
        textShadow: "0 1px 2px color-mix(in srgb, var(--color-stage) 60%, transparent)",
      }}
    >
      {label}
    </span>
  );
}

const initials = (name: string) =>
  name
    .replace(/\(.*\)/, "")
    .split(/[\s-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();

/**
 * One Connection Path drawn as a vertical route: one row per Talent with its
 * Division sphere, name and Division; between them, an animated line in the
 * gradient of their Divisions with the full Project title beside it.
 */
function RouteView({
  path,
  index,
  o,
  meta,
  t,
  names,
  reduce,
}: {
  path: Opportunity["connectionPaths"][number];
  index: number;
  o: Opportunity;
  meta: Meta;
  t: Translate;
  names: Names;
  reduce: boolean;
}) {
  const ids = path.distance === 2 && path.viaTalentId ? [path.fromId, path.viaTalentId, path.toId] : [path.fromId, path.toId];
  const links = path.distance === null ? [null] : path.projectIds;
  const talentOf = (id: string) => meta.talents.find((x) => x.id === id);
  const divOf = (id: string) => divisionIndexOf(meta, talentOf(id)?.divisionId ?? "");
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
  const base = 0.18 + index * 0.45;

  return (
    <figure>
      <figcaption className="sr-only">{sentence}</figcaption>
      <div aria-hidden className="flex flex-col">
        {ids.map((id, i) => {
          const isBridge = path.distance === 2 && i === 1;
          const divName = divNameOf(id);
          return (
            <div key={id}>
              <motion.div
                className="flex items-center gap-3"
                initial={reduce ? false : { opacity: 0, x: -6 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.24, delay: reduce ? 0 : base + i * 0.28, ease: [0.22, 1, 0.36, 1] }}
              >
                <div className="flex w-10 shrink-0 justify-center">
                  <Sphere divisionIndex={divOf(id)} label={initials(names.talent(id))} size="md" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className={`truncate text-base ${inAnswer(id) ? "font-semibold text-text" : isBridge ? "font-medium text-text" : "font-medium text-text-muted"}`}>
                    {names.talent(id)}
                  </div>
                  {divName && <div className="truncate text-xs text-text-subtle">{divName}</div>}
                </div>
              </motion.div>

              {i < ids.length - 1 && (
                <div className="flex items-stretch gap-3 py-1">
                  <div className="flex w-10 shrink-0 justify-center">
                    {links[i] === null ? (
                      <motion.span
                        className="block min-h-8 w-0 border-l border-dashed border-text-subtle"
                        initial={reduce ? false : { opacity: 0 }}
                        animate={{ opacity: 1 }}
                        transition={{ duration: 0.5, delay: reduce ? 0 : base + 0.16 }}
                      />
                    ) : (
                      <span className="relative block min-h-9 w-0.5 overflow-hidden rounded-full bg-meter-track">
                        <motion.span
                          className="absolute inset-0 origin-top"
                          style={{ background: `linear-gradient(180deg, ${divisionVar(divOf(id))}, ${divisionVar(divOf(ids[i + 1]))})` }}
                          initial={reduce ? false : { scaleY: 0 }}
                          animate={{ scaleY: 1 }}
                          transition={{ duration: 0.48, delay: reduce ? 0 : base + i * 0.28 + 0.12, ease: [0.22, 1, 0.36, 1] }}
                        />
                      </span>
                    )}
                  </div>
                  <motion.div
                    className="flex min-w-0 flex-1 items-center py-1"
                    initial={reduce ? false : { opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ duration: 0.24, delay: reduce ? 0 : base + i * 0.28 + 0.35 }}
                  >
                    {links[i] ? (
                      <span
                        title={names.project(links[i]!)}
                        className="inline-block max-w-full rounded-control border border-line bg-panel px-2.5 py-1 text-xs text-text-muted"
                      >
                        {names.project(links[i]!)}
                      </span>
                    ) : (
                      <span className="text-xs text-text-subtle">{t("card.pathNone")}</span>
                    )}
                  </motion.div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </figure>
  );
}

function Block({ title, children, id }: { title: string; children: ReactNode; id?: string }) {
  return (
    <section id={id} className="border-t border-line py-6">
      <h3 className="mb-4 text-xs font-medium text-text-subtle">{title}</h3>
      {children}
    </section>
  );
}

/** Title of the panel: members with type, Division, External; the Anchor above. */
export function CardDetailTitle({ o, answer, meta, t, names }: { o: Opportunity; answer: Answer; meta: Meta; t: Translate; names: Names }) {
  return (
    <div>
      {answer.anchor && <p className="mb-2 truncate text-xs text-text-subtle">{t("card.forAnchor", { name: answer.anchor.name })}</p>}
      <h2 className="text-xl font-semibold text-balance">{o.members.map((m) => m.name).join(" · ")}</h2>
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-2 text-xs text-text-muted">
        {o.members.map((m) => (
          <span key={m.id} className="inline-flex items-center gap-2">
            <span className="size-2 shrink-0 rounded-full" style={{ background: divisionVar(divisionIndexOf(meta, m.divisionId)) }} />
            {o.members.length > 1 && <span className="text-text">{m.name}</span>}
            <span>{names.enumLabel("talentType", m.type)}</span>
            <span className="text-text-subtle">{m.divisionName}</span>
            {m.isExternal && <Badge>{t("card.external")}</Badge>}
          </span>
        ))}
      </div>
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
}: {
  o: Opportunity;
  meta: Meta;
  aiOn: boolean;
  pitch: PitchState | undefined;
  t: Translate;
  names: Names;
}) {
  const reduce = useReducedMotion();
  const nameOf = (id: string) => o.members.find((m) => m.id === id)?.name ?? names.talent(id);
  const roles = o.reasons.find((r) => r.component === "roles");
  const skills = o.reasons.find((r) => r.component === "skills");
  const matchedSkills = skills?.component === "skills" ? skills.params.matchedSkillIds : [];
  const missingSkills = skills?.component === "skills" ? skills.params.missingSkillIds : [];
  const showRoles = (roles?.applicable ?? false) || (skills?.applicable ?? false);
  const expansion = o.audienceExpansion.filter((a) => a.segmentIds.length > 0);

  return (
    <div>
      <div className="flex items-end justify-between gap-4 pb-6">
        <p className="max-w-64 text-xs text-text-subtle">{t("card.scoreNote")}</p>
        <ScoreMark score={o.score} size="2xl" count />
      </div>

      {o.connectionPaths.length > 0 && (
        <Block title={t("card.connected")}>
          <div className="flex flex-col gap-6">
            {o.connectionPaths.map((p, i) => (
              <RouteView key={i} path={p} index={i} o={o} meta={meta} t={t} names={names} reduce={!!reduce} />
            ))}
          </div>
        </Block>
      )}

      {aiOn && (
        <Block title={t("card.pitch")} id="pitch">
          <div className="mb-3">
            <Badge>{t("card.aiLabel")}</Badge>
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
              <h4 className="text-lg font-semibold text-balance">{pitch.pitch.title}</h4>
              <p className="mt-2 text-base text-text-muted">{pitch.pitch.text}</p>
              {pitch.pitch.nextSteps.length > 0 && (
                <ol className="mt-4 flex flex-col gap-2">
                  {pitch.pitch.nextSteps.map((s, i) => (
                    <li key={i} className="grid grid-cols-[1.5rem_1fr] text-base">
                      <span className="tabular text-text-subtle">{i + 1}.</span>
                      <span>{s}</span>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          )}
        </Block>
      )}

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
            {o.fitsRoles.length > 0 && (
              <>
                <dt className="text-text-subtle">{t("card.fitsLabel")}</dt>
                <dd>{names.list(o.fitsRoles.map((r) => names.enumLabel("role", r)))}</dd>
              </>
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
