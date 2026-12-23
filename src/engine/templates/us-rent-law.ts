/**
 * 미국 주거 임대차 기준(CA, NY, TX, FL). 2026-12-23에 확인했고 출처는 docs/TEMPLATES.md 8절에 있다.
 * 나머지 주는 확인하지 않았으므로 여기에 넣지 않고, 양식은 기간을 직접 적게 한다.
 */
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export type NoticeKind = 'pay' | 'cure' | 'quit' | 'end';
export type Lived = 'under1' | 'one' | 'two';

/** 확인한 주의 최소 통지 기간. court: 주말과 법원 휴일을 빼고 센다 */
export function noticeRule(st: string, kind: NoticeKind, lived: Lived = 'under1'): { days: number; court?: boolean; month?: boolean } | null {
  switch (st) {
    case 'CA':
      return kind === 'end' ? { days: lived === 'under1' ? 30 : 60 } : { days: 3, court: true };
    case 'NY':
      if (kind === 'end') return { days: lived === 'under1' ? 30 : lived === 'one' ? 60 : 90 };
      return kind === 'pay' ? { days: 14 } : kind === 'cure' ? { days: 10 } : null;
    case 'TX':
      return kind === 'end' ? { days: 30, month: true } : { days: 3 };
    case 'FL':
      return kind === 'end' ? { days: 30 } : kind === 'pay' ? { days: 3, court: true } : { days: 7 };
    default:
      return null;
  }
}

/** 그 달의 n번째 요일. n이 0이면 마지막 */
const nth = (y: number, m: number, dow: number, n: number) => {
  if (n === 0) {
    const last = new Date(y, m + 1, 0);
    return addDays(last, -((last.getDay() - dow + 7) % 7));
  }
  const first = new Date(y, m, 1);
  return addDays(first, ((dow - first.getDay() + 7) % 7) + (n - 1) * 7);
};
/** 연방 공휴일에 캘리포니아 법원 휴일을 더한 목록. 넉넉히 빼면 기한이 짧아질 일은 없다 */
function holidays(y: number): Set<string> {
  const fixed = [[0, 1], [1, 12], [2, 31], [5, 19], [6, 4], [10, 11], [11, 25]].map(([m, d]) => {
    const x = new Date(y, m, d);
    return x.getDay() === 6 ? addDays(x, -1) : x.getDay() === 0 ? addDays(x, 1) : x;
  });
  const thanks = nth(y, 10, 4, 4);
  return new Set([...fixed, nth(y, 0, 1, 3), nth(y, 1, 1, 3), nth(y, 4, 1, 0), nth(y, 8, 1, 1), nth(y, 8, 5, 4), nth(y, 9, 1, 2), thanks, addDays(thanks, 1)].map(iso));
}
const closed = (d: Date) => d.getDay() === 0 || d.getDay() === 6 || holidays(d.getFullYear()).has(iso(d)) || holidays(d.getFullYear() + 1).has(iso(d));

/** 전달한 날부터 센 가장 이른 기한. 전달한 날은 세지 않고, 마지막 날이 쉬는 날이면 다음 평일로 민다 */
export function earliest(served: string, rule: { days: number; court?: boolean; month?: boolean }): string {
  const [y, m, dd] = served.split('-').map(Number);
  let d = new Date(y, m - 1, dd);
  if (rule.month) {
    const day = d.getDate();
    const next = new Date(d.getFullYear(), d.getMonth() + 1, day);
    return iso(next.getDate() === day ? next : new Date(d.getFullYear(), d.getMonth() + 2, 1));
  }
  if (!rule.court) d = addDays(d, rule.days);
  else
    for (let left = rule.days; left > 0; ) {
      d = addDays(d, 1);
      if (!closed(d)) left--;
    }
  while (closed(d)) d = addDays(d, 1);
  return iso(d);
}

/** 보증금 돌려주는 기한 문장 */
export const DEPOSIT_RETURN: Record<string, string> = {
  CA: 'Within 21 days after Tenant moves out, Landlord will return the deposit with an itemized statement of any deductions.',
  NY: 'Within 14 days after Tenant moves out, Landlord will return the deposit with an itemized statement of any deductions. Tenant may ask for an inspection before moving out and may fix the problems found.',
  TX: 'Within 30 days after Tenant moves out and gives Landlord a forwarding address in writing, Landlord will return the deposit with an itemized list of any deductions.',
  FL: 'Landlord will return the deposit within 15 days after Tenant moves out, or give written notice of any claim against it within 30 days.',
};

/** 전달 방법. 전달 확인서에서 하나를 고른다 */
export function serviceWays(st: string, kind: NoticeKind): string[] {
  switch (st) {
    case 'CA':
      return [
        'Personal delivery to the tenant',
        'Left with a person of suitable age and discretion at the tenant\'s home or workplace, and a copy mailed to the tenant at the home',
        'Posted in a conspicuous place at the home and a copy mailed to the tenant there, because no one could be served in the ways above',
        ...(kind === 'end' ? ['Certified or registered mail'] : []),
      ];
    case 'NY':
      return [
        'Personal delivery to the tenant',
        'Left with a person of suitable age and discretion at the home, and copies mailed by certified or registered mail and by first-class mail within one day',
        'Affixed to a conspicuous part of the home or placed under the entrance door, and copies mailed by certified or registered mail and by first-class mail within one day',
      ];
    case 'TX':
      return ['Mail (first-class, registered, certified or a delivery service)', 'Delivered to the inside of the home, in a conspicuous place', 'Hand delivery to a tenant 16 years of age or older', 'E-mail or other electronic means, as the parties agreed in writing'];
    case 'FL':
      return ['Mail', 'Delivery of a true copy to the tenant', 'Left at the home because the tenant was absent', 'E-mail, under a signed addendum that meets section 83.505, Florida Statutes'];
    default:
      return ['Personal delivery to the tenant', 'Mail', 'Other method the law allows:'];
  }
}

export const LEAD_WARNING =
  'Housing built before 1978 may contain lead-based paint. Lead from paint, paint chips, and dust can pose health hazards if not managed properly. Lead exposure is especially harmful to young children and pregnant women. Before renting pre-1978 housing, lessors must disclose the presence of known lead-based paint and/or lead-based paint hazards in the dwelling. Lessees must also receive a federally approved pamphlet on lead poisoning prevention.';

export const CA_TEXT = {
  megan: 'Notice: Pursuant to Section 290.46 of the Penal Code, information about specified registered sex offenders is made available to the public via an Internet Web site maintained by the Department of Justice at www.meganslaw.ca.gov. Depending on an offender\'s criminal history, this information will include either the address at which the offender resides or the community of residence and ZIP Code in which he or she resides.',
  covered:
    'California law limits the amount your rent can be increased. See Section 1947.12 of the Civil Code for more information. California law also provides that after all of the tenants have continuously and lawfully occupied the property for 12 months or more or at least one of the tenants has continuously and lawfully occupied the property for 24 months or more, a landlord must provide a statement of cause in any notice to terminate a tenancy. See Section 1946.2 of the Civil Code for more information.',
  exempt:
    'This property is not subject to the rent limits imposed by Section 1947.12 of the Civil Code and is not subject to the just cause requirements of Section 1946.2 of the Civil Code. This property meets the requirements of Sections 1947.12 (d)(5) and 1946.2 (e)(8) of the Civil Code and the owner is not any of the following: (1) a real estate investment trust, as defined by Section 856 of the Internal Revenue Code; (2) a corporation; or (3) a limited liability company in which at least one member is a corporation.',
  reclaim:
    'State law permits former tenants to reclaim abandoned personal property left at the former address of the tenant, subject to certain conditions. You may or may not be able to reclaim property without incurring additional costs, depending on the cost of storing the property and the length of time before it is reclaimed. In general, these costs will be lower the sooner you contact your former landlord after being notified that property belonging to you was left behind after you moved out.',
  flood: [
    'Tenant may obtain information about hazards, including flood hazards, that may affect the property from the Internet Web site of the Office of Emergency Services, including its MyHazards tool at https://myhazards.caloes.ca.gov.',
    'Landlord\'s insurance does not cover the loss of Tenant\'s personal possessions. Tenant should consider buying renter\'s insurance and flood insurance to insure those possessions from loss due to fire, flood or other risk.',
    'Landlord is not required to provide additional information about flood hazards at the property, and the information in this section is deemed adequate to inform Tenant.',
  ],
  bugs: [
    ['Bed bug Appearance', 'Bed bugs have six legs. Adult bed bugs have flat bodies about 1/4 of an inch in length. Their color can vary from red and brown to copper colored. Young bed bugs are very small. Their bodies are about 1/16 of an inch in length. They have almost no color. When a bed bug feeds, its body swells, may lengthen, and becomes bright red, sometimes making it appear to be a different insect. Bed bugs do not fly. They can either crawl or be carried from place to place on objects, people, or animals. Bed bugs can be hard to find and identify because they are tiny and try to stay hidden.'],
    ['Life Cycle and Reproduction', 'An average bed bug lives for about 10 months. Female bed bugs lay one to five eggs per day. Bed bugs grow to full adulthood in about 21 days. Bed bugs can survive for months without feeding.'],
    ['Bed bug Bites', 'Because bed bugs usually feed at night, most people are bitten in their sleep and do not realize they were bitten. A person\'s reaction to insect bites is an immune response and so varies from person to person. Sometimes the red welts caused by the bites will not be noticed until many days after a person was bitten, if at all.'],
  ],
  bugSigns: [
    'Small red to reddish brown fecal spots on mattresses, box springs, bed frames, linens, upholstery, or walls.',
    'Molted bed bug skins, white, sticky eggs, or empty eggshells.',
    'Very heavily infested areas may have a characteristically sweet odor.',
    'Red, itchy bite marks, especially on the legs, arms, and other body parts exposed while sleeping. However, some people do not show bed bug lesions on their bodies even though bed bugs may have fed on them.',
  ],
};

export const FL_TEXT = {
  radon: 'RADON GAS: Radon is a naturally occurring radioactive gas that, when it has accumulated in a building in sufficient quantities, may present health risks to persons who are exposed to it over time. Levels of radon that exceed federal and state guidelines have been found in buildings in Florida. Additional information regarding radon and radon testing may be obtained from your county health department.',
  deposit: [
    'YOUR RENTAL AGREEMENT REQUIRES PAYMENT OF CERTAIN DEPOSITS. THE LANDLORD MAY TRANSFER ADVANCE RENTS TO THE LANDLORD\'S ACCOUNT AS THEY ARE DUE AND WITHOUT NOTICE. WHEN YOU MOVE OUT, YOU MUST GIVE THE LANDLORD YOUR NEW ADDRESS SO THAT THE LANDLORD CAN SEND YOU NOTICES REGARDING YOUR DEPOSIT. THE LANDLORD MUST PROVIDE YOU WRITTEN NOTICE IN PERSON, BY MAIL, OR BY E-MAIL IN ACCORDANCE WITH SECTION 83.505, FLORIDA STATUTES, WITHIN 30 DAYS AFTER YOU MOVE OUT, OF THE LANDLORD\'S INTENT TO IMPOSE A CLAIM AGAINST THE DEPOSIT. IF YOU DO NOT REPLY TO THE LANDLORD STATING YOUR OBJECTION TO THE CLAIM WITHIN 15 DAYS AFTER RECEIPT OF THE LANDLORD\'S WRITTEN NOTICE, THE LANDLORD WILL COLLECT THE CLAIM AND MUST MAIL YOU THE REMAINING DEPOSIT, IF ANY.',
    'IF THE LANDLORD FAILS TO TIMELY PROVIDE YOU NOTICE, THE LANDLORD MUST RETURN THE DEPOSIT BUT MAY LATER FILE A LAWSUIT AGAINST YOU FOR DAMAGES. IF YOU FAIL TO TIMELY OBJECT TO A CLAIM, THE LANDLORD MAY COLLECT FROM THE DEPOSIT, BUT YOU MAY LATER FILE A LAWSUIT CLAIMING A REFUND.',
    'YOU SHOULD ATTEMPT TO INFORMALLY RESOLVE ANY DISPUTE BEFORE FILING A LAWSUIT. GENERALLY, THE PARTY IN WHOSE FAVOR A JUDGMENT IS RENDERED WILL BE AWARDED COSTS AND ATTORNEY FEES PAYABLE BY THE LOSING PARTY.',
    'THIS DISCLOSURE IS BASIC. PLEASE REFER TO PART II OF CHAPTER 83, FLORIDA STATUTES, TO DETERMINE YOUR LEGAL RIGHTS AND OBLIGATIONS.',
  ],
};

export const NY_FLOOD =
  'Flood insurance is available to renters through the Federal Emergency Management Agency\'s (FEMA\'s) National Flood Insurance Program (NFIP) to cover your personal property and contents in the event of a flood. A standard renter\'s insurance policy does not typically cover flood damage. You are encouraged to examine your policy to determine whether you are covered.';
