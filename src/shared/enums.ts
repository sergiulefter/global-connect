import { z } from "zod";

// Allowed values of docs/01-architecture/data-model.md. The order of each
// list is the order of that table.

export const genderSchema = z.enum(["female", "male", "non_binary"]);
export const talentTypeSchema = z.enum([
  "singer",
  "youtuber",
  "tiktoker",
  "producer",
  "actor",
  "director",
  "host",
]);
export type TalentType = z.infer<typeof talentTypeSchema>;

export const projectTypeSchema = z.enum([
  "song",
  "music_video",
  "video_series",
  "episode",
  "festival",
  "live_show",
  "film",
  "brand_campaign",
]);
export type ProjectType = z.infer<typeof projectTypeSchema>;

export const projectStatusSchema = z.enum(["proposed", "active", "finished"]);
export type ProjectStatus = z.infer<typeof projectStatusSchema>;

export const roleSchema = z.enum([
  "lead",
  "featured",
  "host",
  "co_host",
  "guest",
  "comedian",
  "mentor",
  "challenge_maker",
  "producer",
  "director",
]);
export type Role = z.infer<typeof roleSchema>;
export const filmCastRoles: readonly Role[] = ["lead", "featured", "guest"];

export const platformSchema = z.enum(["youtube", "tiktok", "instagram", "tv", "live"]);
export type Platform = z.infer<typeof platformSchema>;

export const energyLevelSchema = z.enum(["low", "medium", "high"]);
export type EnergyLevel = z.infer<typeof energyLevelSchema>;

export const energyTypeSchema = z.enum(["calm", "playful", "intense", "warm"]);
export type EnergyType = z.infer<typeof energyTypeSchema>;

export const communicationStyleSchema = z.enum(["serious", "comic", "mixed"]);
export type CommunicationStyle = z.infer<typeof communicationStyleSchema>;

export const trendSchema = z.enum(["rising", "stable", "falling"]);
export type Trend = z.infer<typeof trendSchema>;

export const ageBandSchema = z.enum(["under_18", "18_24", "25_34", "35_44", "45_plus"]);
export type AgeBand = z.infer<typeof ageBandSchema>;

export const geographySchema = z.enum([
  "urban",
  "rural",
  "national",
  "diaspora",
  "international",
]);
export type Geography = z.infer<typeof geographySchema>;

export const proposalActionSchema = z.enum(["add", "edit", "remove"]);
export type ProposalAction = z.infer<typeof proposalActionSchema>;

export const proposalEntitySchema = z.enum(["unavailability", "talent", "project", "restriction"]);
export type ProposalEntity = z.infer<typeof proposalEntitySchema>;

export const proposalStatusSchema = z.enum(["pending", "approved", "rejected"]);
export type ProposalStatus = z.infer<typeof proposalStatusSchema>;

export const proposalOriginSchema = z.enum(["ai", "form"]);
export type ProposalOrigin = z.infer<typeof proposalOriginSchema>;

/** A text primary key. Prefixes (`tal_`, `prj_`...) are a Dataset convention. */
export const idSchema = z.string().min(1);

/** `YYYY-MM-DD`, a real calendar day. Such strings compare in date order. */
export const dateSchema = z.iso.date();

/** ISO 8601 in UTC. */
export const timestampSchema = z.iso.datetime();
