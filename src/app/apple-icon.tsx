import { ImageResponse } from 'next/og';

/** 아이폰 홈 화면 아이콘: 남색 바탕에 접힌 주황 문서 */
export const size = { width: 180, height: 180 };
export const contentType = 'image/png';

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#131921' }}>
        <svg width="96" height="115" viewBox="0 0 20 24">
          <path d="M2 0h11l7 7v15a2 2 0 0 1-2 2H2a2 2 0 0 1-2-2V2a2 2 0 0 1 2-2z" fill="#FF9900" />
          <path d="M13 0v5a2 2 0 0 0 2 2h5z" fill="#FFC266" />
          <rect x="4" y="11" width="10" height="2" rx="1" fill="#131921" />
          <rect x="4" y="15" width="12" height="2" rx="1" fill="#131921" />
        </svg>
      </div>
    ),
    { ...size }
  );
}
