import Link from 'next/link';
import BackButton from '@/components/common/BackButton';
import { PACKAGE_LIST, PRICES } from '@/lib/passes-config';
import DocPage from '@/components/layout/DocPage';

export const metadata = {
  title: '이용약관 | Super Word',
};

export default function TermsPage() {
  return (
    <DocPage lang="ko" title="이용약관" date="시행일: 2026년 12월 23일" top={<BackButton />}>
      <section style={{ marginBottom: 24 }}>
        <h2 style={{ fontSize: 18, fontWeight: 700, marginBottom: 8 }}>제1조 (목적)</h2>
        <p>
          본 약관은 품어크리에이티브(이하 &ldquo;회사&rdquo;)가 운영하는 Super Word(이하 &ldquo;서비스&rdquo;)의
          이용과 관련하여 회사와 회원 간의 권리, 의무 및 책임사항을 규정함을 목적으로 합니다.
        </p>
      </section>

      <section style={{ marginBottom: 24 }}>
        <h2 style={{ fontSize: 18, fontWeight: 700, marginBottom: 8 }}>제2조 (서비스의 정의)</h2>
        <p>
          서비스는 회원이 입력한 정보를 기반으로 Microsoft Word 형식의 업무용 문서 양식을 생성·다운로드할 수
          있도록 지원하는 SaaS 형태의 유료 서비스입니다.
        </p>
      </section>

      <section style={{ marginBottom: 24 }}>
        <h2 style={{ fontSize: 18, fontWeight: 700, marginBottom: 8 }}>제3조 (이용권 및 결제)</h2>
        <ol style={{ paddingLeft: 18 }}>
          <li>
            다운로드 이용권의 종류와 가격은 다음과 같으며, 표시 가격에는 부가가치세 등 세금이 포함되어 있습니다.
            <ul style={{ paddingLeft: 18, marginTop: 6 }}>
              {PACKAGE_LIST.map((p) => (
                <li key={p.code}>
                  {p.credits}장: {PRICES.KRW[p.code].toLocaleString('ko-KR')}원(미국 달러 ${PRICES.USD[p.code]}, 일본 엔 {PRICES.JPY[p.code].toLocaleString('ko-KR')}엔)
                </li>
              ))}
            </ul>
          </li>
          <li style={{ marginTop: 6 }}>
            이용권은 발급일로부터 <strong>1년</strong>간 유효하며, 유효기간 경과 시 잔여 이용권은 자동 소멸됩니다.
          </li>
          <li style={{ marginTop: 6 }}>
            문서 1건 다운로드 시 이용권 1장이 차감되며, 동일 문서의 재다운로드는 차감되지 않습니다.
          </li>
          <li style={{ marginTop: 6 }}>
            결제는 판매 대행사(Merchant of Record)인 Paddle이 처리하며, 이용할 수 있는 결제수단은 결제 화면에 표시됩니다. 정기결제는 제공하지 않습니다.
          </li>
          <li style={{ marginTop: 6 }}>
            작성한 문서는 최근 99건까지 보관하며, 이를 초과하면 오래된 문서부터 목록에서 삭제됩니다.
          </li>
        </ol>
      </section>

      <section style={{ marginBottom: 24 }}>
        <h2 style={{ fontSize: 18, fontWeight: 700, marginBottom: 8 }}>제4조 (환불)</h2>
        <p>
          환불은 별도의 <Link href="/refund" style={{ color: 'inherit', textDecoration: 'underline' }}>환불 정책</Link>
          에 따릅니다. 미사용 이용권에 한해 발급일로부터 30일 이내 이메일로 환불 신청이 가능합니다.
        </p>
      </section>

      <section style={{ marginBottom: 24 }}>
        <h2 style={{ fontSize: 18, fontWeight: 700, marginBottom: 8 }}>제5조 (회원의 의무)</h2>
        <ul style={{ paddingLeft: 18 }}>
          <li>회원은 본인의 계정 정보를 안전하게 관리할 책임이 있습니다.</li>
          <li>회원은 서비스를 통해 생성된 문서를 적법한 범위 내에서 사용하여야 합니다.</li>
          <li>회원은 타인의 권리를 침해하거나 법령을 위반하는 용도로 서비스를 이용할 수 없습니다.</li>
        </ul>
      </section>

      <section style={{ marginBottom: 24 }}>
        <h2 style={{ fontSize: 18, fontWeight: 700, marginBottom: 8 }}>제6조 (회사의 면책)</h2>
        <ol style={{ paddingLeft: 18 }}>
          <li>
            회사는 서비스의 일시적 중단 또는 데이터 손실 등으로 회원이 입은 손해에 대하여 회사의 고의 또는 중대한
            과실에 기인하지 않는 한 책임을 지지 않습니다.
          </li>
          <li style={{ marginTop: 6 }}>
            서비스에서 생성한 문서의 내용, 효력 및 사용 결과에 관한 책임은{' '}
            <Link href="/legal-notice" style={{ color: 'inherit', textDecoration: 'underline' }}>법적 고지</Link>에 따릅니다. 회원이 다운로드
            화면의 동의란에 체크한 때에는 법적 고지에 동의한 것으로 하며, 회사는 동의 시각과 고지의 버전을 기록합니다.
          </li>
        </ol>
      </section>

      <section style={{ marginBottom: 24 }}>
        <h2 style={{ fontSize: 18, fontWeight: 700, marginBottom: 8 }}>제7조 (문의)</h2>
        <p>
          서비스 이용과 관련한 문의는 <strong>pummacreative@gmail.com</strong>으로 연락 주시기 바랍니다.
        </p>
      </section>

      <p style={{ marginTop: 36, fontSize: 12, color: '#999' }}>
        본 약관은 서비스 운영상의 필요에 따라 변경될 수 있으며, 변경 시 본 페이지를 통해 사전 고지합니다.
      </p>
    </DocPage>
  );
}
