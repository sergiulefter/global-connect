import en from "../../messages/en.json";
import ro from "../../messages/ro.json";

export const LANGS = ["ro", "en"] as const;
export type Lang = (typeof LANGS)[number];
export const DEFAULT_LANG: Lang = "ro";

// ro.json is the reference; the key-parity test keeps en.json identical.
export type MessageKey = keyof typeof ro;

export const MESSAGES: Record<Lang, Record<MessageKey, string>> = { ro, en };

export function isLang(value: unknown): value is Lang {
  return typeof value === "string" && (LANGS as readonly string[]).includes(value);
}
