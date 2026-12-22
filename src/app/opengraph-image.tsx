import { ImageResponse } from 'next/og';

/**
 * 링크 공유 미리보기(카카오톡, 슬랙, X 등). 빌드할 때 한 번 그려 둔다.
 * 왼쪽에 로고와 한 줄 소개, 오른쪽에 겹친 문서 묶음과 워드 파일 칩.
 */

export const alt = '슈퍼워드 | 실무에 바로 쓰는 문서 양식';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

const TITLE = ['실무에 바로 쓰는', '문서 양식'];
const LEAD = ['근로계약서, 견적서, 내용증명까지', '칸만 채우면 워드 파일로'];
const CHIP = '근로계약서.docx';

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

function Paper({ rotate, x, y, title }: { rotate: number; x: number; y: number; title?: string }) {
  return (
    <div
      style={{
        position: 'absolute',
        left: x,
        top: y,
        width: 300,
        height: 424,
        background: '#FFFFFF',
        borderRadius: 4,
        transform: `rotate(${rotate}deg)`,
        boxShadow: '0 18px 40px rgba(0,0,0,0.35)',
        display: 'flex',
        flexDirection: 'column',
        padding: '36px 30px',
        gap: 12,
      }}
    >
      {title ? (
        <div style={{ display: 'flex', justifyContent: 'center', fontSize: 22, fontWeight: 700, letterSpacing: 8, color: '#111', marginBottom: 12 }}>{title}</div>
      ) : (
        <div style={{ display: 'flex', alignSelf: 'center', width: 120, height: 12, borderRadius: 3, background: '#C8CDD0', marginBottom: 14 }} />
      )}
      {/* 표 한 칸 묶음 */}
      <div style={{ display: 'flex', flexDirection: 'column', border: '1.5px solid #8A9196' }}>
        {[0, 1, 2].map((r) => (
          <div key={r} style={{ display: 'flex', height: 26, borderTop: r ? '1px solid #C8CDD0' : 'none' }}>
            <div style={{ display: 'flex', width: 70, background: '#EEF0F0', borderRight: '1px solid #C8CDD0' }} />
            <div style={{ display: 'flex', alignItems: 'center', paddingLeft: 10 }}>
              <div style={{ display: 'flex', width: 90 + r * 20, height: 6, borderRadius: 2, background: r === 1 ? '#F5C451' : '#DADEE0' }} />
            </div>
          </div>
        ))}
      </div>
      {[92, 84, 88, 70, 86, 60].map((w, i) => (
        <div key={i} style={{ display: 'flex', width: `${w}%`, height: 6, borderRadius: 2, background: '#E3E6E6' }} />
      ))}
    </div>
  );
}

export default async function Image() {
  const text = `${TITLE.join('')}${LEAD.join('')}${CHIP}근로계약서SuperWord`;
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
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <svg width="44" height="53" viewBox="0 0 20 24">
              <path d="M2 0h11l7 7v15a2 2 0 0 1-2 2H2a2 2 0 0 1-2-2V2a2 2 0 0 1 2-2z" fill="#FF9900" />
              <path d="M13 0v5a2 2 0 0 0 2 2h5z" fill="#FFC266" />
              <rect x="4" y="11" width="10" height="2" rx="1" fill="#131921" />
              <rect x="4" y="15" width="12" height="2" rx="1" fill="#131921" />
            </svg>
            <div style={{ display: 'flex', fontSize: 46, fontWeight: 700, letterSpacing: -1 }}>
              <span style={{ color: '#FF9900' }}>Super</span>
              <span>Word</span>
            </div>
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

        {/* 오른쪽: 겹친 문서 묶음 */}
        <div style={{ display: 'flex', position: 'relative', flex: 1 }}>
          <Paper rotate={9} x={150} y={130} />
          <Paper rotate={-6} x={90} y={110} />
          <Paper rotate={2} x={120} y={95} title="근로계약서" />
          <div
            style={{
              position: 'absolute',
              left: 250,
              top: 470,
              display: 'flex',
              alignItems: 'center',
              gap: 12,
              padding: '10px 18px 10px 10px',
              background: '#FFFFFF',
              borderRadius: 12,
              boxShadow: '0 12px 28px rgba(0,0,0,0.35)',
              color: '#0F1111',
              fontSize: 24,
              fontWeight: 700,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: 36, height: 36, borderRadius: 6, background: '#185ABD', color: '#fff', fontSize: 22 }}>W</div>
            {CHIP}
          </div>
        </div>
      </div>
    ),
    { ...size, fonts }
  );
}
