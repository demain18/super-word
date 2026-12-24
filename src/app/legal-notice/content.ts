import type { Lang } from '@/i18n/messages';
import { COMPANY_INFO } from '@/lib/company-info';

/**
 * 문서 사용 및 법적 책임에 관한 고지. 받기 버튼 옆 동의 문구가 이 내용을 가리킨다.
 * 조(Article) > 항(Clause) > 호(li) 구조. 번호는 page.tsx가 언어별 관행대로 붙인다.
 * 제1조 마지막 항의 예외(고의, 중과실)를 빼면 약관규제법 제7조로 면책 전체가 무효가 될 수 있으니 지우지 말 것.
 */
export interface Clause {
  t: string;
  li?: string[];
  /** 책임 제한처럼 눈에 띄어야 하는 항은 굵게 */
  strong?: boolean;
}
interface LegalNotice {
  title: string;
  date: string;
  notice: { h: string; c: string[] };
  intro: string;
  articles: Array<{ h: string; c: Clause[] }>;
  home: string;
}

const mail = COMPANY_INFO.email;

export const LEGAL_NOTICE: Record<Lang, LegalNotice> = {
  ko: {
    title: '문서 사용 및 법적 책임에 관한 고지',
    date: '시행일: 2026년 12월 23일',
    notice: {
      h: '중요 고지',
      c: [
        '본 서비스에서 생성한 문서의 사용으로 발생하는 모든 법적 책임은 해당 문서를 사용한 이용자 본인에게 있습니다.',
        '문서는 참고용 초안이며, 변호사 등 전문가의 검토를 거치지 않았습니다.',
        '품어크리에이티브(PummaCreative)는 문서의 내용, 효력 및 사용 결과에 대하여 어떠한 법적 책임도 지지 않습니다.',
        '다운로드 화면의 동의란에 체크하면 본 고지에 동의한 것으로 합니다. 동의하지 않는 경우 문서를 다운로드하거나 사용할 수 없습니다.',
      ],
    },
    intro:
      '본 고지는 품어크리에이티브(PummaCreative, 이하 “회사”)가 운영하는 슈퍼워드(SuperWord, 이하 “서비스”)에서 이용자가 생성하거나 다운로드한 문서(이하 “문서”)의 사용 조건과 책임의 귀속을 정합니다.',
    articles: [
      {
        h: '회사의 면책',
        c: [
          {
            t: '회사는 이용자가 문서를 작성, 수정, 서명, 교부, 발송 또는 제출함에 따라 발생한 다음 각 호의 결과에 대하여 책임을 지지 않습니다.',
            strong: true,
            li: [
              '계약 또는 조항의 전부나 일부가 무효, 취소 또는 해지되는 경우',
              '상대방 또는 제3자와의 분쟁, 소송, 손해배상 청구와 이에 따른 합의금 및 변호사 비용',
              '과태료, 벌금, 가산세, 시정명령 등 행정상 또는 형사상 불이익',
              '채권의 회수 불능, 권리의 상실, 신고 또는 청구 기한의 도과',
              '관공서, 법원, 금융기관 또는 거래 상대방의 문서 접수 거절',
              '조항의 누락, 개별 사정과의 불일치 또는 법령 개정의 미반영으로 인한 손해',
              '인공지능이 작성한 문구, 자동 계산 결과 또는 화면의 안내를 신뢰하여 발생한 손해',
              '이용자의 입력 오류 또는 다운로드 이후의 수정으로 인한 손해',
            ],
          },
          { t: '회사는 영업 손실, 일실이익, 거래 기회의 상실, 신용의 훼손 등 간접손해, 특별손해 및 결과적 손해에 대하여 책임을 지지 않습니다.', strong: true },
          { t: '제1항 및 제2항은 회사의 고의 또는 중대한 과실로 인한 손해와 관련 법령상 배제할 수 없는 책임에는 적용하지 않습니다.' },
        ],
      },
      {
        h: '이용자의 책임',
        c: [
          {
            t: '이용자는 문서를 사용하기 전에 문서 전체를 검토하고 다음 각 호의 사항을 직접 확인하여야 합니다.',
            li: [
              '성명, 주소, 금액, 날짜, 계좌 등 입력한 내용의 정확성',
              '공란 또는 [ ] 표시의 잔존 여부',
              '개별 사정에 비추어 불필요하거나 누락된 조항의 유무',
              '현행 법령 및 문서를 사용할 지역의 규정에 대한 적합성',
              '서명, 날인, 공증, 신고, 인지 첨부 등 별도 절차의 필요 여부',
            ],
          },
          { t: '이용자가 문서에 서명하거나 이를 상대방에게 교부 또는 기관에 제출한 경우, 이용자는 문서의 내용을 확인하고 자신의 판단으로 사용한 것으로 봅니다.' },
          { t: '이용자는 문서를 전문가가 검토한 문서로 표시하거나, 허위 사실의 기재, 타인에 대한 기망 또는 법령 위반의 목적으로 사용하여서는 안 됩니다.' },
          { t: '이용자의 문서 사용과 관련하여 상대방 또는 제3자가 회사에 청구나 이의를 제기하는 경우, 이용자는 자신의 책임과 비용으로 이를 해결하고 회사에 발생한 손해를 배상합니다.', strong: true },
        ],
      },
      {
        h: '전문가의 검토',
        c: [
          {
            t: '이용자는 다음 각 호의 문서를 서명, 교부 또는 제출하기 전에 변호사, 공인노무사, 세무사 등 해당 분야 전문가의 검토를 받아야 합니다.',
            strong: true,
            li: [
              '근로계약서, 취업규칙, 급여명세서 등 노무 관련 문서: 법정 기재 사항의 누락 또는 기준 미달 시 과태료, 벌금 또는 임금 분쟁이 발생할 수 있습니다.',
              '임대차계약서, 차용증, 각서, 합의서: 조항이 무효가 되거나 보증금 또는 대여금을 회수하지 못할 수 있습니다.',
              '용역계약서, 공급계약서, 비밀유지계약서: 대금, 손해배상 또는 권리의 귀속에 관한 분쟁이 발생할 수 있습니다.',
              '내용증명, 위임장, 사직서, 경위서, 사실확인서: 기재 내용이 이용자에게 불리한 증거로 사용될 수 있습니다.',
            ],
          },
          { t: '소송, 수사 또는 이미 발생한 분쟁에 제출할 문서, 거래 금액이 큰 문서 및 법정 기한이 있는 신고 문서는 서비스에만 의존하여 작성하여서는 안 됩니다.' },
        ],
      },
      {
        h: '적용 지역 및 준거법',
        c: [
          { t: '문서의 양식은 각 양식에 표시된 국가(대한민국, 미국 또는 일본)의 일반적인 관행을 기초로 작성되었으며, 해당 국가의 모든 지역, 업종 및 개별 사정에 적합함을 의미하지 않습니다.' },
          { t: '문서를 다른 국가 또는 지역에서 사용하거나, 외국의 상대방과 체결하거나, 번역하여 사용하는 경우 그 효력이 달라질 수 있으며, 사용 지역의 법령에 대한 적합성은 이용자가 확인하여야 합니다.' },
          { t: '서비스의 화면 언어를 변경하더라도 양식이 기초로 한 국가는 변경되지 않습니다.' },
          { t: '본 고지의 해석과 회사의 책임에 관하여는 대한민국 법을 적용합니다. 번역본과 한국어본의 내용이 다른 경우 한국어본이 우선합니다.' },
        ],
      },
      {
        h: '법률 자문의 부존재',
        c: [
          { t: '회사는 법무법인, 노무법인 또는 세무법인이 아니며, 어느 국가에서도 법률, 노무 또는 세무에 관한 자문을 제공하지 않습니다.' },
          { t: '회사는 이용자의 개별 사안을 법적으로 판단하거나 이용자가 생성한 문서를 개별적으로 검토하지 않습니다.' },
          { t: '서비스의 이용으로 회사와 이용자 사이에 위임 관계가 성립하지 않으며, 화면의 안내와 인공지능의 답변은 법률 의견에 해당하지 않습니다.' },
          { t: '회사는 이용자가 체결한 계약의 당사자 또는 대리인이 아니며, 조항을 결정하거나 해석할 권한을 가지지 않습니다.' },
        ],
      },
      {
        h: '보증의 부인',
        c: [{ t: '문서는 현재 상태 그대로 제공되며, 회사는 문서의 유효성, 정확성, 완전성, 최신 법령의 반영 및 특정 목적에 대한 적합성을 보증하지 않습니다.', strong: true }],
      },
      {
        h: '문서의 생성 방식',
        c: [
          { t: '문서는 미리 작성된 양식에 이용자가 입력한 내용을 반영하여 생성되며, 이용자가 선택한 항목에 따라 조항이 추가되거나 제외됩니다.' },
          { t: '인공지능 대화 또는 맞춤 양식 기능을 이용하는 경우 인공지능이 문구를 작성하며, 사실과 다르거나 법령에 부합하지 않는 내용이 포함될 수 있습니다.' },
          { t: '금액, 세금, 이자 및 기한의 계산 결과는 일반적인 기준에 따른 참고 자료입니다.' },
        ],
      },
      {
        h: '동의의 효력',
        c: [
          { t: '이용자가 다운로드 화면의 동의란에 체크한 때에는 본 고지의 전체 내용을 확인하고 이에 동의한 것으로 합니다.', strong: true },
          { t: '본 고지의 일부 조항이 무효로 판단되더라도 나머지 조항의 효력에는 영향을 미치지 않습니다.' },
          { t: '본 고지에서 정하지 않은 사항은 이용약관에 따르며, 이용권의 환불은 환불 정책에 따릅니다.' },
        ],
      },
      { h: '문의', c: [{ t: `문서의 오류 또는 법령 개정의 미반영에 관한 제보는 ${mail}으로 접수합니다. 개별 사안에 대한 법률 상담은 제공하지 않습니다.` }] },
    ],
    home: '슈퍼워드 홈',
  },
  en: {
    title: 'Legal Notice and Disclaimer of Liability',
    date: 'Effective December 23, 2026',
    notice: {
      h: 'Important notice',
      c: [
        'You bear all legal responsibility arising from your use of any document generated through this service.',
        'Documents are drafts for reference only and have not been reviewed by an attorney or other professional.',
        'PummaCreative accepts no legal liability for the content, validity or results of use of any document.',
        'By checking the consent box on the download screen, you agree to this notice. If you do not agree, you may not download or use any document.',
      ],
    },
    intro:
      'This notice governs the use of, and responsibility for, documents (“Documents”) that you generate or download through SuperWord (the “Service”), operated by PummaCreative (the “Company”).',
    articles: [
      {
        h: 'Exclusion of Liability',
        c: [
          {
            t: 'The Company is not liable for any of the following arising from your preparation, modification, signing, delivery or submission of a Document:',
            strong: true,
            li: [
              'the invalidity, rescission or termination of all or part of a contract or provision;',
              'any dispute, lawsuit or claim involving a counterparty or third party, including settlements and attorney fees;',
              'any fine, penalty, additional tax, corrective order or other administrative or criminal consequence;',
              'any failure to recover a debt, loss of a right, or missed filing or claim deadline;',
              'any refusal by an agency, court, financial institution or counterparty to accept a Document;',
              'any loss caused by an omitted provision, a provision unsuited to your circumstances, or a change in law not reflected in a Document;',
              'any loss caused by reliance on AI-generated text, automated calculations or on-screen guidance; or',
              'any loss caused by your input errors or by changes made after download.',
            ],
          },
          { t: 'The Company is not liable for any indirect, incidental, special, consequential or punitive damages, including lost business, lost profits, lost opportunities or damage to reputation.', strong: true },
          { t: 'Sections 1.1 and 1.2 do not apply to damage caused by the Company’s intent or gross negligence, or to liability that cannot be excluded under applicable law.' },
        ],
      },
      {
        h: 'Your Responsibilities',
        c: [
          {
            t: 'Before using a Document, you must review it in full and confirm:',
            li: [
              'the accuracy of all names, addresses, amounts, dates and account details entered;',
              'that no blanks or [ ] placeholders remain;',
              'that no provision is unnecessary or missing for your circumstances;',
              'that the Document complies with current law in the place where it will be used; and',
              'whether signatures, witnesses, notarization, filing or other formalities are required.',
            ],
          },
          { t: 'By signing a Document, delivering it to a counterparty or submitting it to an agency, you confirm that you have reviewed its content and elected to use it at your own discretion.' },
          { t: 'You must not represent a Document as having been reviewed by a professional, or use a Document to state false information, deceive any person or violate any law.' },
          { t: 'If a counterparty or third party brings a claim or objection against the Company in connection with your use of a Document, you must resolve it at your own responsibility and expense and indemnify the Company for its resulting losses.', strong: true },
        ],
      },
      {
        h: 'Professional Review',
        c: [
          {
            t: 'You must obtain a review by an attorney or other qualified professional before signing, delivering or submitting any of the following:',
            strong: true,
            li: [
              'employment documents, including offer letters, warnings, performance reviews and pay records: missing or unlawful terms may result in penalties, wage claims or employment claims;',
              'promissory notes, bills of sale, leases and settlements: a provision may be unenforceable, or money or property may not be recoverable;',
              'contractor, supply and nondisclosure agreements: disputes may arise over payment, damages, worker classification or ownership of work; and',
              'powers of attorney, incident reports and formal notices: a Document may confer broad authority on another person or be used as evidence against you.',
            ],
          },
          { t: 'You must not rely solely on the Service to prepare documents for litigation, an investigation or an existing dispute, for high-value transactions, or for filings subject to a legal deadline.' },
        ],
      },
      {
        h: 'Territory and Governing Law',
        c: [
          { t: 'Each template is based on general practice in the country indicated (the Republic of Korea, the United States or Japan) and is not represented to be suitable for every state, region, industry or circumstance in that country.' },
          { t: 'A Document may have a different effect if it is used in another country or region, entered into with a foreign counterparty, or translated. You are responsible for confirming that it complies with the law of the place of use.' },
          { t: 'Changing the display language of the Service does not change the country on which a template is based.' },
          { t: 'This notice and the liability of the Company are governed by the laws of the Republic of Korea. If a translation differs from the Korean version, the Korean version prevails.' },
        ],
      },
      {
        h: 'No Legal Advice',
        c: [
          { t: 'The Company is not a law firm, labor consultancy or tax firm and does not provide legal, labor or tax advice in any country.' },
          { t: 'The Company does not make legal determinations about your circumstances or individually review the Documents you generate.' },
          { t: 'Use of the Service does not create an attorney-client relationship. On-screen guidance and AI responses are not legal opinions.' },
          { t: 'The Company is not a party to, or an agent in, any contract you enter into and has no authority to determine or interpret its provisions.' },
        ],
      },
      {
        h: 'Disclaimer of Warranties',
        c: [{ t: 'Documents are provided “as is”. The Company makes no warranty, express or implied, as to the validity, accuracy, completeness or currency of any Document, its merchantability, or its fitness for a particular purpose.', strong: true }],
      },
      {
        h: 'How Documents Are Generated',
        c: [
          { t: 'Documents are generated by applying your entries to pre-written templates. Provisions are added or omitted according to the options you select.' },
          { t: 'If you use the AI chat or custom template features, the text is written by artificial intelligence and may contain statements that are inaccurate or inconsistent with the law.' },
          { t: 'Calculated amounts, taxes, interest and deadlines are based on general standards and are for reference only.' },
        ],
      },
      {
        h: 'Effect of Consent',
        c: [
          { t: 'By checking the consent box on the download screen, you are deemed to have read and agreed to this notice in its entirety.', strong: true },
          { t: 'If any provision of this notice is held invalid, the remaining provisions remain in effect.' },
          { t: 'Matters not addressed in this notice are governed by the Terms of Service. Refunds of download passes are governed by the Refund Policy.' },
        ],
      },
      { h: 'Contact', c: [{ t: `Errors in a Document or changes in law not reflected in it may be reported to ${mail}. The Company does not provide legal consultation on individual matters.` }] },
    ],
    home: 'SuperWord home',
  },
  ja: {
    title: '文書の使用および法的責任に関する告知',
    date: '施行日: 2026年12月23日',
    notice: {
      h: '重要事項',
      c: [
        '本サービスで生成した文書の使用により生じる一切の法的責任は、当該文書を使用した利用者本人が負うものとします。',
        '文書は参考用の草案であり、弁護士その他の専門家による確認を受けていません。',
        'PummaCreativeは、文書の内容、効力および使用の結果について、いかなる法的責任も負いません。',
        'ダウンロード画面の同意欄にチェックすると、本告知に同意したものとします。同意しない場合、文書をダウンロードまたは使用することはできません。',
      ],
    },
    intro:
      '本告知は、PummaCreative(以下「当社」といいます。)が運営するSuperWord(以下「本サービス」といいます。)において利用者が生成またはダウンロードした文書(以下「文書」といいます。)の使用条件および責任の帰属を定めるものです。',
    articles: [
      {
        h: '当社の免責',
        c: [
          {
            t: '当社は、利用者が文書を作成、修正、署名、交付、送付または提出したことにより生じた次の各号の結果について、責任を負いません。',
            strong: true,
            li: [
              '契約または条項の全部もしくは一部の無効、取消しまたは解除',
              '相手方または第三者との紛争、訴訟、損害賠償請求ならびにこれに伴う和解金および弁護士費用',
              '過料、罰金、加算税、是正命令その他の行政上または刑事上の不利益',
              '債権の回収不能、権利の喪失、届出または請求の期限の徒過',
              '官公庁、裁判所、金融機関または取引の相手方による文書の受理拒否',
              '条項の欠落、個別の事情との不一致または法改正の未反映による損害',
              '人工知能が作成した文面、自動計算の結果または画面の案内を信頼したことによる損害',
              '利用者の誤入力またはダウンロード後の修正による損害',
            ],
          },
          { t: '当社は、営業上の損失、逸失利益、取引機会の喪失、信用の毀損その他の間接損害、特別損害および結果的損害について、責任を負いません。', strong: true },
          { t: '前2項は、当社の故意または重大な過失による損害および法令上排除できない責任には適用しません。' },
        ],
      },
      {
        h: '利用者の責任',
        c: [
          {
            t: '利用者は、文書を使用する前に文書全体を確認し、次の各号の事項を自ら確認しなければなりません。',
            li: [
              '氏名、住所、金額、日付、口座その他の入力内容の正確性',
              '空欄または[ ]の表示の有無',
              '個別の事情に照らして不要な条項または不足している条項の有無',
              '現行法令および文書を使用する地域の規定への適合性',
              '署名、押印、公証、届出、収入印紙の貼付その他の手続きの要否',
            ],
          },
          { t: '利用者が文書に署名し、これを相手方に交付し、または機関に提出した場合、利用者は文書の内容を確認し、自らの判断で使用したものとみなします。' },
          { t: '利用者は、文書を専門家が確認したものと表示し、または虚偽の事実の記載、他人に対する欺罔もしくは法令違反の目的で文書を使用してはなりません。' },
          { t: '利用者による文書の使用に関連して相手方または第三者が当社に請求または異議の申立てを行った場合、利用者は自己の責任と費用によりこれを解決し、当社に生じた損害を賠償するものとします。', strong: true },
        ],
      },
      {
        h: '専門家による確認',
        c: [
          {
            t: '利用者は、次の各号の文書に署名し、またはこれを交付もしくは提出する前に、弁護士、社会保険労務士、税理士その他の当該分野の専門家による確認を受けなければなりません。',
            strong: true,
            li: [
              '雇用契約書、労働条件通知書、給与明細書その他の労務関連文書: 法定記載事項の欠落または基準未達の場合、罰金または賃金に関する紛争が生じることがあります。',
              '賃貸借契約書、金銭借用書: 条項が無効となり、または敷金もしくは貸付金を回収できないことがあります。',
              '業務委託契約書、秘密保持契約書: 報酬、損害賠償または権利の帰属に関する紛争が生じることがあります。',
              '委任状、退職届、始末書: 記載内容が利用者に不利な証拠として使用されることがあります。',
            ],
          },
          { t: '訴訟、捜査またはすでに生じている紛争において提出する文書、取引金額の大きい文書および法定期限のある届出文書は、本サービスのみに依拠して作成してはなりません。' },
        ],
      },
      {
        h: '適用地域および準拠法',
        c: [
          { t: '書式は、各書式に表示された国(大韓民国、米国または日本)の一般的な慣行に基づいて作成されたものであり、当該国のすべての地域、業種および個別の事情に適合することを意味しません。' },
          { t: '文書を他の国もしくは地域で使用し、外国の相手方と締結し、または翻訳して使用する場合、その効力が異なることがあり、使用する地域の法令への適合性は利用者が確認しなければなりません。' },
          { t: '本サービスの表示言語を変更しても、書式が基づく国は変更されません。' },
          { t: '本告知の解釈および当社の責任については、大韓民国の法律を適用します。翻訳版と韓国語版の内容が異なる場合は、韓国語版が優先します。' },
        ],
      },
      {
        h: '法的助言の不存在',
        c: [
          { t: '当社は法律事務所、社会保険労務士事務所または税理士事務所ではなく、いずれの国においても法律、労務または税務に関する助言を提供しません。' },
          { t: '当社は、利用者の個別の事案を法的に判断し、または利用者が生成した文書を個別に確認することはありません。' },
          { t: '本サービスの利用により当社と利用者との間に委任関係は成立せず、画面の案内および人工知能の回答は法的意見に該当しません。' },
          { t: '当社は、利用者が締結した契約の当事者または代理人ではなく、条項を決定または解釈する権限を有しません。' },
        ],
      },
      {
        h: '保証の否認',
        c: [{ t: '文書は現状のまま提供されるものであり、当社は、文書の有効性、正確性、完全性、最新の法令の反映および特定の目的への適合性を保証しません。', strong: true }],
      },
      {
        h: '文書の生成方法',
        c: [
          { t: '文書は、あらかじめ作成された書式に利用者の入力内容を反映して生成され、利用者が選択した項目に応じて条項が追加または除外されます。' },
          { t: '人工知能との対話またはカスタム書式の機能を利用する場合、文面は人工知能が作成し、事実と異なる内容または法令に適合しない内容が含まれることがあります。' },
          { t: '金額、税金、利息および期限の計算結果は、一般的な基準に基づく参考資料です。' },
        ],
      },
      {
        h: '同意の効力',
        c: [
          { t: '利用者がダウンロード画面の同意欄にチェックした時点で、本告知の全内容を確認し、これに同意したものとします。', strong: true },
          { t: '本告知の一部の条項が無効と判断された場合であっても、残りの条項の効力には影響しません。' },
          { t: '本告知に定めのない事項は利用規約に従い、利用券の返金は返金ポリシーに従います。' },
        ],
      },
      { h: 'お問い合わせ', c: [{ t: `文書の誤りまたは法改正の未反映に関するご連絡は、${mail}で受け付けます。個別の事案に関する法律相談は行いません。` }] },
    ],
    home: 'SuperWord ホーム',
  },
};
