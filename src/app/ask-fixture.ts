/*
  TEMPORARY AI stand-ins only: delete when POST /api/ai/interpret and
  POST /api/ai/pitch exist. Meta and Opportunities already run on the real
  API routes (/api/meta and /api/opportunities).
*/
import projects from "../../data/seed/projects.json";
import talents from "../../data/seed/talents.json";
import type { Pitch } from "@/shared/api";
import type { Opportunity } from "@/shared/opportunity";
import { fillQueryDefaults, type Query } from "@/shared/query";

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

/** Stand-in for POST /api/ai/interpret: recognises the demo questions only. */
export function interpretFixture(text: string): { query: Query; warnings: { code: string; params: { name: string } }[] } {
  const t = norm(text);
  if (t.includes("trei") || t.includes("three")) {
    return {
      query: fillQueryDefaults({
        resultType: "groups",
        groupSize: 3,
        differentDivisions: true,
        collaboration: "never_worked",
        projectType: "video_series",
        goal: "balanced",
      }),
      warnings: [],
    };
  }
  if (t.includes("brizzo")) {
    return { query: fillQueryDefaults({ anchorType: "brand", anchorId: "brd_brizzo_fizz" }), warnings: [] };
  }
  const project = projects.find((p) => t.includes(norm(p.title).split(" cu ")[0]));
  if (project) {
    return {
      query: fillQueryDefaults({
        anchorType: "project",
        anchorId: project.id,
        periodStart: t.includes("luna viitoare") || t.includes("next month") ? "2027-01-01" : null,
        periodEnd: t.includes("luna viitoare") || t.includes("next month") ? "2027-01-31" : null,
        roles: t.includes("invitat") || t.includes("guest") ? ["guest"] : [],
      }),
      warnings: [],
    };
  }
  const talent = talents.find((x) => t.includes(norm(x.name)));
  if (talent) return { query: fillQueryDefaults({ anchorType: "talent", anchorId: talent.id }), warnings: [] };
  return { query: fillQueryDefaults({}), warnings: [] };
}

/** Stand-in for POST /api/ai/pitch. */
export function pitchFixture(o: Opportunity, lang: "ro" | "en"): Pitch {
  const names = o.members.map((m) => m.name).join(lang === "ro" ? " și " : " and ");
  return lang === "ro"
    ? {
        title: `${names}, o alegere care aduce public nou`,
        text: `${names} se potrivește cu tonul formatului și aduce un public pe care formatul încă nu îl atinge. Legătura prin colaboratori comuni face primul contact ușor.`,
        nextSteps: ["Verifică disponibilitatea pentru ianuarie", "Discută onorariul cu managementul", "Propune o temă de episod"],
      }
    : {
        title: `${names}, a pick that brings new audience`,
        text: `${names} fits the tone of the format and brings an audience the format does not reach yet. A shared collaborator makes the first contact easy.`,
        nextSteps: ["Check availability for January", "Discuss the fee with management", "Propose an episode theme"],
      };
}
