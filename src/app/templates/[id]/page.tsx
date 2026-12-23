import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import SiteFooter from '@/components/layout/SiteFooter';
import { categoryLabel, getTemplate } from '@/engine/templates';
import { buildDoc } from '@/engine/build';
import { localePack } from '@/engine/locale';
import { renderHtmlParts } from '@/engine/render-html';
import { SAMPLE_VALUES } from '@/engine/samples';
import type { FieldDef } from '@/engine/types';
import { seoInfo, siteUrl } from '@/lib/template-seo';
import Preview from './Preview';
import { brandLogo } from '@/lib/brand-logo';
import css from '../templates.module.css';

type Props = { params: Promise<{ id: string }> };

const find = (id: string) => {
  const tpl = getTemplate(id);
  return tpl && !tpl.retired ? tpl : null;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const tpl = find((await params).id);
  if (!tpl) return {};
  const { title, description, lang } = seoInfo(tpl);
  const url = `/templates/${tpl.id}`;
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      type: 'article',
      siteName: lang === 'ko' ? '슈퍼워드' : 'SuperWord',
      title,
      description,
      url,
      locale: lang === 'ko' ? 'ko_KR' : lang === 'ja' ? 'ja_JP' : 'en_US',
    },
    twitter: { card: 'summary_large_image', title, description },
  };
}

export default async function TemplatePage({ params }: Props) {
  const tpl = find((await params).id);
  if (!tpl) notFound();
  const x = seoInfo(tpl);
  const { L } = x;
  const sheet = renderHtmlParts(buildDoc(tpl, SAMPLE_VALUES[tpl.id] ?? {}));
  // 폭 380px에 한 쪽만 보이게 한다. 미국 레터는 A4보다 짧다
  const { w, h } = localePack(tpl.locale).paper;
  const sheetHeight = Math.ceil((380 * h) / w);
  const groups = new Map<string, FieldDef[]>();
  for (const f of tpl.fields) groups.set(f.group ?? '', [...(groups.get(f.group ?? '') ?? []), f]);
  const start = `/?form=${tpl.id}&step=style`;
  const base = siteUrl();
  const crumbs = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: L.all, item: `${base}/templates` },
      { '@type': 'ListItem', position: 2, name: x.h1, item: `${base}/templates/${tpl.id}` },
    ],
  };

  const logo = brandLogo(x.lang);
  return (
    <div lang={x.lang}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(crumbs).replace(/</g, '\\u003c') }} />
      <header className={css.top}>
        <Link href="/">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={logo.src} width={logo.width} height={logo.height} alt={logo.alt} />
        </Link>
      </header>
      <main className={css.main}>
        <nav className={css.crumb}>
          <Link href="/templates">{L.all}</Link> / {categoryLabel(tpl.category, x.lang)} / {x.name}
        </nav>
        <div className={css.hero}>
          <div>
            <h1>{x.h1}</h1>
            <p className={css.lead}>{x.summary}</p>
            <Link className={css.cta} href={start}>
              {L.start}
            </Link>
            <p className={css.small}>{L.price}</p>
            {tpl.risk === 'high' && <p className={css.small}>{L.legal}</p>}

            <h2>{L.about}</h2>
            <ul className={css.list}>
              {x.about.map((a) => (
                <li key={a}>{a}</li>
              ))}
            </ul>

            {x.outline.length > 1 && (
              <>
                <h2>{L.outline}</h2>
                <ul className={css.list}>
                  {x.outline.map((o) => (
                    <li key={o}>{o}</li>
                  ))}
                </ul>
              </>
            )}

            <h2>{L.fields}</h2>
            {[...groups].map(([g, fields]) => (
              <section key={g}>
                {g && <h3>{g}</h3>}
                <p className={css.small}>{fields.map((f) => (f.required ? `${f.label} (${L.required})` : f.label)).join(', ')}</p>
              </section>
            ))}
          </div>
          <figure className={css.preview}>
            <div className={css.sheet} style={{ height: sheetHeight }}>
              <Preview styles={sheet.css} html={sheet.html} />
            </div>
            <figcaption>{L.preview(x.name)}</figcaption>
          </figure>
        </div>

        {x.related.length > 0 && (
          <>
            <h2>{L.related}</h2>
            <ul className={css.links}>
              {x.related.map((r) => (
                <li key={r.id}>
                  <Link href={`/templates/${r.id}`}>{seoInfo(r).h1}</Link>
                </li>
              ))}
            </ul>
          </>
        )}
      </main>
      <SiteFooter lang={x.lang} />
    </div>
  );
}
