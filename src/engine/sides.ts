import type { Block, TemplateDef, Values } from './types';

/**
 * 양쪽이 서명하는 문서에서 우리 회사가 어느 쪽인지.
 * 임대인도 임차인도 우리일 수 있어 자동으로 정하지 않고 고르게 한다. 고른 값은 values.__side에 넣어 저장한 문서에도 남는다.
 */
export const SIDE_KEY = '__side';
/** 우리 회사가 당사자가 아닌 문서 */
export const NO_SIDE = 'none';

export interface Side {
  label: string;
  /** 회사 정보를 넣을 칸. 없는 칸은 건너뛴다 */
  map: { name: string; ceo?: string; bizNo?: string; addr?: string; tel?: string };
}

const side = (label: string, name: string, prefix = name, ceo = 'Ceo'): Side => ({
  label,
  map: { name, ceo: `${prefix}${ceo}`, bizNo: `${prefix}Id`, addr: `${prefix}Addr`, tel: `${prefix}Tel` },
});

/** def: 고르기 전에도 우리 쪽으로 보는 자리(양식이 처음부터 한쪽 기준으로 만들어진 경우) */
const SIDES: Record<string, { sides: Side[]; def?: number }> = {
  nda: { sides: [side('갑', 'partyA'), side('을', 'partyB')] },
  'service-contract': { sides: [side('갑(발주자)', 'clientName', 'client'), side('을(수급인)', 'vendorName', 'vendor')] },
  'settlement-agreement': { sides: [side('갑', 'aName', 'a'), side('을', 'bName', 'b')] },
  'lease-contract': { sides: [side('임대인', 'lessor'), side('임차인', 'lessee')] },
  'loan-note': { sides: [side('채권자(빌려준 쪽)', 'creditor'), side('채무자(빌린 쪽)', 'debtor')] },
  'us-nda': { sides: [side('Party A', 'partyA'), side('Party B', 'partyB')] },
  'us-contractor-agreement': { sides: [side('Client', 'client'), side('Contractor', 'contractor')], def: 0 },
  'us-bill-of-sale': {
    sides: [
      { label: 'Seller', map: { name: 'seller', addr: 'sellerAddr', tel: 'sellerPhone' } },
      { label: 'Buyer', map: { name: 'buyer', addr: 'buyerAddr', tel: 'buyerPhone' } },
    ],
  },
  'us-promissory-note': { sides: [side('Lender', 'lender'), side('Borrower', 'borrower')] },
  'us-service-agreement': { sides: [side('Service provider', 'provider'), side('Client', 'client')], def: 0 },
  'jp-outsourcing-contract': { sides: [side('甲（委託者）', 'partyA', 'partyA', 'Rep'), side('乙（受託者）', 'partyB', 'partyB', 'Rep')], def: 0 },
  'jp-loan-note': { sides: [side('貸主', 'lender'), side('借主', 'borrower')] },
  'jp-lease-agreement': { sides: [side('貸主（甲）', 'lessor'), side('借主（乙）', 'lessee')] },
};

export const sidesOf = (tpl: TemplateDef): Side[] => SIDES[tpl.id]?.sides ?? [];

/** 고른 쪽의 번호. NO_SIDE면 당사자 아님, undefined면 아직 고르지 않음 */
export function sideAt(tpl: TemplateDef, values: Values): number | typeof NO_SIDE | undefined {
  const spec = SIDES[tpl.id];
  if (!spec) return undefined;
  const raw = values[SIDE_KEY];
  if (raw === NO_SIDE) return NO_SIDE;
  const n = typeof raw === 'string' && raw !== '' ? Number(raw) : NaN;
  return spec.sides[n] ? n : spec.def;
}

/** 고른 쪽 서명란만 우리 회사 자리로 표시한다. 고르지 않았으면 양식이 정한 대로 둔다 */
export function markSide(tpl: TemplateDef, values: Values, blocks: Block[]): Block[] {
  const at = sideAt(tpl, values);
  if (at === undefined) return blocks;
  const name = at === NO_SIDE ? null : sidesOf(tpl)[at].map.name;
  return blocks.map((b) =>
    b.type === 'signature'
      ? { ...b, parties: b.parties.map((p) => ({ ...p, self: name !== null && p.lines.some((l) => l.value.some((r) => r.field === name)) })) }
      : b
  );
}
