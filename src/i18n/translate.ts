import { MESSAGES, type Lang, type MessageKey } from "./messages";

export type MessageParams = Record<string, string | number>;

// A missing param stays visible as {name}, so a gap shows up on screen
// instead of silently producing a half sentence.
export function translate(lang: Lang, key: MessageKey, params?: MessageParams): string {
  const template = MESSAGES[lang][key] ?? key;
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in params ? String(params[name]) : match,
  );
}

// For keys built from data at runtime, e.g. enum.role.{value}.
export function isMessageKey(key: string): key is MessageKey {
  return key in MESSAGES.ro;
}
