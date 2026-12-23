import Link from 'next/link';
import BackButton from '@/components/common/BackButton';
import { PACKAGES, PRICES } from '@/lib/passes-config';
import DocPage from '@/components/layout/DocPage';

const EX = PACKAGES.P5;
const price = PRICES.KRW.P5;

export const metadata = {
  title: '환불 정책 | Super Word',
};

export default function RefundPage() {
  return (
    <DocPage lang="ko" title="환불 정책" date="시행일: 2026년 12월 23일" top={<BackButton />}>
      <section style={{ marginBottom: 24 }}>
        <h2 style={{ fontSize: 18, fontWeight: 700, marginBottom: 8 }}>1. 환불 대상</h2>
        <ul style={{ paddingLeft: 18 }}>
          <li>구매한 다운로드 이용권 중 <strong>사용하지 않은 이용권</strong>이 있는 경우.</li>
          <li>이미 사용한 이용권은 환불 대상에서 제외됩니다.</li>
        </ul>
      </section>

      <section style={{ marginBottom: 24 }}>
        <h2 style={{ fontSize: 18, fontWeight: 700, marginBottom: 8 }}>2. 환불 가능 기간</h2>
        <p>
          이용권 발급일(결제 완료일)로부터 <strong>30일 이내</strong>에 한해 환불 신청이 가능합니다.
          30일이 경과한 이용권 및 유효기간(1년)이 경과해 자동 소멸된 이용권은 환불 대상에서 제외됩니다.
        </p>
      </section>

      <section style={{ marginBottom: 24 }}>
        <h2 style={{ fontSize: 18, fontWeight: 700, marginBottom: 8 }}>3. 환불 금액 산정</h2>
        <ul style={{ paddingLeft: 18 }}>
          <li>환불 금액 = 결제 금액 × (미사용 장수 ÷ 전체 장수)</li>
          <li>
            예시) 이용권 {EX.credits}장({price.toLocaleString('ko-KR')}원) 중 2장을 사용한 뒤 환불 신청 시,
            <br />
            {price.toLocaleString('ko-KR')}원 × ({EX.credits - 2} ÷ {EX.credits}) = <strong>{Math.floor((price * (EX.credits - 2)) / EX.credits).toLocaleString('ko-KR')}원</strong> 환불.
          </li>
        </ul>
      </section>

      <section style={{ marginBottom: 24 }}>
        <h2 style={{ fontSize: 18, fontWeight: 700, marginBottom: 8 }}>4. 환불 신청 방법</h2>
        <ol style={{ paddingLeft: 18 }}>
          <li>
            <strong>pummacreative@gmail.com</strong> 으로 다음 정보를 포함해 환불 신청 이메일을 보내주세요.
            <ul style={{ paddingLeft: 18, marginTop: 6 }}>
              <li>가입 시 사용한 Google 계정 이메일</li>
              <li>환불을 원하는 이용권의 결제일</li>
              <li>환불 사유 (선택)</li>
            </ul>
          </li>
          <li style={{ marginTop: 6 }}>
            접수 후 영업일 기준 3일 이내 환불 가능 여부를 회신드리며, 처리 완료까지 최대 7영업일이 소요될 수
            있습니다.
          </li>
          <li style={{ marginTop: 6 }}>
            환불은 판매 대행사인 Paddle을 통해 결제하신 수단으로 처리되며, 카드사 등의 사정에 따라 환급까지 추가 일수가 소요될 수 있습니다.
          </li>
        </ol>
      </section>

      <section style={{ marginBottom: 24 }}>
        <h2 style={{ fontSize: 18, fontWeight: 700, marginBottom: 8 }}>5. 환불 제한 사항</h2>
        <ul style={{ paddingLeft: 18 }}>
          <li>모두 사용한 이용권</li>
          <li>발급일로부터 30일이 경과한 이용권</li>
          <li>유효기간 1년이 경과해 자동 소멸된 이용권</li>
          <li>부정한 방법으로 취득한 이용권</li>
        </ul>
      </section>

      <section style={{ marginBottom: 24 }}>
        <h2 style={{ fontSize: 18, fontWeight: 700, marginBottom: 8 }}>6. 문의</h2>
        <p>
          환불 관련 문의는 <strong>pummacreative@gmail.com</strong>으로 연락 주시기 바랍니다.
          <br />
          관련 약관은 <Link href="/terms" style={{ color: 'inherit', textDecoration: 'underline' }}>이용약관</Link>
          에서 확인하실 수 있습니다.
        </p>
      </section>
    </DocPage>
  );
}
