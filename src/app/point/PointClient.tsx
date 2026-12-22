'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import styled from '@emotion/styled';
import { theme } from '@/styles/theme';
import Icon from '@/components/ui/Icon';
import DoneModal, { type DoneState } from '@/components/DoneModal';
import Navbar from '@/components/layout/Navbar';
import Button from '@/components/common/Button';
import { COMPANY_INFO } from '@/lib/company-info';
import { authClient } from '@/lib/auth-client';
import { LEGACY_PACKAGE_LABELS, PACKAGE_LIST, PACKAGES, isPackageCode, type PackageCode } from '@/lib/passes-config';
import type { AppUser as User } from '@/lib/auth-types';
import { openPassCheckout, waitForCredits } from '@/lib/paddle-client';
import type { PassRow, DownloadHistoryRow } from '@/lib/passes';

interface Props {
  user: User;
  initialTotalCredits: number;
  initialPasses: PassRow[];
  initialHistory: DownloadHistoryRow[];
}

const c = theme.colors;

const Page = styled.main`
  max-width: 1200px;
  margin: 0 auto;
  padding: 28px 18px 56px;
`;

const Head = styled.div`
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
  margin-bottom: 20px;
`;

const PageTitle = styled.h1`
  margin: 0;
  font-size: 28px;
  line-height: 36px;
  font-weight: 700;
  color: ${c.textPrimary};
`;

const Lead = styled.p`
  margin: 4px 0 0;
  font-size: 14px;
  line-height: 20px;
  color: ${c.textSecondary};
`;

const BalanceBox = styled.div`
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 16px;
  border: 1px solid ${c.borderGray};
  border-radius: 8px;
  background: ${c.white};
  font-size: 14px;
  color: ${c.textSecondary};
  strong {
    font-size: 24px;
    line-height: 30px;
    color: ${c.textPrimary};
    font-variant-numeric: tabular-nums;
  }
`;

const Plans = styled.div`
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;
  @media (max-width: ${theme.breakpoints.tablet}) {
    grid-template-columns: 1fr;
  }
`;

const Plan = styled.div<{ $featured: boolean }>`
  position: relative;
  display: flex;
  flex-direction: column;
  padding: 24px 24px 20px;
  background: ${c.white};
  border: 1px solid ${({ $featured }) => ($featured ? c.accent : c.borderGray)};
  box-shadow: ${({ $featured }) => ($featured ? `inset 0 0 0 1px ${c.accent}` : 'none')};
  border-radius: 12px;
`;

const PlanTag = styled.span`
  position: absolute;
  top: -11px;
  left: 20px;
  height: 22px;
  padding: 0 10px;
  border-radius: 100px;
  background: ${c.accent};
  color: #fff;
  font-size: 12px;
  font-weight: 700;
  line-height: 22px;
`;

const PlanCount = styled.div`
  font-size: 16px;
  line-height: 24px;
  font-weight: 700;
  color: ${c.textPrimary};
`;

const PlanPrice = styled.div`
  margin-top: 8px;
  font-size: 32px;
  line-height: 40px;
  font-weight: 700;
  color: ${c.textPrimary};
  font-variant-numeric: tabular-nums;
  span {
    margin-left: 2px;
    font-size: 16px;
    font-weight: 400;
  }
`;

const PlanUnit = styled.div`
  margin-top: 2px;
  font-size: 14px;
  line-height: 20px;
  color: ${c.textSecondary};
  font-variant-numeric: tabular-nums;
  b {
    color: ${c.success};
    font-weight: 700;
  }
`;

const PlanList = styled.ul`
  margin: 16px 0 20px;
  padding: 0;
  list-style: none;
  font-size: 13px;
  line-height: 20px;
  color: ${c.textPrimary};
  li {
    display: flex;
    gap: 6px;
    align-items: center;
  }
  li + li {
    margin-top: 4px;
  }
  svg {
    color: ${c.success};
    flex: none;
  }
`;

const PlanAction = styled.div`
  margin-top: auto;
  > button {
    width: 100%;
    min-height: 44px;
    font-size: 15px;
  }
`;

const ErrorMsg = styled.div`
  margin-top: 16px;
  padding: 10px 14px;
  border: 1px solid ${c.error};
  border-radius: 8px;
  box-shadow: inset 4px 0 0 ${c.error};
  font-size: 14px;
  line-height: 20px;
`;

const Lower = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 2fr);
  gap: 32px;
  margin-top: 40px;
  @media (max-width: ${theme.breakpoints.tablet}) {
    grid-template-columns: 1fr;
  }
`;

const SectionTitle = styled.h2`
  margin: 0 0 12px;
  padding-bottom: 8px;
  border-bottom: 1px solid ${c.borderGray};
  font-size: 18px;
  line-height: 26px;
  font-weight: 700;
`;

const PassList = styled.ul`
  list-style: none;
  margin: 0;
  padding: 0;
`;

const PassItem = styled.li`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 0;
  border-bottom: 1px solid ${c.divider};
  font-size: 14px;
  &:last-of-type {
    border-bottom: none;
  }
`;

const PassName = styled.div`
  font-weight: 700;
`;

const PassMetaText = styled.div`
  font-size: 12px;
  color: ${c.textSecondary};
`;

const PassCount = styled.div`
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  b {
    font-size: 18px;
  }
`;

const Table = styled.table`
  width: 100%;
  border-collapse: collapse;
  font-size: 14px;
  font-variant-numeric: tabular-nums;
  th,
  td {
    padding: 10px 8px;
    border-bottom: 1px solid ${c.divider};
    text-align: left;
    vertical-align: middle;
  }
  th {
    font-weight: 400;
    color: ${c.textSecondary};
    font-size: 12px;
  }
  tr:last-of-type td {
    border-bottom: none;
  }
`;

const Empty = styled.div`
  padding: 20px 0;
  color: ${c.textSecondary};
  font-size: 14px;
`;

const Notice = styled.div`
  margin-top: 40px;
  padding-top: 16px;
  border-top: 1px solid ${c.borderGray};
  font-size: 12px;
  line-height: 20px;
  color: ${c.textSecondary};
  ul {
    margin: 0;
    padding-left: 16px;
  }
`;

const NoticeLinks = styled.div`
  margin-top: 8px;
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
`;

const KST_OFFSET_MS = 9 * 60 * 60 * 1000;

function formatDateTime(iso: string): string {
  const d = new Date(new Date(iso).getTime() + KST_OFFSET_MS);
  const yy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const mi = String(d.getUTCMinutes()).padStart(2, '0');
  return `${yy}-${mm}-${dd} ${hh}:${mi}`;
}

function formatDate(iso: string): string {
  const d = new Date(new Date(iso).getTime() + KST_OFFSET_MS);
  const yy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

function fmtNum(n: number): string {
  return n.toLocaleString('ko-KR');
}

function packageLabel(code: string): string {
  if (code === 'LEGACY') return '레거시 이용권';
  if (isPackageCode(code)) return PACKAGES[code].label;
  return LEGACY_PACKAGE_LABELS[code] ?? code;
}

function reportOf(row: DownloadHistoryRow) {
  const r = row.report;
  if (Array.isArray(r)) return r[0] ?? null;
  return r;
}

export default function PointClient({
  user,
  initialTotalCredits,
  initialPasses,
  initialHistory,
}: Props) {
  const router = useRouter();
  const [totalCredits, setTotalCredits] = useState(initialTotalCredits);
  const [passes, setPasses] = useState<PassRow[]>(initialPasses);
  const [history, setHistory] = useState<DownloadHistoryRow[]>(initialHistory);
  const [busy, setBusy] = useState<PackageCode | null>(null);
  const [done, setDone] = useState<DoneState | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSignOut = useCallback(async () => {
    await authClient.signOut();
    router.push('/');
  }, [router]);

  const refresh = useCallback(async () => {
    const res = await fetch('/api/passes');
    if (res.ok) {
      const data = await res.json();
      setTotalCredits(data.totalCredits);
      setPasses(data.passes);
      setHistory(data.history);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const handlePurchase = async (code: PackageCode) => {
    if (busy) return;
    setError(null);
    setBusy(code);
    const pkg = PACKAGES[code];
    try {
      const completed = await openPassCheckout(pkg.code, user);
      if (!completed) return;
      const total = await waitForCredits(totalCredits);
      if (total === null) {
        setError('결제는 완료됐어요. 이용권 반영이 지연되고 있으니 잠시 후 새로고침해 주세요.');
      } else {
        setDone({ charged: { added: pkg.credits, total } });
      }
      await refresh();
    } catch (e) {
      const msg = e instanceof Error ? e.message : '결제 요청에 실패했습니다.';
      setError(msg);
    } finally {
      setBusy(null);
    }
  };

  const handleRedownload = async (reportId: string) => {
    try {
      const res = await fetch(`/api/reports/${reportId}/download`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '재다운로드 실패');
      const a = document.createElement('a');
      a.href = data.signedUrl;
      a.download = data.filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } catch (e) {
      alert(e instanceof Error ? e.message : '재다운로드에 실패했습니다.');
    }
  };

  const activePasses = passes
    .filter((p) => p.status === 'active' && p.creditsRemaining > 0 && new Date(p.expiresAt).getTime() > Date.now())
    .sort((a, b) => new Date(a.expiresAt).getTime() - new Date(b.expiresAt).getTime());

  const baseUnit = PACKAGES.P1.amount;
  const PLAN_POINTS: Record<PackageCode, string[]> = {
    P1: ['워드 파일 1번 받기', '급할 때 한 장만'],
    P5: ['워드 파일 5번 받기', '자주 쓰는 양식 몇 개'],
    P20: ['워드 파일 20번 받기', '팀에서 함께 쓰기 좋음'],
  };

  return (
    <>
      <Navbar user={user} onSignOut={handleSignOut} credits={totalCredits} />
      <Page>
        <Head>
          <div>
            <PageTitle>이용권</PageTitle>
            <Lead>미리보기와 편집은 무료. 워드 파일로 받을 때 1장씩 씁니다. 같은 버전은 다시 받아도 무료예요.</Lead>
          </div>
          <BalanceBox>
            보유 이용권
            <strong>{fmtNum(totalCredits)}장</strong>
          </BalanceBox>
        </Head>

        <Plans role="list" aria-label="이용권 묶음">
          {PACKAGE_LIST.map((pkg) => {
            const unit = Math.round(pkg.amount / pkg.credits);
            const save = Math.round((1 - unit / baseUnit) * 100);
            const featured = pkg.code === 'P20';
            return (
              <Plan key={pkg.code} role="listitem" $featured={featured}>
                {featured && <PlanTag>장당 최저가</PlanTag>}
                <PlanCount>{pkg.credits}장</PlanCount>
                <PlanPrice>
                  {fmtNum(pkg.amount)}
                  <span>원</span>
                </PlanPrice>
                <PlanUnit>
                  장당 {fmtNum(unit)}원{save > 0 && <>, <b>{save}% 절약</b></>}
                </PlanUnit>
                <PlanList>
                  {PLAN_POINTS[pkg.code].map((t) => (
                    <li key={t}>
                      <Icon name="check" size={16} strokeWidth={2.25} />
                      {t}
                    </li>
                  ))}
                  <li>
                    <Icon name="check" size={16} strokeWidth={2.25} />
                    구매일부터 1년 사용
                  </li>
                </PlanList>
                <PlanAction>
                  <Button variant={featured ? 'buy' : 'primary'} size="lg" onClick={() => handlePurchase(pkg.code)} disabled={busy !== null}>
                    {busy === pkg.code ? '결제창 여는 중' : `${pkg.credits}장 구매`}
                  </Button>
                </PlanAction>
              </Plan>
            );
          })}
        </Plans>
        {error && <ErrorMsg role="alert">{error}</ErrorMsg>}

        <Lower>
          <section>
            <SectionTitle>보유 중인 이용권</SectionTitle>
            {activePasses.length === 0 ? (
              <Empty>아직 이용권이 없습니다</Empty>
            ) : (
              <PassList>
                {activePasses.map((p) => (
                  <PassItem key={p.id}>
                    <div>
                      <PassName>{packageLabel(p.packageCode)}</PassName>
                      <PassMetaText>{formatDate(p.expiresAt)}까지</PassMetaText>
                    </div>
                    <PassCount>
                      <b>{p.creditsRemaining}</b> / {p.creditsTotal}장
                    </PassCount>
                  </PassItem>
                ))}
              </PassList>
            )}
          </section>

          <section>
            <SectionTitle>다운로드 기록</SectionTitle>
            {history.length === 0 ? (
              <Empty>
                아직 받은 문서가 없습니다. <Link href="/">문서 만들러 가기</Link>
              </Empty>
            ) : (
              <Table>
                <thead>
                  <tr>
                    <th>일시</th>
                    <th>문서</th>
                    <th>버전</th>
                    <th>사용</th>
                    <th style={{ textAlign: 'right' }} aria-label="다시 받기" />
                  </tr>
                </thead>
                <tbody>
                  {history.map((row) => {
                    const r = reportOf(row);
                    return (
                      <tr key={row.id}>
                        <td>{formatDateTime(row.created_at)}</td>
                        <td>{r?.title || r?.label || r?.filename || '-'}</td>
                        <td>{r?.version ? `v${r.version}` : '-'}</td>
                        <td>{row.credits_used}장</td>
                        <td style={{ textAlign: 'right' }}>
                          <Button variant="link" size="sm" onClick={() => r?.id && handleRedownload(r.id)} disabled={!r?.id}>
                            다시 받기
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </Table>
            )}
          </section>
        </Lower>

        <Notice>
          <ul>
            <li>이용권은 구매일부터 1년 동안 쓸 수 있고, 기간이 지나면 사라집니다.</li>
            <li>쓰지 않은 이용권은 구매일부터 30일 안에 이메일({COMPANY_INFO.email})로 환불을 신청할 수 있어요.</li>
            <li>결제는 Paddle이 판매 대행사로 처리하며, 표시 가격에 부가세가 포함돼 있습니다.</li>
          </ul>
          <NoticeLinks>
            <Link href="/terms">이용약관</Link>
            <Link href="/privacy">개인정보처리방침</Link>
            <Link href="/refund">환불 정책</Link>
          </NoticeLinks>
        </Notice>
      </Page>
      <DoneModal state={done} onClose={() => setDone(null)} extraAction={{ label: '문서 만들러 가기', onClick: () => router.push('/') }} />
    </>
  );
}
