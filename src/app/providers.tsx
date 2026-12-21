"use client";

/*
  The one React context of stack.md: language, AI Switch, the current Query
  and the last three questions, kept in localStorage.
*/
import { createContext, useCallback, useContext, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { DEFAULT_LANG, isLang, type Lang, type MessageKey } from "@/i18n/messages";
import { translate, type MessageParams } from "@/i18n/translate";
import type { ModelProviderBody } from "@/shared/aiStatus";
import { parseQuery, type Query } from "@/shared/query";

interface Persisted {
  lang: Lang;
  aiOn: boolean;
  focusChat: boolean;
  query: Query | null;
  recentQuestions: string[];
}

const STORAGE_KEY = "global-connect";
const DEFAULTS: Persisted = { lang: DEFAULT_LANG, aiOn: true, focusChat: false, query: null, recentQuestions: [] };

let cache: Persisted | null = null;
const listeners = new Set<() => void>();

function readStorage(): Persisted {
  if (cache) return cache;
  try {
    const raw = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "{}") as Partial<Persisted>;
    const parsedQuery = raw.query ? parseQuery(raw.query) : null;
    cache = {
      lang: isLang(raw.lang) ? raw.lang : DEFAULTS.lang,
      aiOn: typeof raw.aiOn === "boolean" ? raw.aiOn : DEFAULTS.aiOn,
      focusChat: typeof raw.focusChat === "boolean" ? raw.focusChat : DEFAULTS.focusChat,
      query: parsedQuery?.success ? parsedQuery.query : null,
      recentQuestions: Array.isArray(raw.recentQuestions) ? raw.recentQuestions.slice(0, 3) : [],
    };
  } catch {
    cache = DEFAULTS;
  }
  return cache;
}

function writeStorage(patch: Partial<Persisted>) {
  cache = { ...readStorage(), ...patch };
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(cache));
  } catch {
    // Private mode or full storage: the state still lives for this visit.
  }
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
const noopSubscribe = () => () => {};

export type Translate = (key: MessageKey, params?: MessageParams) => string;

interface AppState extends Persisted {
  /** False during the server render and hydration, before localStorage is read. */
  restored: boolean;
  // The cookie is authoritative. Never persist a second choice in localStorage.
  provider: ModelProviderBody["provider"] | null;
  setProvider: (provider: ModelProviderBody["provider"] | null) => void;
  t: Translate;
  setLang: (lang: Lang) => void;
  setAiOn: (on: boolean) => void;
  setFocusChat: (focus: boolean) => void;
  savedQuery: Query | null;
  setQuery: (query: Query | null) => void;
  addRecentQuestion: (text: string) => void;
}

const AppContext = createContext<AppState | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const state = useSyncExternalStore(subscribe, readStorage, () => DEFAULTS);
  // Keep the active Query across route changes. A full reload offers the saved Query for manual resume.
  const [provider, setProvider] = useState<ModelProviderBody["provider"] | null>(null);
  const [query, setCurrentQuery] = useState<Query | null>(null);
  const setQuery = useCallback((next: Query | null) => {
    setCurrentQuery(next);
    writeStorage({ query: next });
  }, []);
  const restored = useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );

  useEffect(() => {
    document.documentElement.lang = state.lang;
  }, [state.lang]);

  const t = useCallback<Translate>((key, params) => translate(state.lang, key, params), [state.lang]);

  const value = useMemo<AppState>(
    () => ({
      ...state,
      restored,
      provider,
      setProvider,
      t,
      setLang: (lang) => writeStorage({ lang }),
      setAiOn: (aiOn) => writeStorage({ aiOn }),
      setFocusChat: (focusChat) => writeStorage({ focusChat }),
      savedQuery: state.query,
      query,
      setQuery,
      addRecentQuestion: (text) => {
        const rest = readStorage().recentQuestions.filter((q) => q !== text);
        writeStorage({ recentQuestions: [text, ...rest].slice(0, 3) });
      },
    }),
    [state, restored, provider, t, query, setQuery],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppState {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp outside AppProvider");
  return ctx;
}
