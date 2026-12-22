/** 어두운 바탕에 놓는 로고. 일본어만 가타카나 로고를 쓰고, 한국어와 영어는 영문 로고를 쓴다 */
export function brandLogo(lang?: string) {
  return lang === 'ja'
    ? { src: '/brand/logo-ja-dark.png', width: 826, height: 160, alt: 'スーパーワード' }
    : { src: '/brand/logo-en-dark.png', width: 770, height: 160, alt: 'SuperWord' };
}
