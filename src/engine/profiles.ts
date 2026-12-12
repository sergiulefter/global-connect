import type { Profile } from "../shared/condition";
import type { ProjectType } from "../shared/enums";
import type { Component } from "../shared/opportunity";
import { MAX_POINTS } from "./values";

export type Weights = Record<Component, number>;
const profiles: Record<Exclude<Profile, "auto">, Weights> = {
  baseline: MAX_POINTS,
  music: { audience: 15, connection: 15, skills: 20, roles: 15, genre: 20, experience: 5, platform: 5, home: 5 },
  entertainment: { audience: 20, connection: 20, skills: 15, roles: 15, genre: 10, experience: 10, platform: 5, home: 5 },
  marketing: { audience: 35, connection: 10, skills: 15, roles: 10, genre: 5, experience: 10, platform: 10, home: 5 },
};

export function resolveProfile(profile: Profile, type: ProjectType | null) {
  if (profile !== "auto") return profile;
  if (!type) return "baseline";
  if (type === "brand_campaign") return "marketing";
  if (type === "song" || type === "music_video") return "music";
  return "entertainment";
}

export function weights(profile: Profile, type: ProjectType | null) {
  return profiles[resolveProfile(profile, type)];
}
