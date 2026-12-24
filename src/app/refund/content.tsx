import { MESSAGES, type Lang } from '@/i18n/messages';
import { A, Note, Ol, Sec, Ul, type PolicyDoc } from '@/components/layout/doc-parts';
import { COMPANY_INFO } from '@/lib/company-info';
import { PACKAGES, currencyOfLang, priceOf } from '@/lib/passes-config';

const mail = <strong>{COMPANY_INFO.email}</strong>;
const paddle = <A href="https://paddle.net">paddle.net</A>;

/** 5장을 사서 2장을 쓴 경우의 계산 예시. 화면 언어의 통화로 보여 준다 */
const TOTAL = PACKAGES.P5.credits;
const LEFT = TOTAL - 2;
function example(lang: Lang) {
  const paid = priceOf('P5', currencyOfLang(lang));
  // 달러는 센트, 나머지는 1원과 1엔 단위에서 버린다
  const unit = lang === 'en' ? 100 : 1;
  const back = Math.floor((Math.round(paid * unit) * LEFT) / TOTAL) / unit;
  const f = MESSAGES[lang].price;
  return { paid: f(paid), back: f(back) };
}
const EX = { ko: example('ko'), en: example('en'), ja: example('ja') };

/**
 * 한국어가 기준이다. 한 언어를 고치면 나머지 두 언어와 시행일도 함께 고친다.
 * 환불은 Paddle만 할 수 있고(회사가 직접 송금하면 안 됨), 나라별 법정 철회권은 이 정책으로 줄일 수 없다.
 */
export const REFUND: Record<Lang, PolicyDoc> = {
  ko: {
    title: '환불 정책',
    date: '시행일: 2026년 12월 24일',
    body: (
      <>
        <Sec h="1. 환불 대상">
          <Ul>
            <li>
              구매한 다운로드 이용권 중 <strong>사용하지 않은 이용권</strong>이 있는 경우.
            </li>
            <li>이미 사용한 이용권은 환불 대상에서 제외됩니다.</li>
          </Ul>
        </Sec>
        <Sec h="2. 환불 가능 기간">
          <p>
            이용권 발급일(결제 완료일)로부터 <strong>30일 이내</strong>에 한해 환불 신청이 가능합니다. 30일이 경과한 이용권 및
            유효기간(1년)이 경과해 자동 소멸된 이용권은 환불 대상에서 제외됩니다.
          </p>
        </Sec>
        <Sec h="3. 환불 금액 산정">
          <Ul>
            <li>환불 금액 = 결제 금액 × (미사용 장수 ÷ 전체 장수)</li>
            <li>
              예시) 이용권 {TOTAL}장({EX.ko.paid}) 중 {TOTAL - LEFT}장을 사용한 뒤 환불 신청 시,
              <br />
              {EX.ko.paid} × ({LEFT} ÷ {TOTAL}) = <strong>{EX.ko.back}</strong> 환불.
            </li>
          </Ul>
        </Sec>
        <Sec h="4. 환불 신청 방법">
          <Ol>
            <li>
              {mail}으로 다음 정보를 포함해 환불 신청 이메일을 보내주세요.
              <Ul>
                <li>가입 시 사용한 Google 계정 이메일</li>
                <li>환불을 원하는 이용권의 결제일</li>
                <li>환불 사유 (선택)</li>
              </Ul>
            </li>
            <li>판매 대행사인 Paddle에 직접 신청할 수도 있습니다. 결제 영수증 이메일의 링크나 {paddle}을 이용하세요.</li>
            <li>
              회사에 접수한 신청은 영업일 기준 3일 이내에 환불 가능 여부를 회신드리며, 처리 완료까지 최대 7영업일이 소요될 수 있습니다.
            </li>
            <li>
              환불은 Paddle을 통해 결제하신 수단으로 처리되며, Paddle과 카드사 등의 사정에 따라 환급까지 추가 일수가 소요될 수 있습니다.
            </li>
          </Ol>
        </Sec>
        <Sec h="5. 환불 제한 사항">
          <Ul>
            <li>모두 사용한 이용권</li>
            <li>발급일로부터 30일이 경과한 이용권</li>
            <li>유효기간 1년이 경과해 자동 소멸된 이용권</li>
            <li>부정한 방법으로 취득한 이용권</li>
          </Ul>
        </Sec>
        <Sec h="6. 법령에 따른 권리">
          <p>
            본 정책은 거주 국가의 법령이 소비자에게 보장하는 청약철회권과 환불받을 권리를 제한하지 않습니다. 법령이 본 정책보다 유리한
            경우 법령에 따릅니다. Paddle에 직접 신청한 환불에는 <A href="https://www.paddle.com/legal/refund-policy">Paddle 환불 정책</A>도
            적용됩니다.
          </p>
        </Sec>
        <Sec h="7. 문의">
          <p>
            환불 관련 문의는 {mail}으로 연락 주시기 바랍니다.
            <br />
            관련 약관은 <A href="/terms">이용약관</A>에서 확인하실 수 있습니다.
          </p>
        </Sec>
      </>
    ),
  },
  en: {
    title: 'Refund Policy',
    date: 'Effective December 24, 2026',
    body: (
      <>
        <Sec h="1. What Can Be Refunded">
          <Ul>
            <li>
              Download credits (“Credits”) that you purchased and <strong>have not used</strong>.
            </li>
            <li>Credits that have already been used are not refundable.</li>
          </Ul>
        </Sec>
        <Sec h="2. Refund Period">
          <p>
            You may request a refund <strong>within 30 days</strong> of the date the Credits were issued (the date payment was completed).
            Credits older than 30 days, and Credits that have expired after their 1-year validity period, are not refundable.
          </p>
        </Sec>
        <Sec h="3. Refund Amount">
          <Ul>
            <li>Refund amount = amount paid × (unused Credits ÷ total Credits purchased)</li>
            <li>
              Example: if you buy {TOTAL} Credits for {EX.en.paid} and request a refund after using {TOTAL - LEFT},
              <br />
              {EX.en.paid} × ({LEFT} ÷ {TOTAL}) = <strong>{EX.en.back}</strong> is refunded.
            </li>
          </Ul>
        </Sec>
        <Sec h="4. How to Request a Refund">
          <Ol>
            <li>
              Email {mail} with the following information:
              <Ul>
                <li>the Google account email you signed up with;</li>
                <li>the payment date of the Credits you want refunded; and</li>
                <li>the reason for the refund (optional).</li>
              </Ul>
            </li>
            <li>
              You may also send your request directly to Paddle, our reseller and Merchant of Record, using the link in your receipt email or
              at {paddle}.
            </li>
            <li>
              For requests sent to us, we will reply within 3 business days on whether a refund is available. Processing can take up to 7
              business days.
            </li>
            <li>
              Refunds are made by Paddle to your original payment method. Depending on Paddle and your card issuer or payment provider, it may
              take additional days for the money to reach you.
            </li>
          </Ol>
        </Sec>
        <Sec h="5. Exclusions">
          <Ul>
            <li>Credits that have all been used</li>
            <li>Credits issued more than 30 days ago</li>
            <li>Credits that have expired after their 1-year validity period</li>
            <li>Credits obtained by fraudulent means</li>
          </Ul>
        </Sec>
        <Sec h="6. Your Legal Rights">
          <p>
            This policy does not limit any right of withdrawal or refund that the law of your country of residence gives you as a consumer. If
            the law is more favorable to you than this policy, the law applies. Requests sent directly to Paddle are also subject to the{' '}
            <A href="https://www.paddle.com/legal/refund-policy">Paddle Refund Policy</A>.
          </p>
        </Sec>
        <Sec h="7. Contact">
          <p>
            For questions about refunds, please contact {mail}.
            <br />
            See also our <A href="/terms">Terms of Service</A>.
          </p>
        </Sec>
        <Note>If this translation differs from the Korean version, the Korean version prevails.</Note>
      </>
    ),
  },
  ja: {
    title: '返金ポリシー',
    date: '施行日: 2026年12月24日',
    body: (
      <>
        <Sec h="1. 返金の対象">
          <Ul>
            <li>
              購入したダウンロード利用券のうち、<strong>未使用の利用券</strong>がある場合。
            </li>
            <li>使用済みの利用券は返金の対象外です。</li>
          </Ul>
        </Sec>
        <Sec h="2. 返金の申請期間">
          <p>
            利用券の発行日(決済完了日)から<strong>30日以内</strong>に限り、返金を申請できます。30日を過ぎた利用券、および有効期間(1年)を過ぎて自動的に失効した利用券は返金の対象外です。
          </p>
        </Sec>
        <Sec h="3. 返金額の計算">
          <Ul>
            <li>返金額 = 決済金額 × (未使用の枚数 ÷ 購入した枚数)</li>
            <li>
              例) 利用券{TOTAL}枚({EX.ja.paid})のうち{TOTAL - LEFT}枚を使用した後に返金を申請した場合、
              <br />
              {EX.ja.paid} × ({LEFT} ÷ {TOTAL}) = <strong>{EX.ja.back}</strong>を返金します。
            </li>
          </Ul>
        </Sec>
        <Sec h="4. 返金の申請方法">
          <Ol>
            <li>
              次の情報を記載し、{mail}まで返金申請のメールをお送りください。
              <Ul>
                <li>登録時に使用したGoogleアカウントのメールアドレス</li>
                <li>返金を希望する利用券の決済日</li>
                <li>返金の理由(任意)</li>
              </Ul>
            </li>
            <li>販売代行会社であるPaddleに直接申請することもできます。決済の領収書メールにあるリンク、または{paddle}をご利用ください。</li>
            <li>当社への申請については、3営業日以内に返金の可否をご連絡します。処理の完了までに最大7営業日かかることがあります。</li>
            <li>
              返金は、Paddleを通じてお支払いに使用した決済手段に対して行われます。Paddleやカード会社等の事情により、入金までにさらに日数がかかることがあります。
            </li>
          </Ol>
        </Sec>
        <Sec h="5. 返金できない場合">
          <Ul>
            <li>すべて使用済みの利用券</li>
            <li>発行日から30日を過ぎた利用券</li>
            <li>有効期間の1年を過ぎて自動的に失効した利用券</li>
            <li>不正な方法で取得した利用券</li>
          </Ul>
        </Sec>
        <Sec h="6. 法令上の権利">
          <p>
            本ポリシーは、お住まいの国の法令が消費者に認める申込みの撤回および返金に関する権利を制限するものではありません。法令の定めが本ポリシーより有利な場合は、法令に従います。Paddleに直接申請した返金には、
            <A href="https://www.paddle.com/legal/refund-policy">Paddleの返金ポリシー</A>も適用されます。
          </p>
        </Sec>
        <Sec h="7. お問い合わせ">
          <p>
            返金に関するお問い合わせは、{mail}までご連絡ください。
            <br />
            関連する規約は<A href="/terms">利用規約</A>でご確認いただけます。
          </p>
        </Sec>
        <Note>翻訳版と韓国語版の内容が異なる場合は、韓国語版が優先します。</Note>
      </>
    ),
  },
};
