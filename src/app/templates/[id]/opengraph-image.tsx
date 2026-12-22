import { ImageResponse } from 'next/og';
import { getTemplate } from '@/engine/templates';
import { brandLogoData } from '@/lib/brand';
import { seoInfo } from '@/lib/template-seo';

/** 양식 페이지 공유 이미지: 양식 이름을 크게 */
export const alt = 'SuperWord';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

/** 쓰는 글자만 담은 글꼴을 받아 온다. 실패하면 기본 글꼴로 그린다 */
async function font(family: string, text: string): Promise<ArrayBuffer | null> {
  try {
    const css = await (await fetch(`https://fonts.googleapis.com/css2?family=${family}:wght@700&text=${encodeURIComponent(text)}`)).text();
    const url = css.match(/src: url\((.+?)\) format\('(?:opentype|truetype)'\)/)?.[1];
    return url ? await (await fetch(url)).arrayBuffer() : null;
  } catch {
    return null;
  }
}

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const tpl = getTemplate((await params).id);
  const x = tpl && !tpl.retired ? seoInfo(tpl) : null;
  const name = x?.h1 ?? 'SuperWord';
  const logo = await brandLogoData(x?.lang);
  const foot = 'Word (docx)';
  const data = await font(x?.lang === 'ja' ? 'Noto+Sans+JP' : 'Noto+Sans+KR', `${name}${foot}`);
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: 80, background: '#131921', color: '#fff', fontFamily: 'Noto' }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={logo.src} width={(logo.width / logo.height) * 72} height={72} alt="" />
        <div style={{ display: 'flex', fontSize: name.length > 22 ? 68 : 92, lineHeight: 1.25, wordBreak: 'keep-all' }}>{name}</div>
        <div style={{ display: 'flex', fontSize: 34, color: '#C9D1D9' }}>{foot}</div>
      </div>
    ),
    { ...size, fonts: data ? [{ name: 'Noto', data, weight: 700 as const, style: 'normal' as const }] : undefined }
  );
}
