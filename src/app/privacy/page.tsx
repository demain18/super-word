import BackButton from '@/components/common/BackButton';
import DocPage from '@/components/layout/DocPage';
import { COMPANY_INFO, isFilled } from '@/lib/company-info';
import { GA_ID } from '@/lib/analytics';

export const metadata = {
  title: '개인정보처리방침 | Super Word',
};

const h2: React.CSSProperties = { fontSize: 18, fontWeight: 700, marginBottom: 8 };
const section: React.CSSProperties = { marginBottom: 24 };

/** 국외 이전 고지 항목(개인정보 보호법 제28조의8). 위탁 업체나 서버 지역이 바뀌면 여기도 고친다 */
const TRANSFERS = [
  {
    to: 'Railway Corporation',
    contact: 'privacy@railway.com',
    country: '싱가포르(서버와 데이터 보관), 미국(운영사)',
    items: '회원 정보, 입력한 내용과 문서, 이용권과 다운로드 이력, 접속 기록',
    purpose: '서비스 운영과 데이터 보관',
    keep: '3항의 보유 기간까지',
  },
  {
    to: 'Google LLC',
    contact: 'https://support.google.com/policies/contact/general_privacy_form',
    country: '미국과 Google이 시설을 둔 국가',
    items: '소셜 로그인 정보, AI 기능에서 보낸 요청과 문서 내용, 글꼴을 내려받을 때의 IP 주소와 브라우저 정보',
    purpose: '로그인 인증, AI 답변 생성, 웹 글꼴 제공',
    keep: 'AI 요청과 답변은 55일, 그 밖의 정보는 Google 개인정보처리방침에 따름',
  },
  // 측정 ID를 넣어 방문 통계를 켰을 때만 고지한다
  ...(GA_ID
    ? [
        {
          to: 'Google LLC (Google Analytics)',
          contact: 'https://support.google.com/policies/contact/general_privacy_form',
          country: '미국과 Google이 시설을 둔 국가',
          items: '쿠키 식별자, 본 화면과 이용 단계, 고른 양식의 종류, 기기와 브라우저 정보, 대략적인 지역',
          purpose: '방문 통계와 서비스 개선(쿠키를 허용한 경우에만)',
          keep: '이용자 단위 기록은 2개월, 쿠키는 최대 2년',
        },
      ]
    : []),
  {
    to: 'Paddle.com Market Limited',
    contact: 'privacy@paddle.com',
    country: '영국과 Paddle 계열사가 있는 미국, 아일랜드, 캐나다',
    items: '이메일 주소, 결제와 환불 정보',
    purpose: '결제, 환불, 세금 처리(판매 대행)',
    keep: 'Paddle 개인정보처리방침에 따름',
  },
];

export default function PrivacyPage() {
  return (
    <DocPage lang="ko" title="개인정보처리방침" date="시행일: 2026년 12월 24일" top={<BackButton />}>
        <section style={section}>
          <p>
            {COMPANY_INFO.name}(이하 &ldquo;회사&rdquo;)는 {COMPANY_INFO.serviceName}(이하 &ldquo;서비스&rdquo;) 이용자의
            개인정보를 중요하게 생각하며, 「개인정보 보호법」 등 관련 법령을 준수합니다. 본 방침은 회사가 어떤
            개인정보를 어떤 목적으로 수집·이용하며, 어떻게 보관·파기하는지를 안내합니다.
          </p>
        </section>

        <section style={section}>
          <h2 style={h2}>1. 수집하는 개인정보 항목</h2>
          <ul style={{ paddingLeft: 18 }}>
            <li>
              <strong>회원 가입·로그인(Google 소셜 로그인):</strong> 이메일 주소, 이름, 프로필 사진, 소셜 계정
              고유 식별자
            </li>
            <li>
              <strong>결제 시:</strong> 결제 승인 정보(주문번호, 결제수단, 결제금액, 결제 결과). 카드번호 등
              민감한 결제 인증정보는 판매 대행사(Paddle)가 처리하며 회사는 보관하지 않습니다.
            </li>
            <li>
              <strong>서비스 이용 시:</strong> 이용자가 문서 생성을 위해 입력한 내용, 생성·다운로드한 문서 및
              이력, 이용권 보유 및 차감 내역, 법적 고지 동의 기록(동의 시각, 고지 버전)
            </li>
            <li>
              <strong>AI 기능 이용 시:</strong> 이용자가 AI에 보낸 요청 문장, 그때 작성하던 문서의 입력값과 본문,
              문서에서 선택한 부분. 이 내용은 답을 만들기 위해 Google에 전송됩니다(5항 참고). 회사는 AI 사용 기록으로
              기능 종류, 사용량, 이용 시각을 남기며 이 기록에 요청 문장은 넣지 않습니다.
            </li>
            <li>
              <strong>자동 수집:</strong> 접속 로그, 쿠키, 기기·브라우저 정보(서비스 제공 및 부정 이용 방지 목적)
            </li>
          </ul>
          <p style={{ marginTop: 8 }}>
            &lsquo;회사 정보&rsquo;에 저장한 상호, 주소, 직인 이미지는 이용자의 브라우저에만 보관됩니다. 문서에 넣은
            회사 정보는 그 문서의 일부로 저장됩니다.
          </p>
        </section>

        <section style={section}>
          <h2 style={h2}>2. 개인정보의 수집·이용 목적</h2>
          <ul style={{ paddingLeft: 18 }}>
            <li>회원 식별 및 로그인, 본인 확인</li>
            <li>문서 생성·다운로드 등 서비스 제공 및 이용권 관리</li>
            <li>AI를 이용한 입력값 정리, 문서 초안 작성과 수정</li>
            <li>결제 처리, 환불 및 청구 관련 업무</li>
            <li>고객 문의 응대 및 분쟁 처리</li>
            <li>부정 이용 방지 및 서비스 개선</li>
          </ul>
        </section>

        <section style={section}>
          <h2 style={h2}>3. 보유 및 이용 기간</h2>
          <ul style={{ paddingLeft: 18 }}>
            <li>회원 정보: 회원 탈퇴 시 지체 없이 파기. 단, 관계 법령에 따라 보존이 필요한 경우 해당 기간 동안 보관합니다.</li>
            <li>작업한 문서: 이용자(브라우저)마다 최근 작업 99건까지 보관하며, 넘으면 오래된 것부터 삭제합니다.</li>
            <li>전자상거래법에 따른 보존:
              <ul style={{ paddingLeft: 18, marginTop: 6 }}>
                <li>계약 또는 청약철회 등에 관한 기록: 5년</li>
                <li>대금결제 및 재화 등의 공급에 관한 기록: 5년</li>
                <li>소비자의 불만 또는 분쟁처리에 관한 기록: 3년</li>
              </ul>
            </li>
          </ul>
        </section>

        <section style={section}>
          <h2 style={h2}>4. 개인정보의 제3자 제공</h2>
          <p>
            회사는 이용자의 개인정보를 본 방침에서 고지한 범위를 넘어 제3자에게 제공하지 않습니다. 다만 결제
            처리를 위해 판매 대행사(Paddle)에 결제에 필요한 정보가 제공되며, 법령에 근거하거나 수사기관의 적법한 요청이
            있는 경우 예외로 합니다.
          </p>
        </section>

        <section style={section}>
          <h2 style={h2}>5. 개인정보 처리의 위탁</h2>
          <p>회사는 원활한 서비스 제공을 위해 아래와 같이 개인정보 처리 업무를 위탁하고 있습니다.</p>
          <ul style={{ paddingLeft: 18, marginTop: 6 }}>
            <li><strong>Paddle:</strong> 결제, 환불, 세금 처리 및 결제 도용 방지(판매 대행사)</li>
            <li><strong>Railway Corporation:</strong> 서비스 운영 및 데이터 보관(클라우드 인프라)</li>
            <li><strong>Google LLC:</strong> 소셜 로그인(인증) 처리, AI 기능(Gemini API) 처리</li>
          </ul>
          <p style={{ marginTop: 14 }}><strong>AI 기능에서 Google로 전송되는 정보</strong></p>
          <ul style={{ paddingLeft: 18, marginTop: 6 }}>
            <li>AI에 보낸 요청과 최근 대화, 작성 중인 문서의 입력값과 본문이 전송됩니다. 문서에 이름, 주소, 급여 같은 개인정보를 적었다면 함께 전송됩니다.</li>
            <li>회원의 로그인 이름과 이메일, 결제 정보, 직인 이미지는 AI 요청에 붙여 보내지 않습니다.</li>
            <li>Google은 부정 사용을 막기 위해 요청과 답변을 55일 동안 보관합니다. 그 밖의 이용 범위는 <a href="https://ai.google.dev/gemini-api/terms" target="_blank" rel="noopener noreferrer" style={{ textDecoration: 'underline' }}>Gemini API 이용약관</a>을 따릅니다.</li>
            <li>주민등록번호, 계좌번호, 건강 정보처럼 민감한 내용은 AI에 보내지 마세요. AI를 쓰지 않고 입력 칸을 직접 채우면 Gemini로 전송되는 내용이 없습니다.</li>
          </ul>
        </section>

        <section style={section}>
          <h2 style={h2}>6. 개인정보의 국외 이전</h2>
          <p>
            회사는 이용자와의 계약을 이행하기 위해 아래와 같이 개인정보를 국외에서 처리하거나 보관합니다. 모두 서비스를
            이용하는 시점에 암호화된 통신망(HTTPS)으로 전송됩니다.
          </p>
          {TRANSFERS.map((t) => (
            <div key={t.to} style={{ marginTop: 14 }}>
              <p><strong>{t.to}</strong> ({t.contact})</p>
              <ul style={{ paddingLeft: 18, marginTop: 6 }}>
                <li>이전 국가: {t.country}</li>
                <li>이전 항목: {t.items}</li>
                <li>이용 목적: {t.purpose}</li>
                <li>보유 기간: {t.keep}</li>
              </ul>
            </div>
          ))}
          <p style={{ marginTop: 14 }}>
            국외 이전을 원하지 않으면 해당 기능을 쓰지 않거나 10항의 문의처로 거부 의사를 알려 주시면 됩니다. AI 이전을
            거부하면 AI 기능만, Paddle 이전을 거부하면 결제만 이용할 수 없습니다. Railway는 서비스 운영과 문서 보관에
            꼭 필요해, 거부하면 서비스를 이용할 수 없습니다.
          </p>
        </section>

        <section style={section} id="cookies">
          <h2 style={h2}>7. 쿠키와 방문 통계</h2>
          <p><strong>꼭 필요한 쿠키</strong>는 동의 없이 사용합니다. 막으면 로그인이나 설정 저장이 되지 않을 수 있습니다.</p>
          <ul style={{ paddingLeft: 18, marginTop: 6 }}>
            <li>로그인 상태 유지</li>
            <li>고른 언어와 문서 기준 국가(sw_lang, sw_region): 1년</li>
            <li>쿠키 선택 기록(sw_consent): 180일</li>
            <li>결제 창을 열면 Paddle이 결제에 필요한 쿠키를 사용할 수 있습니다.</li>
          </ul>
          {GA_ID ? (
            <>
              <p style={{ marginTop: 14 }}>
                <strong>방문 통계 쿠키(Google Analytics)</strong>는 허용한 경우에만 사용합니다. 어떤 화면을 보고 어느
                단계까지 이용했는지를 집계하며, 문서에 적은 내용과 검색어, 이름, 이메일은 보내지 않습니다.
              </p>
              <p style={{ marginTop: 6 }}>
                거부해도 모든 기능을 쓸 수 있고, 화면 아래 &lsquo;쿠키 설정&rsquo;에서 언제든 선택을 바꿀 수 있습니다.
              </p>
            </>
          ) : (
            <p style={{ marginTop: 14 }}>방문 통계나 광고를 위한 쿠키는 사용하지 않습니다.</p>
          )}
        </section>

        <section style={section}>
          <h2 style={h2}>8. 정보주체의 권리와 행사 방법</h2>
          <p>
            이용자는 언제든지 본인의 개인정보에 대한 열람·정정·삭제·처리정지를 요청할 수 있으며, 회원 탈퇴를
            통해 개인정보 수집·이용 동의를 철회할 수 있습니다. 요청은 아래 문의처로 접수해 주시면 지체 없이
            조치합니다.
          </p>
        </section>

        <section style={section}>
          <h2 style={h2}>9. 개인정보의 파기</h2>
          <p>
            개인정보는 보유기간이 경과하거나 처리 목적이 달성되면 지체 없이 파기합니다. 전자적 파일은 복구가
            불가능한 방법으로 영구 삭제하며, 출력물 등은 분쇄 또는 소각합니다.
          </p>
        </section>

        <section style={section}>
          <h2 style={h2}>10. 개인정보 보호책임자</h2>
          <ul style={{ paddingLeft: 18 }}>
            <li>성명: {COMPANY_INFO.ceo}</li>
            <li>상호: {COMPANY_INFO.name}</li>
            <li>이메일: {COMPANY_INFO.email}</li>
            {isFilled(COMPANY_INFO.phone) && <li>전화: {COMPANY_INFO.phone}</li>}
          </ul>
        </section>

        <p style={{ marginTop: 36, fontSize: 12, color: '#999' }}>
          본 방침은 법령·서비스 변경에 따라 수정될 수 있으며, 변경 시 본 페이지를 통해 사전 고지합니다.
        </p>
    </DocPage>
  );
}
