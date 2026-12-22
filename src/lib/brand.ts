import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { brandLogo } from '@/lib/brand-logo';

/** 공유 이미지(ImageResponse)에 넣을 로고. 주소 대신 파일 내용을 바로 넣는다 */
export async function brandLogoData(lang?: string) {
  const logo = brandLogo(lang);
  const file = await readFile(join(process.cwd(), 'public', logo.src));
  return { ...logo, src: `data:image/png;base64,${file.toString('base64')}` };
}
