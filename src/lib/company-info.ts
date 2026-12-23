/**
 * 사업자 정보 — 단일 소스(single source of truth).
 *
 * 전자상거래법 제13조 및 결제대행사(PG)/카드사 입점 심사 표시의무 대응용.
 * 메인 nav 드롭다운(SiteFooter / Navbar)·약관·개인정보처리방침·환불·결제 페이지에서 공통 참조한다.
 *
 * TODO(사업자 — 신고/개통 후 실제 값으로 교체):
 *  - phone: 반드시 "유선 전화번호"로 교체. 카드사 심사상 휴대폰번호는 불가.
 */
export const COMPANY_INFO = {
  serviceName: 'Super Word',
  /** 상호명 */
  name: '품어크리에이티브',
  /** 영어, 일본어 화면의 상호 */
  nameEn: 'PummaCreative',
  /** 대표자명 */
  ceo: '김명준',
  /** 사업자등록번호 */
  bizRegNo: '475-25-01977',
  /** 사업장 주소지 */
  address: '서울특별시 강서구 강서로18마길 24-9, 301호(화곡동, 호성탑스빌)',
  /** 영어, 일본어 화면의 주소 */
  addressEn: '301, 24-9 Gangseo-ro 18ma-gil, Gangseo-gu, Seoul, Republic of Korea',
  /** 고객센터 전화 — TODO: 유선 전화번호로 교체(휴대폰 불가) */
  phone: '000-0000-0000',
  /** 고객센터 이메일 */
  email: 'pummacreative@gmail.com',
} as const;

/** 아직 실제 값으로 바꾸지 않은 자리 표시(000-0000-0000)는 화면에 내지 않는다 */
export const isFilled = (v: string) => !v.startsWith('000-0000');
