import type { Lang } from '@/i18n/messages';

const ALT: Record<Lang, string> = {
  ko: '업무 양식, 칸만 채우면 워드 파일로. 슈퍼워드',
  en: 'SuperWord. Business forms, done in Word',
  ja: 'ビジネス書類、入力するだけでWordファイルに。SuperWord',
};

/** 링크 공유 카드(카카오톡, X 등). 그림은 public/og에 언어별로 있다. 양식 페이지는 따로 그린다(templates/[id]/opengraph-image.tsx) */
export const shareCard = (lang: Lang) => [{ url: `/og/${lang}.jpg`, width: 1200, height: 630, alt: ALT[lang], type: 'image/jpeg' }];
