import type { MetadataRoute } from 'next';
import { seoTemplates, siteUrl } from '@/lib/template-seo';

// 주소는 실행 환경 변수에서 읽으니 빌드할 때 굳히지 않는다
export const dynamic = 'force-dynamic';

export default function sitemap(): MetadataRoute.Sitemap {
  const base = siteUrl();
  return [{ url: `${base}/` }, { url: `${base}/templates` }, { url: `${base}/point` }, ...seoTemplates().map((t) => ({ url: `${base}/templates/${t.id}` }))];
}
