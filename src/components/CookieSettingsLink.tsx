'use client';

import type { CSSProperties } from 'react';
import { ASKS_CONSENT, CONSENT_EVENT } from '@/lib/analytics';

/** 쿠키 선택을 바꾸는 링크. 언제든 거부로 돌릴 수 있어야 한다 */
export default function CookieSettingsLink({ label, style }: { label: string; style?: CSSProperties }) {
  if (!ASKS_CONSENT) return null;
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new Event(CONSENT_EVENT))}
      style={{ padding: 0, border: 0, background: 'none', font: 'inherit', color: 'inherit', cursor: 'pointer', ...style }}
    >
      {label}
    </button>
  );
}
