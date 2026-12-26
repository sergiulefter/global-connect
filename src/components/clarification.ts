import type { InterpretAnswer, Meta } from "@/shared/api";
import { platformSchema } from "@/shared/enums";
import type { Query } from "@/shared/query";

type Pending = { warnings: InterpretAnswer["warnings"]; nearest?: Query[]; refusedQuestion?: string; submitted?: Query };

export function scopeReason(ask: Pending) {
  return ask.warnings.find(w => w.code === "out_of_scope")?.params.reason;
}

const plain = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[.!?]+$/, "").trim();

// Short replies belong to the question just asked. Never interpret "second"
// as a result from the list behind an open choice.
export function clarificationReply(ask: Pending, text: string, meta: Meta) {
  const reason = scopeReason(ask);
  const reply = plain(text).replace(/^(?:doar |only |pe |on |pentru |for )/, "");
  if (reason === "guest_credits") {
    const choice = reply.replace(/[,;]/g, "").replace(/\s+/g, " ");
    if (/^(?:1|prima|first|each|both|both credits|both need a song and a music video|ambii|ambele|fiecare(?: cu o piesa si un videoclip)?)$/.test(choice)) return ask.nearest?.[0];
    if (/^(?:2|a doua|second|split|one each|separat|cate una|unul cu o piesa celalalt cu un videoclip|one with a song the other with a music video)$/.test(choice)) return ask.nearest?.[1];
  }
  if (reason === "collaboration_unit") {
    if (/^(?:1|prima|first|projects|shared projects|proiecte(?: comune)?)$/.test(reply)) return ask.nearest?.[0];
    if (/^(?:2|a doua|second|(?:distinct |different )?(?:people|partners|collaborators)|(?:persoane|parteneri|colaboratori)(?: diferit[ie])?)$/.test(reply)) return ask.nearest?.[1];
  }
  if ((reason !== "campaign_target" && reason !== "campaign_brief") || !ask.submitted || ask.nearest?.length) return;
  const platform = platformSchema.options.find(p => p === reply);
  const audience = meta.audienceSegments.find(s => [s.nameRo, s.nameEn].some(name => plain(name) === reply));
  if (!platform && !audience) return;
  return { ...ask.submitted, projectType: "brand_campaign" as const, unverified: [], platforms: platform ? [platform] : [], audienceSegmentIds: audience ? [audience.id] : [] };
}

// More descriptive audiences still need Interpret. A new search must
// never inherit an unrelated budget or a previous result selection.
export function campaignReply(ask: Pending, text: string) {
  const reason = scopeReason(ask);
  if ((reason !== "campaign_target" && reason !== "campaign_brief") || !ask.refusedQuestion) return;
  if (/[?]/.test(text) || /^(?:who|what|how|which|give|show|recommend|find|cine|ce|cum|care|unde|vreau|caut|arata|recomanda|da mi)\b/.test(plain(text))) return;
  const combined = ask.refusedQuestion + "\n" + text;
  if (combined.length <= 500) return combined;
}
