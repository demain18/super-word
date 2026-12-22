/** AI로 만드는 맞춤 양식의 언어. 문서 내용, 글꼴, 안내 문구가 모두 이 값을 따른다 */
export type DocLang = 'ko' | 'en' | 'ja';

export const docLang = (v: unknown): DocLang => (v === 'en' || v === 'ja' ? v : 'ko');

/** 언어별 워드 글꼴(양식 엔진의 src/engine/locale.ts와 같은 글꼴) */
export const DOC_FONTS: Record<DocLang, { sans: string; serif: string }> = {
  ko: { sans: '맑은 고딕', serif: '바탕' },
  en: { sans: 'Calibri', serif: 'Times New Roman' },
  ja: { sans: 'Yu Gothic', serif: 'Yu Mincho' },
};

/** 한국어 기본 글꼴만 언어에 맞게 바꾼다(사용자가 고른 글꼴은 그대로) */
export function fontFor(font: string, lang?: DocLang): string {
  if (!lang || lang === 'ko') return font;
  if (font === DOC_FONTS.ko.serif) return DOC_FONTS[lang].serif;
  return font === DOC_FONTS.ko.sans ? DOC_FONTS[lang].sans : font;
}

export const GEN_TEXT: Record<DocLang, Record<'generated' | 'generateFailed' | 'edited' | 'editFailed' | 'styled' | 'styleFailed' | 'untitled', string>> = {
  ko: {
    generated: '맞춤 양식을 생성했습니다.',
    generateFailed: '양식 생성에 실패했습니다. 다시 시도해주세요.',
    edited: '양식을 수정했습니다.',
    editFailed: '수정에 실패했습니다. 다시 시도해주세요.',
    styled: '스타일을 적용했습니다.',
    styleFailed: '스타일 적용에 실패했습니다. 다시 시도해주세요.',
    untitled: '문서 양식',
  },
  en: {
    generated: 'Your template is ready.',
    generateFailed: 'We could not create the template. Please try again.',
    edited: 'The template has been updated.',
    editFailed: 'We could not make that change. Please try again.',
    styled: 'The style has been applied.',
    styleFailed: 'We could not apply that style. Please try again.',
    untitled: 'Document template',
  },
  ja: {
    generated: 'テンプレートを作成しました。',
    generateFailed: 'テンプレートを作成できませんでした。もう一度お試しください。',
    edited: 'テンプレートを修正しました。',
    editFailed: '修正できませんでした。もう一度お試しください。',
    styled: 'スタイルを適用しました。',
    styleFailed: 'スタイルを適用できませんでした。もう一度お試しください。',
    untitled: '文書テンプレート',
  },
};

/** DB에 저장된 버전 이름(한국어)을 화면 언어로 바꾼다. 모르는 이름은 그대로 둔다 */
const VERSION_LABELS: Record<string, [string, string]> = {
  '기본 양식': ['First draft', '初版'],
  '맞춤 양식': ['First draft', '初版'],
  '피드백 반영': ['Feedback applied', '要望を反映'],
  '내용 작성': ['Content filled in', '内容を記入'],
  '스타일 변경': ['Style changed', 'スタイル変更'],
  '대기업 스타일': ['Corporate style', '大企業スタイル'],
  '스타트업 스타일': ['Startup style', 'スタートアップスタイル'],
  '정부 스타일': ['Government style', '官公庁スタイル'],
  수정: ['Edited', '修正'],
};

export function versionLabel(label: string, lang: string): string {
  const hit = VERSION_LABELS[label.trim()];
  return hit && lang === 'en' ? hit[0] : hit && lang === 'ja' ? hit[1] : label;
}
