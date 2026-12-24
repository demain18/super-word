import type { Lang } from '@/i18n/messages';
import { A, Note, P, Sec, Ul, type PolicyDoc } from '@/components/layout/doc-parts';
import { GA_ID } from '@/lib/analytics';
import { COMPANY_INFO, companyFor, isFilled } from '@/lib/company-info';

type L10n = Record<Lang, string>;
interface Transfer {
  to: string;
  contact: string;
  country: L10n;
  items: L10n;
  purpose: L10n;
  keep: L10n;
}

const GOOGLE_CONTACT = 'https://support.google.com/policies/contact/general_privacy_form';
const GOOGLE_COUNTRY: L10n = {
  ko: '미국과 Google이 시설을 둔 국가',
  en: 'United States and other countries where Google has facilities',
  ja: '米国およびGoogleが施設を置く国',
};

/** 국외 이전 고지 항목(개인정보 보호법 제28조의8). 위탁 업체나 서버 지역이 바뀌면 여기도 고친다 */
const TRANSFERS: Transfer[] = [
  {
    to: 'Railway Corporation',
    contact: 'privacy@railway.com',
    country: {
      ko: '싱가포르(서버와 데이터 보관), 미국(운영사)',
      en: 'Singapore (servers and data storage), United States (operator)',
      ja: 'シンガポール(サーバーとデータの保管)、米国(運営会社)',
    },
    items: {
      ko: '회원 정보, 입력한 내용과 문서, 이용권과 다운로드 이력, 접속 기록',
      en: 'Member information, content you enter and documents, credit and download history, access logs',
      ja: '会員情報、入力内容と文書、利用券とダウンロードの履歴、アクセス記録',
    },
    purpose: { ko: '서비스 운영과 데이터 보관', en: 'Operating the Service and storing data', ja: '本サービスの運営とデータの保管' },
    keep: { ko: '3항의 보유 기간까지', en: 'For the retention periods in Section 3', ja: '第3項の保有期間まで' },
  },
  {
    to: 'Google LLC',
    contact: GOOGLE_CONTACT,
    country: GOOGLE_COUNTRY,
    items: {
      ko: '소셜 로그인 정보, AI 기능에서 보낸 요청과 문서 내용, 글꼴을 내려받을 때의 IP 주소와 브라우저 정보',
      en: 'Social sign-in information, requests and document content sent through AI features, and the IP address and browser information sent when fonts are downloaded',
      ja: 'ソーシャルログイン情報、AI機能で送信した依頼と文書の内容、フォントのダウンロード時のIPアドレスとブラウザ情報',
    },
    purpose: {
      ko: '로그인 인증, AI 답변 생성, 웹 글꼴 제공',
      en: 'Sign-in authentication, generating AI responses, providing web fonts',
      ja: 'ログイン認証、AIの回答の生成、Webフォントの提供',
    },
    keep: {
      ko: 'AI 요청과 답변은 55일, 그 밖의 정보는 Google 개인정보처리방침에 따름',
      en: '55 days for AI requests and responses. Other information is kept according to the Google Privacy Policy',
      ja: 'AIへの依頼と回答は55日、その他の情報はGoogleのプライバシーポリシーに従う',
    },
  },
  // 측정 ID를 넣어 방문 통계를 켰을 때만 고지한다
  ...(GA_ID
    ? [
        {
          to: 'Google LLC (Google Analytics)',
          contact: GOOGLE_CONTACT,
          country: GOOGLE_COUNTRY,
          items: {
            ko: '쿠키 식별자, 본 화면과 이용 단계, 고른 양식의 종류, 기기와 브라우저 정보, 대략적인 지역',
            en: 'Cookie identifiers, screens viewed and steps reached, type of template chosen, device and browser information, approximate region',
            ja: 'Cookieの識別子、閲覧した画面と利用の段階、選択した書式の種類、端末とブラウザの情報、おおよその地域',
          },
          purpose: {
            ko: '방문 통계와 서비스 개선(쿠키를 허용한 경우에만)',
            en: 'Visitor statistics and improving the Service (only if you allow cookies)',
            ja: 'アクセス統計と本サービスの改善(Cookieを許可した場合のみ)',
          },
          keep: {
            ko: '이용자 단위 기록은 2개월, 쿠키는 최대 2년',
            en: '2 months for user-level records, up to 2 years for cookies',
            ja: '利用者単位の記録は2か月、Cookieは最長2年',
          },
        },
      ]
    : []),
  {
    to: 'Paddle.com Market Limited',
    contact: 'privacy@paddle.com',
    country: {
      ko: '영국과 Paddle 계열사가 있는 미국, 아일랜드, 캐나다',
      en: 'United Kingdom, and the United States, Ireland and Canada, where Paddle affiliates are located',
      ja: '英国、およびPaddleの関連会社がある米国、アイルランド、カナダ',
    },
    items: { ko: '이메일 주소, 결제와 환불 정보', en: 'Email address, payment and refund information', ja: 'メールアドレス、決済と返金の情報' },
    purpose: {
      ko: '결제, 환불, 세금 처리(판매 대행)',
      en: 'Processing payments, refunds and taxes (as Merchant of Record)',
      ja: '決済、返金、税金の処理(販売代行)',
    },
    keep: { ko: 'Paddle 개인정보처리방침에 따름', en: 'According to the Paddle Privacy Policy', ja: 'Paddleのプライバシーポリシーに従う' },
  },
];

const TRANSFER_LABELS: Record<Lang, [string, string, string, string]> = {
  ko: ['이전 국가', '이전 항목', '이용 목적', '보유 기간'],
  en: ['Countries', 'Information transferred', 'Purpose', 'Retention'],
  ja: ['移転先の国', '移転する項目', '利用目的', '保有期間'],
};

const transfers = (lang: Lang) => {
  const [country, items, purpose, keep] = TRANSFER_LABELS[lang];
  return TRANSFERS.map((t) => (
    <div key={t.to} style={{ marginTop: 14, overflowWrap: 'anywhere' }}>
      <p>
        <strong>{t.to}</strong> ({t.contact})
      </p>
      <Ul>
        <li>{country}: {t.country[lang]}</li>
        <li>{items}: {t.items[lang]}</li>
        <li>{purpose}: {t.purpose[lang]}</li>
        <li>{keep}: {t.keep[lang]}</li>
      </Ul>
    </div>
  ));
};

const officer = (lang: Lang, [name, company, email, phone]: [string, string, string, string]) => (
  <Ul>
    <li>{name}: {companyFor(lang).ceo}</li>
    <li>{company}: {companyFor(lang).name}</li>
    <li>{email}: {COMPANY_INFO.email}</li>
    {isFilled(COMPANY_INFO.phone) && <li>{phone}: {COMPANY_INFO.phone}</li>}
  </Ul>
);

/** 한국어가 기준이다. 한 언어를 고치면 나머지 두 언어와 시행일도 함께 고친다 */
export const PRIVACY: Record<Lang, PolicyDoc> = {
  ko: {
    title: '개인정보처리방침',
    date: '시행일: 2026년 12월 24일',
    body: (
      <>
        <Sec>
          <p>
            {COMPANY_INFO.name}(이하 “회사”)는 {COMPANY_INFO.serviceName}(이하 “서비스”) 이용자의 개인정보를 중요하게 생각하며, 「개인정보
            보호법」 등 관련 법령을 준수합니다. 본 방침은 회사가 어떤 개인정보를 어떤 목적으로 수집·이용하며, 어떻게 보관·파기하는지를
            안내합니다.
          </p>
        </Sec>
        <Sec h="1. 수집하는 개인정보 항목">
          <Ul>
            <li>
              <strong>회원 가입·로그인(Google 소셜 로그인):</strong> 이메일 주소, 이름, 프로필 사진, 소셜 계정 고유 식별자
            </li>
            <li>
              <strong>결제 시:</strong> 결제 승인 정보(주문번호, 결제수단, 결제금액, 결제 결과). 카드번호 등 민감한 결제 인증정보는 판매
              대행사(Paddle)가 처리하며 회사는 보관하지 않습니다.
            </li>
            <li>
              <strong>서비스 이용 시:</strong> 이용자가 문서 생성을 위해 입력한 내용, 생성·다운로드한 문서 및 이력, 이용권 보유 및 차감
              내역, 법적 고지 동의 기록(동의 시각, 고지 버전)
            </li>
            <li>
              <strong>AI 기능 이용 시:</strong> 이용자가 AI에 보낸 요청 문장, 그때 작성하던 문서의 입력값과 본문, 문서에서 선택한 부분. 이
              내용은 답을 만들기 위해 Google에 전송됩니다(5항 참고). 회사는 AI 사용 기록으로 기능 종류, 사용량, 이용 시각을 남기며 이
              기록에 요청 문장은 넣지 않습니다.
            </li>
            <li>
              <strong>자동 수집:</strong> 접속 로그, 쿠키, 기기·브라우저 정보(서비스 제공 및 부정 이용 방지 목적)
            </li>
          </Ul>
          <P>
            ‘회사 정보’에 저장한 상호, 주소, 직인 이미지는 이용자의 브라우저에만 보관됩니다. 문서에 넣은 회사 정보는 그 문서의 일부로
            저장됩니다.
          </P>
        </Sec>
        <Sec h="2. 개인정보의 수집·이용 목적">
          <Ul>
            <li>회원 식별 및 로그인, 본인 확인</li>
            <li>문서 생성·다운로드 등 서비스 제공 및 이용권 관리</li>
            <li>AI를 이용한 입력값 정리, 문서 초안 작성과 수정</li>
            <li>결제 처리, 환불 및 청구 관련 업무</li>
            <li>고객 문의 응대 및 분쟁 처리</li>
            <li>부정 이용 방지 및 서비스 개선</li>
          </Ul>
        </Sec>
        <Sec h="3. 보유 및 이용 기간">
          <Ul>
            <li>회원 정보: 회원 탈퇴 시 지체 없이 파기. 단, 관계 법령에 따라 보존이 필요한 경우 해당 기간 동안 보관합니다.</li>
            <li>작업한 문서: 이용자(브라우저)마다 최근 작업 99건까지 보관하며, 넘으면 오래된 것부터 삭제합니다.</li>
            <li>
              전자상거래법에 따른 보존:
              <Ul>
                <li>계약 또는 청약철회 등에 관한 기록: 5년</li>
                <li>대금결제 및 재화 등의 공급에 관한 기록: 5년</li>
                <li>소비자의 불만 또는 분쟁처리에 관한 기록: 3년</li>
              </Ul>
            </li>
          </Ul>
        </Sec>
        <Sec h="4. 개인정보의 제3자 제공">
          <p>
            회사는 이용자의 개인정보를 본 방침에서 고지한 범위를 넘어 제3자에게 제공하지 않습니다. 다만 결제 처리를 위해 판매
            대행사(Paddle)에 결제에 필요한 정보가 제공되며, 법령에 근거하거나 수사기관의 적법한 요청이 있는 경우 예외로 합니다.
          </p>
        </Sec>
        <Sec h="5. 개인정보 처리의 위탁">
          <p>회사는 원활한 서비스 제공을 위해 아래와 같이 개인정보 처리 업무를 위탁하고 있습니다.</p>
          <Ul>
            <li>
              <strong>Paddle:</strong> 결제, 환불, 세금 처리 및 결제 도용 방지(판매 대행사)
            </li>
            <li>
              <strong>Railway Corporation:</strong> 서비스 운영 및 데이터 보관(클라우드 인프라)
            </li>
            <li>
              <strong>Google LLC:</strong> 소셜 로그인(인증) 처리, AI 기능(Gemini API) 처리
            </li>
          </Ul>
          <P>
            <strong>AI 기능에서 Google로 전송되는 정보</strong>
          </P>
          <Ul>
            <li>
              AI에 보낸 요청과 최근 대화, 작성 중인 문서의 입력값과 본문이 전송됩니다. 문서에 이름, 주소, 급여 같은 개인정보를 적었다면 함께
              전송됩니다.
            </li>
            <li>회원의 로그인 이름과 이메일, 결제 정보, 직인 이미지는 AI 요청에 붙여 보내지 않습니다.</li>
            <li>
              Google은 부정 사용을 막기 위해 요청과 답변을 55일 동안 보관합니다. 그 밖의 이용 범위는{' '}
              <A href="https://ai.google.dev/gemini-api/terms">Gemini API 이용약관</A>을 따릅니다.
            </li>
            <li>
              주민등록번호, 계좌번호, 건강 정보처럼 민감한 내용은 AI에 보내지 마세요. AI를 쓰지 않고 입력 칸을 직접 채우면 Gemini로 전송되는
              내용이 없습니다.
            </li>
          </Ul>
        </Sec>
        <Sec h="6. 개인정보의 국외 이전">
          <p>
            회사는 이용자와의 계약을 이행하기 위해 아래와 같이 개인정보를 국외에서 처리하거나 보관합니다. 모두 서비스를 이용하는 시점에
            암호화된 통신망(HTTPS)으로 전송됩니다.
          </p>
          {transfers('ko')}
          <P>
            국외 이전을 원하지 않으면 해당 기능을 쓰지 않거나 10항의 문의처로 거부 의사를 알려 주시면 됩니다. AI 이전을 거부하면 AI 기능만,
            Paddle 이전을 거부하면 결제만 이용할 수 없습니다. Railway는 서비스 운영과 문서 보관에 꼭 필요해, 거부하면 서비스를 이용할 수
            없습니다.
          </P>
        </Sec>
        <Sec h="7. 쿠키와 방문 통계" id="cookies">
          <p>
            <strong>꼭 필요한 쿠키</strong>는 동의 없이 사용합니다. 막으면 로그인이나 설정 저장이 되지 않을 수 있습니다.
          </p>
          <Ul>
            <li>로그인 상태 유지</li>
            <li>고른 언어와 문서 기준 국가(sw_lang, sw_region): 1년</li>
            <li>쿠키 선택 기록(sw_consent): 180일</li>
            <li>결제 창을 열면 Paddle이 결제에 필요한 쿠키를 사용할 수 있습니다.</li>
          </Ul>
          {GA_ID ? (
            <>
              <P>
                <strong>방문 통계 쿠키(Google Analytics)</strong>는 허용한 경우에만 사용합니다. 어떤 화면을 보고 어느 단계까지 이용했는지를
                집계하며, 문서에 적은 내용과 검색어, 이름, 이메일은 보내지 않습니다.
              </P>
              <P>거부해도 모든 기능을 쓸 수 있고, 화면 아래 ‘쿠키 설정’에서 언제든 선택을 바꿀 수 있습니다.</P>
            </>
          ) : (
            <P>방문 통계나 광고를 위한 쿠키는 사용하지 않습니다.</P>
          )}
        </Sec>
        <Sec h="8. 정보주체의 권리와 행사 방법">
          <p>
            이용자는 언제든지 본인의 개인정보에 대한 열람·정정·삭제·처리정지를 요청할 수 있으며, 회원 탈퇴를 통해 개인정보 수집·이용 동의를
            철회할 수 있습니다. 요청은 아래 문의처로 접수해 주시면 지체 없이 조치합니다.
          </p>
        </Sec>
        <Sec h="9. 개인정보의 파기">
          <p>
            개인정보는 보유기간이 경과하거나 처리 목적이 달성되면 지체 없이 파기합니다. 전자적 파일은 복구가 불가능한 방법으로 영구 삭제하며,
            출력물 등은 분쇄 또는 소각합니다.
          </p>
        </Sec>
        <Sec h="10. 개인정보 보호책임자">{officer('ko', ['성명', '상호', '이메일', '전화'])}</Sec>
        <Note>본 방침은 법령·서비스 변경에 따라 수정될 수 있으며, 변경 시 본 페이지를 통해 사전 고지합니다.</Note>
      </>
    ),
  },
  en: {
    title: 'Privacy Policy',
    date: 'Effective December 24, 2026',
    body: (
      <>
        <Sec>
          <p>
            {COMPANY_INFO.nameEn} (the “Company”) values the personal information of users of SuperWord (the “Service”) and complies with the
            Personal Information Protection Act of the Republic of Korea and other applicable laws. This policy explains what personal
            information we collect, why we use it, and how we store and destroy it.
          </p>
        </Sec>
        <Sec h="1. Information We Collect">
          <Ul>
            <li>
              <strong>When you sign up or sign in (Google sign-in):</strong> email address, name, profile picture and the unique identifier of
              your social account
            </li>
            <li>
              <strong>When you pay:</strong> payment confirmation details (order number, payment method, amount and result). Sensitive payment
              credentials such as card numbers are handled by our Merchant of Record, Paddle, and are not stored by the Company.
            </li>
            <li>
              <strong>When you use the Service:</strong> the content you enter to create documents, the documents you generate or download and
              their history, your credit balance and usage, and records of your consent to the Legal Notice (time of consent and version of the
              notice)
            </li>
            <li>
              <strong>When you use AI features:</strong> the requests you send to the AI, the entries and text of the document you are working
              on at the time, and any part of the document you select. This content is sent to Google to produce a response (see Section 5). In
              our AI usage records we keep the type of feature, the amount of use and the time of use, but not the text of your requests.
            </li>
            <li>
              <strong>Collected automatically:</strong> access logs, cookies, and device and browser information (to provide the Service and
              prevent misuse)
            </li>
          </Ul>
          <P>
            The company name, address and seal image you save under “Company profile” are stored only in your browser. Company information that you
            place in a document is stored as part of that document.
          </P>
        </Sec>
        <Sec h="2. How We Use Information">
          <Ul>
            <li>To identify members, sign them in and verify their identity</li>
            <li>To provide the Service, including creating and downloading documents, and to manage credits</li>
            <li>To organize your entries and to draft and revise documents using AI</li>
            <li>To process payments, refunds and billing</li>
            <li>To respond to inquiries and resolve disputes</li>
            <li>To prevent misuse and improve the Service</li>
          </Ul>
        </Sec>
        <Sec h="3. How Long We Keep Information">
          <Ul>
            <li>
              Member information: destroyed without delay when you close your account. Where the law requires us to keep it, we keep it for the
              required period.
            </li>
            <li>
              Documents you work on: up to the 99 most recent for each user (browser). Beyond that number, the oldest are deleted first.
            </li>
            <li>
              Records kept under the Korean Act on Consumer Protection in Electronic Commerce:
              <Ul>
                <li>Records of contracts and withdrawals: 5 years</li>
                <li>Records of payments and the supply of goods or services: 5 years</li>
                <li>Records of consumer complaints and disputes: 3 years</li>
              </Ul>
            </li>
          </Ul>
        </Sec>
        <Sec h="4. Sharing with Third Parties">
          <p>
            We do not provide your personal information to third parties beyond what is described in this policy. The exceptions are the
            information our Merchant of Record, Paddle, needs to process payments, and cases where disclosure is based on law or on a lawful
            request from an investigative authority.
          </p>
        </Sec>
        <Sec h="5. Service Providers">
          <p>To run the Service, we entrust the processing of personal information to the following providers.</p>
          <Ul>
            <li>
              <strong>Paddle:</strong> payments, refunds, taxes and payment fraud prevention (Merchant of Record)
            </li>
            <li>
              <strong>Railway Corporation:</strong> operating the Service and storing data (cloud infrastructure)
            </li>
            <li>
              <strong>Google LLC:</strong> social sign-in (authentication) and AI features (Gemini API)
            </li>
          </Ul>
          <P>
            <strong>Information sent to Google by AI features</strong>
          </P>
          <Ul>
            <li>
              Your request to the AI, the recent conversation, and the entries and text of the document you are working on are sent. If the
              document contains personal information such as names, addresses or salaries, that information is sent as well.
            </li>
            <li>Your sign-in name and email, payment information and seal image are not attached to AI requests.</li>
            <li>
              Google keeps requests and responses for 55 days to prevent abuse. Other use of the data is governed by the{' '}
              <A href="https://ai.google.dev/gemini-api/terms">Gemini API Terms</A>.
            </li>
            <li>
              Please do not send sensitive content such as government ID numbers, bank account numbers or health information to the AI. If you
              fill in the fields yourself without using AI, nothing is sent to Gemini.
            </li>
          </Ul>
        </Sec>
        <Sec h="6. International Transfers">
          <p>
            To perform our contract with you, we process or store personal information outside the Republic of Korea as described below. In each
            case the information is sent over an encrypted connection (HTTPS) at the time you use the Service.
          </p>
          {transfers('en')}
          <P>
            If you do not want your information transferred, you can avoid using the feature concerned or tell us through the contact in Section
            10. If you refuse the transfer for AI, only the AI features become unavailable. If you refuse the transfer to Paddle, only payment
            becomes unavailable. Railway is essential to running the Service and storing documents, so the Service cannot be used if you refuse
            that transfer.
          </P>
        </Sec>
        <Sec h="7. Cookies and Visitor Statistics" id="cookies">
          <p>
            <strong>Strictly necessary cookies</strong> are used without consent. If you block them, sign-in or saved settings may not work.
          </p>
          <Ul>
            <li>Keeping you signed in</li>
            <li>Your chosen language and document country (sw_lang, sw_region): 1 year</li>
            <li>Your cookie choice (sw_consent): 180 days</li>
            <li>When you open the checkout, Paddle may use cookies needed for payment.</li>
          </Ul>
          {GA_ID ? (
            <>
              <P>
                <strong>Visitor statistics cookies (Google Analytics)</strong> are used only if you allow them. They count which screens are
                viewed and how far visitors get. The content of your documents, your search terms, your name and your email are not sent.
              </P>
              <P>
                You can use every feature even if you decline, and you can change your choice at any time under “Cookie settings” at the
                bottom of the page.
              </P>
            </>
          ) : (
            <P>We do not use cookies for visitor statistics or advertising.</P>
          )}
        </Sec>
        <Sec h="8. Your Rights">
          <p>
            You may at any time ask us to give you access to your personal information, correct it, delete it or stop processing it. You may
            withdraw your consent to its collection and use by closing your account. Send your request to the contact below and we will act on
            it without delay.
          </p>
        </Sec>
        <Sec h="9. Destroying Information">
          <p>
            We destroy personal information without delay once the retention period ends or the purpose of processing is fulfilled. Electronic
            files are permanently deleted in a way that prevents recovery, and printed material is shredded or incinerated.
          </p>
        </Sec>
        <Sec h="10. Privacy Officer">{officer('en', ['Name', 'Company', 'Email', 'Phone'])}</Sec>
        <Note>
          This policy may be revised when the law or the Service changes. We will announce changes on this page in advance. If this translation
          differs from the Korean version, the Korean version prevails.
        </Note>
      </>
    ),
  },
  ja: {
    title: 'プライバシーポリシー',
    date: '施行日: 2026年12月24日',
    body: (
      <>
        <Sec>
          <p>
            {COMPANY_INFO.nameEn}(以下「当社」といいます。)は、SuperWord(以下「本サービス」といいます。)の利用者の個人情報を大切に考え、大韓民国の個人情報保護法その他の関連法令を遵守します。本ポリシーは、当社がどのような個人情報をどのような目的で収集、利用し、どのように保管、破棄するかを説明するものです。
          </p>
        </Sec>
        <Sec h="1. 収集する個人情報">
          <Ul>
            <li>
              <strong>会員登録、ログイン時(Googleログイン):</strong> メールアドレス、氏名、プロフィール写真、ソーシャルアカウントの固有識別子
            </li>
            <li>
              <strong>決済時:</strong> 決済の承認情報(注文番号、決済手段、決済金額、決済結果)。カード番号などの重要な決済認証情報は販売代行会社(Paddle)が処理し、当社は保管しません。
            </li>
            <li>
              <strong>本サービスの利用時:</strong> 文書の生成のために入力した内容、生成またはダウンロードした文書とその履歴、利用券の保有と使用の履歴、法的告知への同意の記録(同意の日時、告知の版)
            </li>
            <li>
              <strong>AI機能の利用時:</strong> AIに送信した依頼文、そのとき作成していた文書の入力値と本文、文書で選択した部分。これらの内容は回答を作成するためにGoogleへ送信されます(第5項参照)。当社はAIの利用記録として機能の種類、使用量、利用日時を残しますが、この記録に依頼文は含めません。
            </li>
            <li>
              <strong>自動的に収集する情報:</strong> アクセスログ、Cookie、端末とブラウザの情報(本サービスの提供および不正利用の防止のため)
            </li>
          </Ul>
          <P>
            「会社情報」に保存した会社名、住所、社印の画像は、利用者のブラウザにのみ保管されます。文書に入れた会社情報は、その文書の一部として保存されます。
          </P>
        </Sec>
        <Sec h="2. 個人情報の利用目的">
          <Ul>
            <li>会員の識別、ログインおよび本人確認</li>
            <li>文書の生成、ダウンロードなど本サービスの提供および利用券の管理</li>
            <li>AIを利用した入力値の整理、文書の下書きの作成と修正</li>
            <li>決済、返金および請求に関する業務</li>
            <li>お問い合わせへの対応および紛争の処理</li>
            <li>不正利用の防止および本サービスの改善</li>
          </Ul>
        </Sec>
        <Sec h="3. 保有期間">
          <Ul>
            <li>会員情報: 退会時に遅滞なく破棄します。ただし、関連法令により保存が必要な場合は、当該期間保管します。</li>
            <li>作業した文書: 利用者(ブラウザ)ごとに直近99件まで保管し、これを超えると古いものから削除します。</li>
            <li>
              大韓民国の電子商取引法に基づく保存:
              <Ul>
                <li>契約または申込みの撤回等に関する記録: 5年</li>
                <li>代金の決済および財貨等の供給に関する記録: 5年</li>
                <li>消費者の苦情または紛争の処理に関する記録: 3年</li>
              </Ul>
            </li>
          </Ul>
        </Sec>
        <Sec h="4. 個人情報の第三者提供">
          <p>
            当社は、本ポリシーで告知した範囲を超えて利用者の個人情報を第三者に提供しません。ただし、決済の処理に必要な情報を販売代行会社(Paddle)に提供する場合、および法令に基づく場合または捜査機関から適法な要請があった場合は例外とします。
          </p>
        </Sec>
        <Sec h="5. 個人情報の取扱いの委託">
          <p>当社は、本サービスを円滑に提供するため、次のとおり個人情報の取扱業務を委託しています。</p>
          <Ul>
            <li>
              <strong>Paddle:</strong> 決済、返金、税金の処理および決済の不正利用の防止(販売代行会社)
            </li>
            <li>
              <strong>Railway Corporation:</strong> 本サービスの運営およびデータの保管(クラウド基盤)
            </li>
            <li>
              <strong>Google LLC:</strong> ソーシャルログイン(認証)の処理、AI機能(Gemini API)の処理
            </li>
          </Ul>
          <P>
            <strong>AI機能でGoogleに送信される情報</strong>
          </P>
          <Ul>
            <li>
              AIへの依頼と直近の会話、作成中の文書の入力値と本文が送信されます。文書に氏名、住所、給与などの個人情報を記載した場合は、あわせて送信されます。
            </li>
            <li>会員のログイン名とメールアドレス、決済情報、社印の画像は、AIへの依頼に添付しません。</li>
            <li>
              Googleは、不正利用を防止するため、依頼と回答を55日間保管します。その他の利用範囲は
              <A href="https://ai.google.dev/gemini-api/terms">Gemini APIの利用規約</A>に従います。
            </li>
            <li>
              マイナンバー、口座番号、健康情報などの機微な内容はAIに送信しないでください。AIを使わずに入力欄に直接入力した場合、Geminiに送信される内容はありません。
            </li>
          </Ul>
        </Sec>
        <Sec h="6. 個人情報の国外移転">
          <p>
            当社は、利用者との契約を履行するため、次のとおり個人情報を大韓民国の国外で処理または保管します。いずれも本サービスの利用時に、暗号化された通信(HTTPS)で送信されます。
          </p>
          {transfers('ja')}
          <P>
            国外移転を希望しない場合は、該当する機能を使用しないか、第10項の連絡先に拒否の意思をお知らせください。AIに関する移転を拒否した場合はAI機能のみ、Paddleへの移転を拒否した場合は決済のみ利用できなくなります。Railwayは本サービスの運営と文書の保管に不可欠なため、拒否した場合は本サービスを利用できません。
          </P>
        </Sec>
        <Sec h="7. Cookieとアクセス統計" id="cookies">
          <p>
            <strong>必須のCookie</strong>は同意なしに使用します。ブロックすると、ログインや設定の保存ができないことがあります。
          </p>
          <Ul>
            <li>ログイン状態の維持</li>
            <li>選択した言語と文書の基準国(sw_lang、sw_region): 1年</li>
            <li>Cookieの選択の記録(sw_consent): 180日</li>
            <li>決済画面を開くと、Paddleが決済に必要なCookieを使用することがあります。</li>
          </Ul>
          {GA_ID ? (
            <>
              <P>
                <strong>アクセス統計のCookie(Google Analytics)</strong>
                は、許可した場合にのみ使用します。どの画面を閲覧し、どの段階まで利用したかを集計し、文書に記載した内容、検索語、氏名、メールアドレスは送信しません。
              </P>
              <P>拒否してもすべての機能を利用でき、画面下部の「Cookie設定」からいつでも選択を変更できます。</P>
            </>
          ) : (
            <P>アクセス統計や広告のためのCookieは使用しません。</P>
          )}
        </Sec>
        <Sec h="8. 利用者の権利と行使方法">
          <p>
            利用者は、いつでも自己の個人情報の開示、訂正、削除および処理の停止を求めることができ、退会により個人情報の収集および利用への同意を撤回できます。下記の連絡先にご請求いただければ、遅滞なく対応します。
          </p>
        </Sec>
        <Sec h="9. 個人情報の破棄">
          <p>
            個人情報は、保有期間が経過し、または利用目的を達成したときは、遅滞なく破棄します。電子ファイルは復元できない方法で完全に削除し、印刷物等は裁断または焼却します。
          </p>
        </Sec>
        <Sec h="10. 個人情報保護責任者">{officer('ja', ['氏名', '会社名', 'メール', '電話'])}</Sec>
        <Note>
          本ポリシーは、法令または本サービスの変更に伴い改定されることがあり、変更する場合は本ページで事前にお知らせします。翻訳版と韓国語版の内容が異なる場合は、韓国語版が優先します。
        </Note>
      </>
    ),
  },
};
