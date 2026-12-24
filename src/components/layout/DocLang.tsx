'use client';

import { useRouter } from 'next/navigation';
import { useI18n } from '@/i18n/I18nProvider';
import { LANGS, type Lang } from '@/i18n/messages';

/** 약관 같은 문서 페이지에서 언어를 바꾸는 링크. 고른 언어는 사이트 전체에 적용된다 */
export default function DocLang({ lang }: { lang: Lang }) {
  const router = useRouter();
  const { t, setLang } = useI18n();
  return (
    <div role="group" aria-label={t.nav.language} style={{ display: 'flex', gap: 12 }}>
      {LANGS.map((l) => (
        <button
          key={l.id}
          type="button"
          lang={l.id}
          aria-pressed={l.id === lang}
          onClick={() => {
            setLang(l.id);
            // 문서는 서버에서 그리므로 새 언어로 다시 받아 온다
            router.refresh();
          }}
          style={{ padding: 0, border: 0, background: 'none', font: 'inherit', cursor: 'pointer', color: l.id === lang ? '#0F1111' : '#2162A1', fontWeight: l.id === lang ? 700 : 400 }}
        >
          {l.label}
        </button>
      ))}
    </div>
  );
}
