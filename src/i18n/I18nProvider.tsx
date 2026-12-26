'use client';

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import type { Jurisdiction } from '@/engine/regions';
import { MESSAGES, type Lang, type Messages } from './messages';
import { LANG_COOKIE, PREF_MAX_AGE, REGION_COOKIE, homePathFor, langOfCountry, serializeRegion, type Prefs } from './prefs';

interface I18nValue {
  lang: Lang;
  t: Messages;
  jurisdiction: Jurisdiction;
  setLang: (l: Lang) => void;
  /** 나라가 바뀌면 화면 언어도 그 나라 언어로 바꾼다 */
  setJurisdiction: (j: Jurisdiction) => void;
}

const Ctx = createContext<I18nValue | null>(null);

function writeCookie(name: string, value: string) {
  document.cookie = `${name}=${encodeURIComponent(value)}; path=/; max-age=${PREF_MAX_AGE}; samesite=lax`;
}

export function I18nProvider({ initial, children }: { initial: Prefs; children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(initial.lang);
  const [jurisdiction, setJ] = useState<Jurisdiction>(initial.jurisdiction);

  const applyLang = useCallback((l: Lang) => {
    setLangState(l);
    writeCookie(LANG_COOKIE, l);
    document.documentElement.lang = l;
    document.title = MESSAGES[l].meta.title;
    // /en에서 한국어로 바꾼 뒤 새로고침해도 고른 언어가 남게 한다
    const path = homePathFor(window.location.pathname, l);
    if (path) window.history.replaceState(null, '', path + window.location.search);
  }, []);

  const setJurisdiction = useCallback(
    (j: Jurisdiction) => {
      if (j.country !== jurisdiction.country) applyLang(langOfCountry(j.country));
      setJ(j);
      writeCookie(REGION_COOKIE, serializeRegion(j));
    },
    [applyLang, jurisdiction.country]
  );

  const value = useMemo<I18nValue>(() => ({ lang, t: MESSAGES[lang], jurisdiction, setLang: applyLang, setJurisdiction }), [lang, jurisdiction, applyLang, setJurisdiction]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useI18n(): I18nValue {
  const v = useContext(Ctx);
  if (!v) throw new Error('useI18n은 I18nProvider 안에서만 쓸 수 있어요');
  return v;
}
