/**
 * 언어별 표기 묶음. 렌더러와 공통 검증은 여기서 문구와 형식을 가져온다.
 * 양식 본문(조항, 표 머리 등)은 관할마다 내용이 달라서 번역하지 않고 양식을 따로 만든다.
 */
import { formatDateKo, formatNumber, koreanAmount, parseDate } from './format';

export type Locale = 'ko' | 'en' | 'ja';

export interface LocaleMessages {
  required: (label: string) => string;
  requiredItems: (label: string) => string;
  cellEmpty: (label: string, row: number, col: string) => string;
  cellNumber: (label: string, row: number, col: string) => string;
  cellNonNegative: (label: string, row: number, col: string) => string;
  cellDate: (label: string, row: number, col: string) => string;
  date: (label: string) => string;
  number: (label: string) => string;
  nonNegative: (label: string) => string;
  email: (label: string) => string;
  phone: (label: string) => string;
  bizno: (label: string) => string;
  select: (label: string) => string;
  legalReview: string;
}

export interface LocalePack {
  id: Locale;
  /** html lang */
  lang: string;
  /** 통화 기호 없는 금액 칸 단위 포함 표기 */
  formatMoney: (n: number) => string;
  /** 합계 금액 한 줄(한글 금액, 영문 금액 등) */
  amountInWords: (n: number) => string;
  formatDate: (input: string | undefined | null) => string;
  /** 결재란 세로 머리 */
  approvalSide: string;
  signLabel: string;
  /** 도장 자리. 없으면 서명줄만 */
  seal: string | null;
  fonts: { sans: string; serif: string };
  /** HTML 폰트 대체 목록 */
  fontFallback: string;
  wordBreak: 'keep-all' | 'normal';
  msg: LocaleMessages;
}

/* ── 영어 금액 ──────────────────────────────────── */

const ONES = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
const SCALES = ['', 'thousand', 'million', 'billion', 'trillion'];

function under1000(n: number): string {
  const h = Math.floor(n / 100);
  const r = n % 100;
  const parts: string[] = [];
  if (h) parts.push(`${ONES[h]} hundred`);
  if (r) parts.push(r < 20 ? ONES[r] : `${TENS[Math.floor(r / 10)]}${r % 10 ? `-${ONES[r % 10]}` : ''}`);
  return parts.join(' ');
}

/** 1234 → "One thousand two hundred thirty-four" */
export function englishAmount(n: number): string {
  let num = Math.floor(Math.abs(n));
  if (num === 0) return 'Zero';
  const parts: string[] = [];
  let i = 0;
  while (num > 0 && i < SCALES.length) {
    const chunk = num % 1000;
    if (chunk) parts.unshift(`${under1000(chunk)}${SCALES[i] ? ` ${SCALES[i]}` : ''}`);
    num = Math.floor(num / 1000);
    i++;
  }
  const s = parts.join(' ');
  return s.charAt(0).toUpperCase() + s.slice(1);
}

const usd = (n: number) => (Number.isFinite(n) ? `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : '');
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const dateWith = (fmt: (y: number, m: number, d: number) => string) => (input: string | undefined | null) => {
  const iso = parseDate(input);
  if (!iso) return input ? String(input) : '';
  const [y, m, d] = iso.split('-').map(Number);
  return fmt(y, m, d);
};

/* ── 묶음 ──────────────────────────────────────── */

const ko: LocalePack = {
  id: 'ko',
  lang: 'ko',
  formatMoney: (n) => (Number.isFinite(n) ? `${formatNumber(n)}원` : ''),
  amountInWords: (n) => (Number.isFinite(n) ? `금 ${koreanAmount(n)}원정 (₩${formatNumber(n)})` : ''),
  formatDate: formatDateKo,
  approvalSide: '결\n재',
  signLabel: '서명',
  seal: '(인)',
  fonts: { sans: '맑은 고딕', serif: '바탕' },
  fontFallback: "'Malgun Gothic','맑은 고딕',sans-serif",
  wordBreak: 'keep-all',
  msg: {
    required: (l) => `${l}을(를) 입력하세요`,
    requiredItems: (l) => `${l}을(를) 1개 이상 입력하세요`,
    cellEmpty: (l, r, c) => `${l} ${r}행: ${c} 비어 있음`,
    cellNumber: (l, r, c) => `${l} ${r}행: ${c}은(는) 숫자만`,
    cellNonNegative: (l, r, c) => `${l} ${r}행: ${c}은(는) 0 이상`,
    cellDate: (l, r, c) => `${l} ${r}행: ${c} 날짜 형식 확인`,
    date: (l) => `${l} 날짜 형식을 확인하세요 (예: 2026-12-22)`,
    number: (l) => `${l}은(는) 숫자로 입력하세요`,
    nonNegative: (l) => `${l}은(는) 0 이상이어야 합니다`,
    email: (l) => `${l} 형식을 확인하세요`,
    phone: (l) => `${l} 번호 형식을 확인하세요`,
    bizno: (l) => `${l}가 맞는지 확인해 주세요. 체크섬이 맞지 않습니다`,
    select: (l) => `${l} 값을 목록에서 고르세요`,
    legalReview: '법적 효력이 있는 문서입니다. 서명 전에 관련 법령을 확인하고 전문가 검토를 받아 보세요.',
  },
};

const en: LocalePack = {
  id: 'en',
  lang: 'en',
  formatMoney: usd,
  amountInWords: (n) => (Number.isFinite(n) ? `${englishAmount(n)} US dollars (${usd(n)})` : ''),
  formatDate: dateWith((y, m, d) => `${MONTHS[m - 1]} ${d}, ${y}`),
  approvalSide: 'Approval',
  signLabel: 'Signature',
  seal: null,
  fonts: { sans: 'Calibri', serif: 'Times New Roman' },
  fontFallback: "Calibri,Arial,'Helvetica Neue',sans-serif",
  wordBreak: 'normal',
  msg: {
    required: (l) => `${l} is required`,
    requiredItems: (l) => `Add at least one ${l}`,
    cellEmpty: (l, r, c) => `${l} row ${r}: ${c} is empty`,
    cellNumber: (l, r, c) => `${l} row ${r}: ${c} must be a number`,
    cellNonNegative: (l, r, c) => `${l} row ${r}: ${c} must be 0 or more`,
    cellDate: (l, r, c) => `${l} row ${r}: check the date in ${c}`,
    date: (l) => `Check the date in ${l} (e.g. 2026-12-22)`,
    number: (l) => `${l} must be a number`,
    nonNegative: (l) => `${l} must be 0 or more`,
    email: (l) => `Check the email address in ${l}`,
    phone: (l) => `Check the phone number in ${l}`,
    bizno: (l) => `Check ${l}`,
    select: (l) => `Choose ${l} from the list`,
    legalReview: 'This document has legal effect. Check the applicable law and have it reviewed by a professional before signing.',
  },
};

const ja: LocalePack = {
  id: 'ja',
  lang: 'ja',
  formatMoney: (n) => (Number.isFinite(n) ? `${formatNumber(n)}円` : ''),
  amountInWords: (n) => (Number.isFinite(n) ? `金 ${formatNumber(n)}円也 (¥${formatNumber(n)}-)` : ''),
  formatDate: dateWith((y, m, d) => `${y}年${m}月${d}日`),
  approvalSide: '決\n裁',
  signLabel: '署名',
  seal: '印',
  fonts: { sans: 'Yu Gothic', serif: 'Yu Mincho' },
  fontFallback: "'Yu Gothic','Hiragino Sans','Meiryo',sans-serif",
  wordBreak: 'normal',
  msg: {
    required: (l) => `${l}を入力してください`,
    requiredItems: (l) => `${l}を1件以上入力してください`,
    cellEmpty: (l, r, c) => `${l} ${r}行目: ${c}が空です`,
    cellNumber: (l, r, c) => `${l} ${r}行目: ${c}は数字で入力してください`,
    cellNonNegative: (l, r, c) => `${l} ${r}行目: ${c}は0以上にしてください`,
    cellDate: (l, r, c) => `${l} ${r}行目: ${c}の日付を確認してください`,
    date: (l) => `${l}の日付を確認してください (例: 2026-12-22)`,
    number: (l) => `${l}は数字で入力してください`,
    nonNegative: (l) => `${l}は0以上にしてください`,
    email: (l) => `${l}の形式を確認してください`,
    phone: (l) => `${l}の番号を確認してください`,
    bizno: (l) => `${l}を確認してください`,
    select: (l) => `${l}を一覧から選んでください`,
    legalReview: '法的効力のある文書です。署名前に関係法令を確認し、専門家の確認を受けてください。',
  },
};

export const LOCALES: Record<Locale, LocalePack> = { ko, en, ja };

export function localePack(id: Locale | undefined | null): LocalePack {
  return LOCALES[id ?? 'ko'] ?? ko;
}

/** 스타일 폰트를 언어에 맞춘다. 한국어는 스타일이 고른 폰트를 그대로 쓴다 */
export function fontFor(styleFont: string, L: LocalePack): string {
  if (L.id === 'ko') return styleFont;
  return styleFont === '바탕' ? L.fonts.serif : L.fonts.sans;
}
