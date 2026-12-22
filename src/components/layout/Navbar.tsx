'use client';

import { useState, useRef, useEffect, type FormEvent } from 'react';
import styled from '@emotion/styled';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { theme } from '@/styles/theme';
import { COMPANY_INFO } from '@/lib/company-info';
import type { AppUser as User } from '@/lib/auth-types';
import Icon from '@/components/ui/Icon';
import GoogleIcon from '@/components/common/GoogleIcon';
import { CATEGORIES } from '@/engine/templates';
import type { CategoryId } from '@/engine/types';

interface NavbarProps {
  user: User | null;
  onSignOut: () => void;
  onSignIn?: () => void;
  credits?: number | null;
  /** 검색과 분야 이동. 없으면 홈(/?q=&cat=)으로 이동한다 */
  onSearch?: (query: string, category: CategoryId | 'all') => void;
  /** 로고를 눌렀을 때. 홈 화면에서는 1단계(양식 선택)로 되돌린다 */
  onHome?: () => void;
  activeCategory?: CategoryId | 'all' | null;
  initialQuery?: string;
}

/* ── nav-belt (위 줄) ───────────────────────────── */

const Belt = styled.nav`
  background: ${theme.colors.navBelt};
  height: 60px;
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 0 12px;
  position: sticky;
  top: 0;
  z-index: 1000;
  color: #FFFFFF;
`;

// nav-a: 투명 테두리, 호버 시 1px 흰 외곽선
const NavItem = styled.button`
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: flex-start;
  height: 50px;
  padding: 0 8px;
  background: transparent;
  border: none;
  border-radius: 6px;
  color: #FFFFFF;
  text-align: left;
  cursor: pointer;
  transition: background-color ${theme.transitions.fast};
  &:hover {
    background: rgba(255, 255, 255, 0.1);
  }
  &:focus-visible {
    outline: 2px solid ${theme.colors.focusRing};
    outline-offset: -2px;
  }
`;

const Line1 = styled.span`
  font-size: 12px;
  line-height: 14px;
  color: #CCCCCC;
  white-space: nowrap;
`;

const Line2 = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 2px;
  font-size: 14px;
  line-height: 18px;
  font-weight: 700;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
`;

const Logo = styled(NavItem)`
  flex-direction: row;
  align-items: center;
  gap: 8px;
  padding: 0 10px 0 8px;
`;

const Wordmark = styled.span`
  font-size: 21px;
  line-height: 1;
  font-weight: 700;
  letter-spacing: -0.03em;
  color: #FFFFFF;
  span {
    color: #FF9900;
  }
`;

/** 로고 마크: 접힌 모서리가 있는 문서 한 장 (단색) */
function LogoMark() {
  return (
    <svg width="20" height="24" viewBox="0 0 20 24" aria-hidden="true">
      <path d="M2 0h11l7 7v15a2 2 0 0 1-2 2H2a2 2 0 0 1-2-2V2a2 2 0 0 1 2-2z" fill="#FF9900" />
      <path d="M13 0v5a2 2 0 0 0 2 2h5z" fill="#FFC266" />
      <rect x="4" y="11" width="10" height="2" rx="1" fill="#131921" />
      <rect x="4" y="15" width="12" height="2" rx="1" fill="#131921" />
      <rect x="4" y="19" width="7" height="2" rx="1" fill="#131921" />
    </svg>
  );
}

const Avatar = styled.img`
  width: 32px;
  height: 32px;
  border-radius: 50%;
  object-fit: cover;
  background: ${theme.colors.secondaryHover};
`;

const UserItem = styled(NavItem)`
  flex-direction: row;
  align-items: center;
  gap: 8px;
`;

const UserText = styled.span`
  display: flex;
  flex-direction: column;
  max-width: 180px;
  span {
    overflow: hidden;
    text-overflow: ellipsis;
  }
  @media (max-width: ${theme.breakpoints.tablet}) {
    display: none;
  }
`;

// Google 브랜드 가이드의 밝은 버튼: 흰 바탕, #747775 테두리, #1F1F1F 글자
const GoogleButton = styled.button`
  display: inline-flex;
  align-items: center;
  gap: 10px;
  height: 36px;
  padding: 0 12px;
  margin-left: 8px;
  background: #FFFFFF;
  border: 1px solid #747775;
  border-radius: 4px;
  color: #1F1F1F;
  font-size: 14px;
  font-weight: 500;
  white-space: nowrap;
  cursor: pointer;
  transition: background-color ${theme.transitions.fast};
  &:hover {
    background: #F2F2F2;
  }
  &:focus-visible {
    outline: none;
    box-shadow: 0 0 0 3px ${theme.colors.focusRing};
  }
`;

/* ── 약관과 정책 팝오버 ─────────────────────────── */

const PolicyWrap = styled.div`
  position: relative;
`;

const Popover = styled.div`
  position: absolute;
  top: calc(100% + 10px);
  right: 0;
  width: 300px;
  background: #FFFFFF;
  border: 1px solid #BBBFBF;
  border-radius: 8px;
  box-shadow: ${theme.shadows.popover};
  padding: 12px 0;
  z-index: 1100;
  color: ${theme.colors.textPrimary};

  &::before {
    content: '';
    position: absolute;
    top: -6px;
    right: 28px;
    width: 10px;
    height: 10px;
    background: #FFFFFF;
    border-left: 1px solid #BBBFBF;
    border-top: 1px solid #BBBFBF;
    transform: rotate(45deg);
  }
`;

const PopoverTitle = styled.div`
  padding: 0 20px 8px;
  font-size: 16px;
  font-weight: 700;
`;

const PopoverLink = styled(Link)`
  display: block;
  padding: 4px 20px;
  font-size: 13px;
  line-height: 20px;
  color: ${theme.colors.textPrimary};
  &:hover {
    color: ${theme.colors.textLinkHover};
    text-decoration: underline;
  }
`;

const PopoverDivider = styled.hr`
  border: none;
  border-top: 1px solid ${theme.colors.divider};
  margin: 12px 20px;
`;

const BizBlock = styled.dl`
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 2px 12px;
  padding: 0 20px;
  font-size: 12px;
  line-height: 18px;
  color: ${theme.colors.textSecondary};
  dt {
    color: ${theme.colors.textMuted};
  }
  dd {
    color: ${theme.colors.textPrimary};
  }
`;

function PolicyMenu() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const close = () => setOpen(false);

  return (
    <PolicyWrap ref={ref}>
      <NavItem
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
      >
        <Line1>안내</Line1>
        <Line2>
          약관과 정책
          <Icon name="chevronDown" size={14} />
        </Line2>
      </NavItem>
      {open && (
        <Popover role="menu">
          <PopoverTitle>약관과 정책</PopoverTitle>
          <PopoverLink href="/terms" role="menuitem" onClick={close}>
            이용약관
          </PopoverLink>
          <PopoverLink href="/privacy" role="menuitem" onClick={close}>
            개인정보처리방침
          </PopoverLink>
          <PopoverLink href="/refund" role="menuitem" onClick={close}>
            환불 정책
          </PopoverLink>
          <PopoverDivider />
          <BizBlock>
            <dt>상호</dt>
            <dd>{COMPANY_INFO.name}</dd>
            <dt>대표자</dt>
            <dd>{COMPANY_INFO.ceo}</dd>
            <dt>사업자번호</dt>
            <dd>{COMPANY_INFO.bizRegNo}</dd>
            <dt>통신판매업</dt>
            <dd>{COMPANY_INFO.mailOrderNo}</dd>
            <dt>주소</dt>
            <dd>{COMPANY_INFO.address}</dd>
            <dt>전화</dt>
            <dd>{COMPANY_INFO.phone}</dd>
            <dt>이메일</dt>
            <dd>{COMPANY_INFO.email}</dd>
          </BizBlock>
        </Popover>
      )}
    </PolicyWrap>
  );
}

/* ── 검색창 (nav-search) ────────────────────────── */

const SearchForm = styled.form`
  flex: 1;
  display: flex;
  height: 40px;
  margin: 0 12px;
  min-width: 240px;
  border-radius: 4px;
  overflow: hidden;
  &:focus-within {
    box-shadow: 0 0 0 3px ${theme.colors.searchButton};
  }
  @media (max-width: ${theme.breakpoints.tablet}) {
    display: none;
  }
`;

const ScopeSelect = styled.select`
  flex: none;
  max-width: 132px;
  padding: 0 8px;
  background: #E6E6E6;
  border: none;
  border-right: 1px solid #CDCDCD;
  color: #555555;
  font-size: 12px;
  cursor: pointer;
  &:hover {
    background: #D4D4D4;
    color: ${theme.colors.textPrimary};
  }
  &:focus {
    outline: none;
  }
`;

const SearchInput = styled.input`
  flex: 1;
  min-width: 0;
  padding: 0 12px;
  border: none;
  font-size: 15px;
  color: ${theme.colors.textPrimary};
  background: #FFFFFF;
  &:focus {
    outline: none;
  }
  &::placeholder {
    color: #767676;
  }
`;

const SearchSubmit = styled.button`
  flex: none;
  width: 48px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: ${theme.colors.searchButton};
  border: none;
  color: #333333;
  cursor: pointer;
  &:hover {
    background: ${theme.colors.searchButtonHover};
  }
`;

/* ── nav-main (아래 줄, 분야 링크) ───────────────── */

const Main = styled.div`
  background: ${theme.colors.navMain};
  height: 39px;
  display: flex;
  align-items: center;
  gap: 2px;
  padding: 0 12px;
  color: #FFFFFF;
  overflow-x: auto;
  scrollbar-width: none;
`;

const MainLink = styled.button<{ $active?: boolean }>`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 31px;
  padding: 0 9px;
  background: ${({ $active }) => ($active ? 'rgba(255, 255, 255, 0.12)' : 'transparent')};
  border: none;
  border-radius: 6px;
  color: #FFFFFF;
  font-size: 14px;
  font-weight: ${({ $active }) => ($active ? 700 : 400)};
  white-space: nowrap;
  cursor: pointer;
  transition: background-color ${theme.transitions.fast};
  &:hover {
    background: rgba(255, 255, 255, 0.1);
  }
  &:focus-visible {
    outline: 2px solid ${theme.colors.focusRing};
    outline-offset: -2px;
  }
`;

const MainNote = styled.span`
  margin-left: auto;
  padding-left: 16px;
  font-size: 13px;
  color: #FFFFFF;
  white-space: nowrap;
  @media (max-width: ${theme.breakpoints.tablet}) {
    display: none;
  }
`;

function formatCount(n: number): string {
  return n.toLocaleString('ko-KR');
}

export default function Navbar({
  user,
  onSignOut,
  onSignIn,
  onHome,
  credits,
  onSearch,
  activeCategory = null,
  initialQuery = '',
}: NavbarProps) {
  const router = useRouter();
  const displayName = user?.name || user?.email || '';
  const avatarUrl = user?.image || '';
  const [query, setQuery] = useState(initialQuery);
  const [scope, setScope] = useState<CategoryId | 'all'>(
    activeCategory && activeCategory !== 'all' ? activeCategory : 'all'
  );

  const go = (q: string, cat: CategoryId | 'all') => {
    if (onSearch) onSearch(q, cat);
    else {
      const params = new URLSearchParams();
      if (q) params.set('q', q);
      if (cat !== 'all') params.set('cat', cat);
      const qs = params.toString();
      router.push(qs ? `/?${qs}` : '/');
    }
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    go(query.trim(), scope);
  };
  const creditsText =
    user && typeof credits !== 'number'
      ? '확인 중'
      : `${formatCount(typeof credits === 'number' ? credits : 0)}장 남음`;

  return (
    <>
      <Belt>
        <Logo type="button" onClick={() => (onHome ? onHome() : router.push('/'))} aria-label="SuperWord 홈">
          <LogoMark />
          <Wordmark>
            <span>Super</span>Word
          </Wordmark>
        </Logo>
        <SearchForm role="search" onSubmit={submit}>
          <ScopeSelect
            aria-label="검색 분야"
            value={scope}
            onChange={(e) => setScope(e.target.value as CategoryId | 'all')}
          >
            <option value="all">전체 양식</option>
            {CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </ScopeSelect>
          <SearchInput
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="양식 검색 (예: 견적서, 근로계약서)"
            aria-label="양식 검색"
          />
          <SearchSubmit type="submit" aria-label="검색">
            <Icon name="search" size={20} strokeWidth={2} />
          </SearchSubmit>
        </SearchForm>
        <PolicyMenu />
        <NavItem
          type="button"
          onClick={user ? () => router.push('/point') : onSignIn}
          title={user ? '이용권 페이지로 이동' : '로그인하고 이용권 구매'}
        >
          <Line1>이용권</Line1>
          <Line2>{creditsText}</Line2>
        </NavItem>
        {user ? (
          <>
            <UserItem type="button" onClick={() => router.push('/point')}>
              {avatarUrl && <Avatar src={avatarUrl} alt="" referrerPolicy="no-referrer" />}
              <UserText>
                <Line1>{displayName}님</Line1>
                <Line2>내 계정</Line2>
              </UserText>
            </UserItem>
            <NavItem type="button" onClick={onSignOut}>
              <Line1>계정</Line1>
              <Line2>로그아웃</Line2>
            </NavItem>
          </>
        ) : (
          <GoogleButton type="button" onClick={onSignIn}>
            <GoogleIcon size={18} />
            Google 계정으로 로그인
          </GoogleButton>
        )}
      </Belt>
      <Main>
        <MainLink
          type="button"
          $active={activeCategory === 'all'}
          onClick={() => {
            setScope('all');
            go('', 'all');
          }}
        >
          <Icon name="menu" size={18} strokeWidth={2} />
          전체 양식
        </MainLink>
        {CATEGORIES.map((c) => (
          <MainLink
            key={c.id}
            type="button"
            $active={activeCategory === c.id}
            onClick={() => {
              setScope(c.id);
              go('', c.id);
            }}
          >
            {c.label}
          </MainLink>
        ))}
        <MainNote>미리보기와 편집은 무료, 워드 파일 받을 때만 이용권 1장</MainNote>
      </Main>
    </>
  );
}
