import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ImageResponse } from 'next/og';
import { brandLogoData } from '@/lib/brand';

/**
 * 링크 공유 미리보기(카카오톡, 슬랙, X 등). 빌드할 때 한 번 그려 둔다.
 * 왼쪽에 글자 로고와 한 줄 소개, 오른쪽에 문서를 겹친 로고(프로필 사진과 같은 그림).
 */

export const alt = '슈퍼워드 | 실무에 바로 쓰는 문서 양식';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

const TITLE = ['실무에 바로 쓰는', '문서 양식'];
const LEAD = ['근로계약서, 견적서, 내용증명까지', '칸만 채우면 워드 파일로'];
/** 로고 그림에서 글자가 시작하는 자리. 오른쪽에 큰 아이콘이 있어 왼쪽은 글자만 보인다 */
const WORDMARK_X = 188;
const WORDMARK_H = 72;

/** 쓰는 글자만 담은 Noto Sans KR을 받아 온다. 실패하면 기본 글꼴로 그린다 */
async function font(weight: 400 | 700, text: string): Promise<ArrayBuffer | null> {
  try {
    const css = await (await fetch(`https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@${weight}&text=${encodeURIComponent(text)}`)).text();
    const url = css.match(/src: url\((.+?)\) format\('(?:opentype|truetype)'\)/)?.[1];
    return url ? await (await fetch(url)).arrayBuffer() : null;
  } catch {
    return null;
  }
}

export default async function Image() {
  const logo = await brandLogoData();
  const mark = await readFile(join(process.cwd(), 'public/brand/mark-doc.png'));
  const scale = WORDMARK_H / logo.height;
  const text = `${TITLE.join('')}${LEAD.join('')}`;
  const [regular, bold] = await Promise.all([font(400, text), font(700, text)]);
  const fonts = [
    ...(regular ? [{ name: 'Noto Sans KR', data: regular, weight: 400 as const, style: 'normal' as const }] : []),
    ...(bold ? [{ name: 'Noto Sans KR', data: bold, weight: 700 as const, style: 'normal' as const }] : []),
  ];

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          background: 'linear-gradient(135deg, #1B2533 0%, #131921 60%, #0D1218 100%)',
          fontFamily: fonts.length ? 'Noto Sans KR' : 'sans-serif',
          color: '#FFFFFF',
          position: 'relative',
          overflow: 'hidden',
        }}
      >
        {/* 왼쪽: 로고와 소개 */}
        <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: '0 0 0 80px', width: 640 }}>
          <div style={{ display: 'flex', width: (logo.width - WORDMARK_X) * scale, height: WORDMARK_H, overflow: 'hidden' }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={logo.src} width={logo.width * scale} height={WORDMARK_H} style={{ marginLeft: -WORDMARK_X * scale }} alt="" />
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', marginTop: 44, fontSize: 64, lineHeight: 1.2, fontWeight: 700, letterSpacing: -1.5 }}>
            {TITLE.map((l) => (
              <span key={l}>{l}</span>
            ))}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', marginTop: 22, fontSize: 28, lineHeight: 1.45, color: '#C9D1D9', fontWeight: 400 }}>
            {LEAD.map((l) => (
              <span key={l}>{l}</span>
            ))}
          </div>
        </div>

        {/* 오른쪽: 문서를 겹친 로고 */}
        <div style={{ display: 'flex', flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`data:image/png;base64,${mark.toString('base64')}`} width={521} height={560} alt="" />
        </div>
      </div>
    ),
    { ...size, fonts }
  );
}
