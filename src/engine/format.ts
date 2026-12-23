/** 형식화와 계산. 브라우저와 서버 양쪽에서 쓴다(외부 의존 없음). */

/** 숫자 문자열에서 숫자만 뽑는다. "1,200,000원" → 1200000. 숫자가 없으면 NaN */
export function parseNumber(input: string | undefined | null): number {
  if (input === undefined || input === null) return NaN;
  const cleaned = String(input).replace(/[^\d.-]/g, '');
  if (!cleaned || cleaned === '-' || cleaned === '.') return NaN;
  return Number(cleaned);
}

/** 1200000 → "1,200,000" */
export function formatNumber(n: number): string {
  if (!Number.isFinite(n)) return '';
  const rounded = Math.round(n);
  return rounded.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/** 소수가 있을 수 있는 수(시간, 수량). 둘째 자리까지 */
export const formatDecimal = (n: number): string => (Number.isFinite(n) ? n.toLocaleString('en-US', { maximumFractionDigits: 2 }) : '');

/** 1200000 → "1,200,000원" */
export function formatWon(n: number): string {
  if (!Number.isFinite(n)) return '';
  return `${formatNumber(n)}원`;
}

const DIGITS = ['', '일', '이', '삼', '사', '오', '육', '칠', '팔', '구'];
const SMALL_UNITS = ['', '십', '백', '천'];
const BIG_UNITS = ['', '만', '억', '조', '경'];

/**
 * 한글 금액. 1100000 → "일백일십만". 계약서, 견적서 관행대로 일(一)을 생략하지 않는다.
 * 0 → "영"
 */
export function koreanAmount(n: number): string {
  if (!Number.isFinite(n)) return '';
  let num = Math.floor(Math.abs(n));
  if (num === 0) return '영';
  const groups: number[] = [];
  while (num > 0) {
    groups.push(num % 10000);
    num = Math.floor(num / 10000);
  }
  let out = '';
  for (let g = groups.length - 1; g >= 0; g--) {
    const group = groups[g];
    if (group === 0) continue;
    let part = '';
    const ds = String(group).padStart(4, '0').split('').map(Number);
    ds.forEach((d, i) => {
      if (d === 0) return;
      part += DIGITS[d] + SMALL_UNITS[3 - i];
    });
    out += part + BIG_UNITS[g];
  }
  return out;
}

/** "금 일백일십만원정 (₩1,100,000)" */
export function amountInWords(n: number): string {
  if (!Number.isFinite(n)) return '';
  return `금 ${koreanAmount(n)}원정 (₩${formatNumber(n)})`;
}

/** 다양한 날짜 입력을 YYYY-MM-DD로. 실패하면 null */
export function parseDate(input: string | undefined | null): string | null {
  if (!input) return null;
  const s = String(input).trim();
  let m = s.match(/^(\d{4})[-./년\s]+(\d{1,2})[-./월\s]+(\d{1,2})/);
  if (!m) m = s.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
  return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

/** "2026-12-22" → "2026년 12월 22일" */
export function formatDateKo(input: string | undefined | null): string {
  const iso = parseDate(input);
  if (!iso) return input ? String(input) : '';
  const [y, m, d] = iso.split('-').map(Number);
  return `${y}년 ${m}월 ${d}일`;
}

/** 두 날짜 사이 일수(b - a). 하나라도 잘못되면 NaN */
export function daysBetween(a: string, b: string): number {
  const ia = parseDate(a);
  const ib = parseDate(b);
  if (!ia || !ib) return NaN;
  return Math.round((Date.parse(ib) - Date.parse(ia)) / 86400000);
}

/** 오늘(한국 시간) YYYY-MM-DD */
export function todayKst(now: Date = new Date()): string {
  const k = new Date(now.getTime() + 9 * 3600 * 1000);
  return k.toISOString().slice(0, 10);
}

/** 사업자등록번호 체크섬 검증(국세청 공개 산식). 숫자 10자리만 판단 */
export function isValidBizNo(input: string): boolean {
  const d = String(input).replace(/\D/g, '');
  if (d.length !== 10) return false;
  const w = [1, 3, 7, 1, 3, 7, 1, 3, 5];
  let sum = 0;
  for (let i = 0; i < 9; i++) sum += Number(d[i]) * w[i];
  sum += Math.floor((Number(d[8]) * 5) / 10);
  const check = (10 - (sum % 10)) % 10;
  return check === Number(d[9]);
}

/** "1234567890" → "123-45-67890" */
export function formatBizNo(input: string): string {
  const d = String(input).replace(/\D/g, '');
  if (d.length !== 10) return input;
  return `${d.slice(0, 3)}-${d.slice(3, 5)}-${d.slice(5)}`;
}

/** 휴대폰, 지역번호 전화 형식화. 형식을 모르면 그대로 */
export function formatPhone(input: string): string {
  const d = String(input).replace(/\D/g, '');
  if (/^02\d{7,8}$/.test(d)) {
    return d.length === 9 ? `02-${d.slice(2, 5)}-${d.slice(5)}` : `02-${d.slice(2, 6)}-${d.slice(6)}`;
  }
  if (/^0\d{9,10}$/.test(d)) {
    return d.length === 10
      ? `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}`
      : `${d.slice(0, 3)}-${d.slice(3, 7)}-${d.slice(7)}`;
  }
  if (/^1\d{7}$/.test(d)) return `${d.slice(0, 4)}-${d.slice(4)}`;
  return input;
}

export function isValidPhone(input: string): boolean {
  const d = String(input).replace(/\D/g, '');
  return /^(02\d{7,8}|0\d{9,10}|1\d{7})$/.test(d);
}

export function isValidEmail(input: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(input).trim());
}
