'use client';

import DocSheet from '@/components/doc/DocSheet';

/** 예시를 채운 첫 쪽 축소판 */
export default function Preview({ styles, html }: { styles: string; html: string }) {
  return <DocSheet styles={styles} html={html} variant="thumb" />;
}
