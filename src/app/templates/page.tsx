import type { Metadata } from 'next';
import Link from 'next/link';
import SiteFooter from '@/components/layout/SiteFooter';
import { CATEGORIES, categoryLabel, templatesOf } from '@/engine/templates';
import { countryName, type Country } from '@/engine/regions';
import { getPrefs } from '@/i18n/server';
import { SEO_COUNTRIES, seoInfo, seoText } from '@/lib/template-seo';
import { brandLogo } from '@/lib/brand-logo';
import { shareCard } from '@/lib/share-card';
import css from './templates.module.css';

export async function generateMetadata(): Promise<Metadata> {
  const { lang } = await getPrefs();
  const L = seoText(lang);
  return {
    title: L.listTitle,
    description: L.listDesc,
    alternates: { canonical: '/templates' },
    openGraph: { type: 'website', siteName: 'SuperWord', title: L.listTitle, description: L.listDesc, url: '/templates', images: shareCard(lang) },
  };
}

/** 모든 양식 소개 페이지로 가는 목록. 검색 로봇이 양식 페이지를 찾는 길이기도 하다 */
export default async function TemplatesPage() {
  const { lang, jurisdiction } = await getPrefs();
  const L = seoText(lang);
  // 지금 기준 국가를 먼저 보여 준다
  const countries: Country[] = [...SEO_COUNTRIES].sort((a, b) => Number(b === jurisdiction.country) - Number(a === jurisdiction.country));
  const logo = brandLogo(lang);
  return (
    <>
      <header className={css.top}>
        <Link href="/">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={logo.src} width={logo.width} height={logo.height} alt={logo.alt} />
        </Link>
      </header>
      <main className={css.main}>
        <h1>{L.listH1}</h1>
        <p className={css.lead}>{L.listDesc}</p>
        {countries.map((country) => {
          const list = templatesOf(country);
          return (
            <section key={country}>
              <h2>{countryName(country, lang)}</h2>
              {CATEGORIES.filter((cat) => list.some((t) => t.category === cat.id)).map((cat) => (
                <div key={cat.id}>
                  <h3>{categoryLabel(cat.id, lang)}</h3>
                  <ul className={css.links}>
                    {list
                      .filter((t) => t.category === cat.id)
                      .map((t) => (
                        <li key={t.id}>
                          <Link href={`/templates/${t.id}`}>{seoInfo(t).h1}</Link>
                        </li>
                      ))}
                  </ul>
                </div>
              ))}
            </section>
          );
        })}
      </main>
      <SiteFooter lang={lang} />
    </>
  );
}
