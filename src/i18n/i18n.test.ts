import { describe, expect, it } from "vitest";
import { scopeReasonSchema } from "@/shared/api";
import en from "../../messages/en.json";
import ro from "../../messages/ro.json";
import { formatMoney, formatReach } from "./format";
import { translate } from "./translate";

// Copied from data-model.md, query-spec.md, api.md and engine.md.
// TODO: read these from the Zod enums in src/shared/ once they exist.
const ENUMS: Record<string, string[]> = {
  talentType: ["singer", "youtuber", "tiktoker", "producer", "actor", "director", "host"],
  projectType: ["song", "music_video", "video_series", "episode", "festival", "live_show", "film", "brand_campaign"],
  projectStatus: ["proposed", "active", "finished"],
  role: ["lead", "featured", "host", "co_host", "guest", "comedian", "mentor", "challenge_maker", "producer", "director"],
  platform: ["youtube", "tiktok", "instagram", "tv", "live"],
  energyLevel: ["low", "medium", "high"],
  energyType: ["calm", "playful", "intense", "warm"],
  communicationStyle: ["serious", "comic", "mixed"],
  trend: ["rising", "stable", "falling"],
  ageBand: ["under_18", "18_24", "25_34", "35_44", "45_plus"],
  geography: ["urban", "rural", "national", "diaspora", "international"],
  proposalAction: ["add", "edit", "remove"],
  proposalEntity: ["unavailability", "talent", "project", "restriction"],
  proposalStatus: ["pending", "approved", "rejected"],
  proposalOrigin: ["ai", "form"],
  anchorType: ["talent", "project", "brand", "genre", "segment"],
  resultType: ["people", "groups", "projects", "ideas"],
  goal: ["new_audience", "similar_audience", "balanced"],
  collaboration: ["never_worked", "worked_before", "any"],
};
const ERROR_CODES = ["invalid_request", "not_found", "already_decided", "proposal_stale", "ai_unreachable", "ai_invalid_output", "ai_timeout", "internal"];
const WARNING_CODES = ["anchor_unavailable", "unknown_name", "stand_in", "unknown_start", "out_of_scope", ...scopeReasonSchema.options];
const RISK_CODES = ["over_budget", "brand_category_conflict", "reach_gap", "recent_collaboration"];
const UNKNOWN_CODES = ["audience_missing", "fee_missing", "availability_not_checked"];
const COMPONENTS = ["audience", "connection", "skills", "roles", "genre", "experience", "platform", "home"];

describe("message files", () => {
  it("have exactly the same keys", () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(ro).sort());
  });

  it("have no empty text", () => {
    for (const file of [ro, en]) {
      for (const [key, text] of Object.entries(file)) expect(text.trim(), key).not.toBe("");
    }
  });

  it("cover every allowed value and code", () => {
    const required = [
      ...Object.entries(ENUMS).flatMap(([name, values]) => values.map((v) => `enum.${name}.${v}`)),
      ...ERROR_CODES.map((c) => `errors.${c}`),
      ...WARNING_CODES.map((c) => `warnings.${c}`),
      ...RISK_CODES.map((c) => `risk.${c}`),
      ...UNKNOWN_CODES.map((c) => `unknown.${c}`),
      ...COMPONENTS.map((c) => `reason.${c}.label`),
      "reason.notApplicable",
    ];
    const missing = required.filter((key) => !(key in ro));
    expect(missing).toEqual([]);
  });

  it("uses no glossary jargon on Ask screens in either language", () => {
    const skipPrefixes = ["edit.", "proposal.", "landing.", "pages."];
    const skipKeys = new Set([
      "ask.example1", // English verb "reach a new audience"
      "results.dataVersion", // Not rendered on Ask
    ]);
    const forbidden = /\b(talent\w*|query|anchor|segment\w*|reach|punctaj\w*)\b/i;
    for (const [lang, file] of [["ro", ro], ["en", en]] as const) {
      const violations: string[] = [];
      for (const [key, raw] of Object.entries(file)) {
        if (skipPrefixes.some((p) => key.startsWith(p)) || skipKeys.has(key)) continue;
        const visible = raw.replace(/\{[^}]+\}/g, "");
        if (forbidden.test(visible)) violations.push(`${lang}:${key}=${raw}`);
      }
      expect(violations).toEqual([]);
    }
  });
});

describe("translate", () => {
  it("fills params and keeps unknown ones visible", () => {
    expect(translate("ro", "unknown.fee_missing", { name: "Selly" })).toBe("Onorariu necunoscut: Selly");
    expect(translate("en", "unknown.fee_missing")).toBe("Fee not known: {name}");
  });
});

describe("format", () => {
  it("shortens Reach", () => {
    expect(formatReach(950, "en")).toBe("950");
    expect(formatReach(850_000, "en")).toBe("850K");
    expect(formatReach(1_234, "en")).toBe("1.2K");
    expect(formatReach(1_200_000, "en")).toBe("1.2M");
    expect(formatReach(1_200_000, "ro")).toBe("1,2M");
    expect(formatReach(999_990, "en")).toBe("1M");
  });

  it("shows money as whole euros", () => {
    expect(formatMoney(6000, "en")).toBe("€6,000");
    expect(formatMoney(6000.4, "ro")).toMatch(/^6\.000\s€$/);
  });
});
