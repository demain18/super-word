import type { Lang } from '@/i18n/messages';
import { A, Note, Ol, Sec, Ul, type PolicyDoc } from '@/components/layout/doc-parts';
import { COMPANY_INFO } from '@/lib/company-info';
import { PACKAGE_LIST, PRICES, type PackageCode } from '@/lib/passes-config';

const mail = <strong>{COMPANY_INFO.email}</strong>;
const krw = (c: PackageCode) => PRICES.KRW[c].toLocaleString('en-US');
const usd = (c: PackageCode) => PRICES.USD[c].toFixed(2);
const jpy = (c: PackageCode) => PRICES.JPY[c].toLocaleString('en-US');

/** 한국어가 기준이다. 한 언어를 고치면 나머지 두 언어와 시행일도 함께 고친다 */
export const TERMS: Record<Lang, PolicyDoc> = {
  ko: {
    title: '이용약관',
    date: '시행일: 2026년 12월 24일',
    body: (
      <>
        <Sec h="제1조 (목적)">
          <p>
            본 약관은 {COMPANY_INFO.name}({COMPANY_INFO.nameEn}, 이하 “회사”)가 운영하는 Super Word(이하 “서비스”)의 이용과 관련하여
            회사와 회원 간의 권리, 의무 및 책임사항을 규정함을 목적으로 합니다.
          </p>
        </Sec>
        <Sec h="제2조 (서비스의 정의)">
          <p>
            서비스는 회원이 입력한 정보를 기반으로 Microsoft Word 형식의 업무용 문서 양식을 생성·다운로드할 수 있도록 지원하는 SaaS
            형태의 유료 서비스입니다.
          </p>
        </Sec>
        <Sec h="제3조 (이용권 및 결제)">
          <Ol>
            <li>
              다운로드 이용권의 종류와 가격은 다음과 같습니다. 표시 가격에는 부가가치세가 포함되어 있으며, 미국에서 결제하는 경우에는
              지역에 따라 판매세가 결제 화면에서 더해질 수 있습니다.
              <Ul>
                {PACKAGE_LIST.map((p) => (
                  <li key={p.code}>
                    {p.credits}장: {krw(p.code)}원(미국 달러 ${usd(p.code)}, 일본 엔 {jpy(p.code)}엔)
                  </li>
                ))}
              </Ul>
            </li>
            <li>
              이용권은 발급일로부터 <strong>1년</strong>간 유효하며, 유효기간 경과 시 잔여 이용권은 이월되지 않고 자동 소멸됩니다.
            </li>
            <li>문서 1건 다운로드 시 이용권 1장이 차감되며, 동일 문서의 재다운로드는 차감되지 않습니다. 이용권을 모두 사용한 뒤 새 문서를 다운로드하려면 이용권을 추가로 구매해야 합니다.</li>
            <li>
              이용권은 서비스에서 문서를 다운로드하는 횟수를 정한 것이며, 유효기간 동안 1장마다 AI 대화 30회가 추가로 제공됩니다. 금액을 충전하는 상품이 아니므로 다른 사람에게 양도하거나 현금으로 바꿀 수 없으며, 환불은
              제4조에 따릅니다.
            </li>
            <li>
              결제는 판매 대행사(Merchant of Record)인 Paddle이 처리하며, 이용할 수 있는 결제수단은 결제 화면에 표시됩니다. 정기결제는
              제공하지 않습니다.
            </li>
            <li>작성한 문서는 최근 99건까지 보관하며, 이를 초과하면 오래된 문서부터 목록에서 삭제됩니다.</li>
          </Ol>
        </Sec>
        <Sec h="제4조 (환불)">
          <p>
            환불은 별도의 <A href="/refund">환불 정책</A>에 따릅니다. 미사용 이용권에 한해 발급일로부터 30일 이내에 환불을 신청할 수
            있습니다.
          </p>
        </Sec>
        <Sec h="제5조 (회원의 의무)">
          <Ul>
            <li>회원은 본인의 계정 정보를 안전하게 관리할 책임이 있습니다.</li>
            <li>회원은 서비스를 통해 생성된 문서를 적법한 범위 내에서 사용하여야 합니다.</li>
            <li>회원은 타인의 권리를 침해하거나 법령을 위반하는 용도로 서비스를 이용할 수 없습니다.</li>
          </Ul>
        </Sec>
        <Sec h="제6조 (회사의 면책)">
          <Ol>
            <li>
              회사는 서비스의 일시적 중단 또는 데이터 손실 등으로 회원이 입은 손해에 대하여 회사의 고의 또는 중대한 과실에 기인하지 않는
              한 책임을 지지 않습니다.
            </li>
            <li>
              서비스에서 생성한 문서의 내용, 효력 및 사용 결과에 관한 책임은 <A href="/legal-notice">법적 고지</A>에 따릅니다. 회원이
              다운로드 화면의 동의란에 체크한 때에는 법적 고지에 동의한 것으로 하며, 회사는 동의 시각과 고지의 버전을 기록합니다.
            </li>
          </Ol>
        </Sec>
        <Sec h="제7조 (문의)">
          <p>서비스 이용과 관련한 문의는 {mail}으로 연락 주시기 바랍니다.</p>
        </Sec>
        <Note>본 약관은 서비스 운영상의 필요에 따라 변경될 수 있으며, 변경 시 본 페이지를 통해 사전 고지합니다.</Note>
      </>
    ),
  },
  en: {
    title: 'Terms of Service',
    date: 'Effective December 24, 2026',
    body: (
      <>
        <Sec h="1. Purpose">
          <p>
            These Terms set out the rights, obligations and responsibilities of {COMPANY_INFO.nameEn} (the “Company”) and its members in
            connection with the use of SuperWord (the “Service”), which the Company operates.
          </p>
        </Sec>
        <Sec h="2. The Service">
          <p>
            The Service is a paid software-as-a-service product that lets members generate and download business documents in Microsoft
            Word format based on the information they enter.
          </p>
        </Sec>
        <Sec h="3. Download Passes and Payment">
          <Ol>
            <li>
              Download passes (“Passes”) are sold at the prices below. Prices in Korean won and Japanese yen include tax. For purchases
              made in the United States, sales tax may be added at checkout depending on your location.
              <Ul>
                {PACKAGE_LIST.map((p) => (
                  <li key={p.code}>
                    {p.credits} {p.credits === 1 ? 'Pass' : 'Passes'}: US${usd(p.code)} (KRW {krw(p.code)}, JPY {jpy(p.code)})
                  </li>
                ))}
              </Ul>
            </li>
            <li>
              Passes are valid for <strong>1 year</strong> from the date of issue. Any Passes remaining after that period do not roll over and expire automatically.
            </li>
            <li>Downloading one document uses 1 Pass. Downloading the same document again does not use another Pass. Once all your Passes are used, you need to buy more to download a new document.</li>
            <li>
              Each Pass gives you one document download from the Service and, while it is valid, 30 additional AI chat messages. Passes are not a stored balance of money and cannot be transferred to another person or exchanged
              for cash. Refunds are governed by Section 4.
            </li>
            <li>
              Payments are processed by Paddle, our reseller and Merchant of Record. The available payment methods are shown at checkout.
              There are no subscriptions or recurring charges.
            </li>
            <li>We keep your 99 most recent documents. Beyond that number, the oldest documents are removed from your list first.</li>
          </Ol>
        </Sec>
        <Sec h="4. Refunds">
          <p>
            Refunds are governed by our <A href="/refund">Refund Policy</A>. You may request a refund of unused Passes within 30 days of
            the date of issue.
          </p>
        </Sec>
        <Sec h="5. Member Obligations">
          <Ul>
            <li>You are responsible for keeping your account information secure.</li>
            <li>You must use documents generated through the Service only for lawful purposes.</li>
            <li>You must not use the Service to infringe the rights of others or to violate any law.</li>
          </Ul>
        </Sec>
        <Sec h="6. Limitation of Liability">
          <Ol>
            <li>
              The Company is not liable for losses you suffer due to a temporary interruption of the Service, loss of data or similar
              events, unless they result from the Company’s intent or gross negligence.
            </li>
            <li>
              Responsibility for the content, validity and results of use of documents generated through the Service is governed by the{' '}
              <A href="/legal-notice">Legal Notice</A>. By checking the consent box on the download screen, you agree to the Legal Notice,
              and the Company records the time of consent and the version of the notice.
            </li>
          </Ol>
        </Sec>
        <Sec h="7. Contact">
          <p>For questions about the Service, please contact {mail}.</p>
        </Sec>
        <Note>
          These Terms may change as the Service requires. We will announce changes on this page in advance. If this translation differs from
          the Korean version, the Korean version prevails.
        </Note>
      </>
    ),
  },
  ja: {
    title: '利用規約',
    date: '施行日: 2026年12月24日',
    body: (
      <>
        <Sec h="第1条(目的)">
          <p>
            本規約は、{COMPANY_INFO.nameEn}(以下「当社」といいます。)が運営するSuperWord(以下「本サービス」といいます。)の利用に関し、当社と会員との間の権利、義務および責任に関する事項を定めることを目的とします。
          </p>
        </Sec>
        <Sec h="第2条(本サービスの定義)">
          <p>
            本サービスは、会員が入力した情報に基づき、Microsoft Word形式の業務用文書を生成し、ダウンロードできるようにするSaaS形式の有料サービスです。
          </p>
        </Sec>
        <Sec h="第3条(利用券および決済)">
          <Ol>
            <li>
              ダウンロード利用券の種類と価格は次のとおりです。ウォンおよび円の表示価格には税が含まれています。米国で決済する場合は、地域により売上税が決済画面で加算されることがあります。
              <Ul>
                {PACKAGE_LIST.map((p) => (
                  <li key={p.code}>
                    {p.credits}枚: {jpy(p.code)}円({krw(p.code)}ウォン、{usd(p.code)}米ドル)
                  </li>
                ))}
              </Ul>
            </li>
            <li>
              利用券の有効期間は発行日から<strong>1年間</strong>とし、有効期間を過ぎた未使用の利用券は繰り越されず、自動的に失効します。
            </li>
            <li>文書1件のダウンロードにつき利用券1枚を使用します。同じ文書の再ダウンロードには利用券を使用しません。利用券をすべて使用した後に新しい文書をダウンロードするには、利用券の追加購入が必要です。</li>
            <li>
              利用券は、本サービスで文書をダウンロードできる回数を定めたものであり、有効期間中は1枚につきAI対話30回が追加で提供されます。金額をチャージする商品ではないため、他人への譲渡および現金との交換はできません。返金は第4条に従います。
            </li>
            <li>
              決済は、販売代行会社(Merchant of Record)であるPaddleが処理し、利用できる決済手段は決済画面に表示されます。定期課金はありません。
            </li>
            <li>作成した文書は直近99件まで保管し、これを超えると古い文書から順に一覧から削除されます。</li>
          </Ol>
        </Sec>
        <Sec h="第4条(返金)">
          <p>
            返金は、別途定める<A href="/refund">返金ポリシー</A>に従います。未使用の利用券に限り、発行日から30日以内に返金を申請できます。
          </p>
        </Sec>
        <Sec h="第5条(会員の義務)">
          <Ul>
            <li>会員は、自己のアカウント情報を安全に管理する責任を負います。</li>
            <li>会員は、本サービスで生成した文書を適法な範囲内で使用しなければなりません。</li>
            <li>会員は、他人の権利を侵害し、または法令に違反する目的で本サービスを利用してはなりません。</li>
          </Ul>
        </Sec>
        <Sec h="第6条(当社の免責)">
          <Ol>
            <li>
              当社は、本サービスの一時的な中断、データの損失等により会員に生じた損害について、当社の故意または重大な過失による場合を除き、責任を負いません。
            </li>
            <li>
              本サービスで生成した文書の内容、効力および使用の結果に関する責任は、<A href="/legal-notice">法的告知</A>に従います。会員がダウンロード画面の同意欄にチェックした時点で法的告知に同意したものとし、当社は同意の日時と告知の版を記録します。
            </li>
          </Ol>
        </Sec>
        <Sec h="第7条(お問い合わせ)">
          <p>本サービスの利用に関するお問い合わせは、{mail}までご連絡ください。</p>
        </Sec>
        <Note>
          本規約は、本サービスの運営上の必要に応じて変更されることがあり、変更する場合は本ページで事前にお知らせします。翻訳版と韓国語版の内容が異なる場合は、韓国語版が優先します。
        </Note>
      </>
    ),
  },
};
