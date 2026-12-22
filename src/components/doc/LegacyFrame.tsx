'use client';

import { useI18n } from '@/i18n/I18nProvider';
import { useMemo } from 'react';

/** 예전(AI 생성) 양식의 완결 HTML을 A4 미리보기로 보여 준다. 쪽 경계와 폭 맞춤을 덧씌운다. */
const SHEET = `<style id="sw-sheet">
html{background:#E3E6E6}
body{background:#E3E6E6!important;padding:24px 24px 64px!important;display:flex!important;justify-content:center!important;align-items:flex-start!important}
.page{flex:none;box-shadow:0 0 0 1px rgba(15,17,17,.10),0 4px 12px rgba(15,17,17,.12)!important;background-color:#FFFFFF;background-image:repeating-linear-gradient(to bottom,transparent 0,transparent calc(297mm - 1px),#C9CDCD calc(297mm - 1px),#C9CDCD 297mm)}
</style>
<script>(function(){function fit(){var p=document.querySelector('.page');if(!p)return;var a=window.innerWidth-48;var w=p.offsetWidth;document.body.style.zoom=w>a?String(a/w):'1'}window.addEventListener('resize',fit);document.addEventListener('DOMContentLoaded',fit);fit()})();</script>`;

function withSheet(html: string): string {
  return html.includes('</head>') ? html.replace('</head>', `${SHEET}</head>`) : SHEET + html;
}

export default function LegacyFrame({ html }: { html: string }) {
  const { t } = useI18n();
  const src = useMemo(() => {
    const blob = new Blob([withSheet(html)], { type: 'text/html; charset=utf-8' });
    return URL.createObjectURL(blob);
  }, [html]);
  return <iframe src={src} title={t.legacy.frame} style={{ display: 'block', width: '100%', height: '100%', border: 'none' }} />;
}
