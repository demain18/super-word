import type { Metadata } from 'next';
import type { CSSProperties } from 'react';
import Link from 'next/link';
import type { Lang } from '@/i18n/messages';
import DocPage from '@/components/layout/DocPage';
import { getPrefs } from '@/i18n/server';
import { LEGAL_NOTICE } from './content';

export async function generateMetadata(): Promise<Metadata> {
  const { lang } = await getPrefs();
  const { title, notice } = LEGAL_NOTICE[lang];
  return { title: `${title} | Super Word`, description: notice.c[0] };
}

/** 조, 항, 호 번호를 그 언어의 법률 문서 관행대로 붙인다. 항이 하나면 번호를 뺀다(영문 제외) */
const MARKS: Record<Lang, { article: (n: number, h: string) => string; clause: (a: number, n: number, total: number) => string; item: (n: number) => string }> = {
  ko: { article: (n, h) => `제${n}조 (${h})`, clause: (_, n, total) => (total > 1 ? String.fromCharCode(0x245f + n) : ''), item: (n) => `${n}.` },
  en: { article: (n, h) => `${n}. ${h}`, clause: (a, n) => `${a}.${n}`, item: (n) => `(${String.fromCharCode(96 + n)})` },
  ja: { article: (n, h) => `第${n}条(${h})`, clause: (_, n, total) => (total > 1 ? `${n}.` : ''), item: (n) => `(${n})` },
};

const INK = '#0F1111';
const LINE = '#D5D9D9';
const row: CSSProperties = { display: 'flex', gap: 8 };
const mark = (w: number): CSSProperties => ({ flex: `0 0 ${w}px`, fontVariantNumeric: 'tabular-nums' });
const link: CSSProperties = { textDecoration: 'underline', textUnderlineOffset: 3, color: 'inherit' };

export default async function LegalNoticePage() {
  const { lang } = await getPrefs();
  const n = LEGAL_NOTICE[lang];
  const m = MARKS[lang];
  return (
    // 받기 화면에서 새 탭으로 열리므로 뒤로 가기 대신 홈 링크를 둔다
    <DocPage lang={lang} title={n.title} date={n.date} top={<Link href="/" style={link}>{n.home}</Link>}>
      <div role="note" style={{ marginBottom: 32, border: `1px solid ${INK}` }}>
        <p style={{ padding: '10px 24px', borderBottom: `1px solid ${INK}`, background: '#F3F4F4', textAlign: 'center', fontSize: 16, fontWeight: 700 }}>{n.notice.h}</p>
        <div style={{ display: 'grid', gap: 10, padding: '20px 24px' }}>
          {n.notice.c.map((c, i) => (
            <div key={c} style={{ ...row, fontWeight: i ? 600 : 700, fontSize: i ? 15 : 17 }}>
              <span style={mark(18)}>{i + 1}.</span>
              <span>{c}</span>
            </div>
          ))}
        </div>
      </div>

      <p>{n.intro}</p>

      {n.articles.map((a, ai) => (
        <section key={a.h} style={{ marginTop: 28, paddingTop: 26, borderTop: `1px solid ${LINE}` }}>
          <h2 style={{ fontSize: 17, fontWeight: 700, marginBottom: 12 }}>{m.article(ai + 1, a.h)}</h2>
          <div style={{ display: 'grid', gap: 10 }}>
            {a.c.map((c, ci) => {
              const no = m.clause(ai + 1, ci + 1, a.c.length);
              return (
                <div key={c.t} style={row}>
                  {no && <span style={mark(lang === 'en' ? 28 : 18)}>{no}</span>}
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <p style={{ fontWeight: c.strong ? 700 : 400 }}>{c.t}</p>
                    {c.li && (
                      <div style={{ display: 'grid', gap: 4, marginTop: 8 }}>
                        {c.li.map((l, li) => (
                          <div key={l} style={row}>
                            <span style={mark(24)}>{m.item(li + 1)}</span>
                            <span>{l}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </DocPage>
  );
}
