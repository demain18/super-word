'use client';

import { useState, useRef, useEffect, type FormEvent } from 'react';
import styled from '@emotion/styled';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { brandLogo } from '@/lib/brand-logo';
import { theme } from '@/styles/theme';
import { COMPANY_INFO, companyFor, isFilled } from '@/lib/company-info';
import type { AppUser as User } from '@/lib/auth-types';
import Icon from '@/components/ui/Icon';
import GoogleIcon from '@/components/common/GoogleIcon';
import { CATEGORIES, categoryLabel, templatesOf } from '@/engine/templates';
import type { CategoryId } from '@/engine/types';
import { COUNTRIES, OTHER_STATE, US_STATES, countryName, jurisdictionLabel, stateName, type Jurisdiction } from '@/engine/regions';
import { useI18n } from '@/i18n/I18nProvider';
import { LANGS } from '@/i18n/messages';

interface NavbarProps {
  user: User | null;
  onSignOut: () => void;
  onSignIn?: () => void;
  /** 이용권 페이지로 넘어가기 직전. 작성 중인 내용을 남길 때 쓴다 */
  onPasses?: () => void;
  credits?: number | null;
  /** 검색과 분야 이동. 없으면 홈(/?q=&cat=)으로 이동한다 */
  onSearch?: (query: string, category: CategoryId | 'all') => void;
  /** 로고를 눌렀을 때. 홈 화면에서는 1단계(양식 선택)로 되돌린다 */
  onHome?: () => void;
  activeCategory?: CategoryId | 'all' | null;
  initialQuery?: string;
  /** 문서 기준 국가를 바꿨을 때 추가로 할 일(작성 중 문서 갱신 등) */
  onJurisdiction?: (j: Jurisdiction) => void;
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
  @media (max-width: ${theme.breakpoints.mobile}) {
    justify-content: space-between;
    gap: 0;
    padding: 0 6px;
  }
`;

// 상단 바 항목: 마우스를 올리면 바탕 상자 없이 흰 글자에 밑줄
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
  &:hover [data-u] {
    text-decoration: underline;
    text-underline-offset: 4px;
    text-decoration-thickness: 1px;
  }
  &:focus-visible {
    outline: 2px solid ${theme.colors.focusRing};
    outline-offset: -2px;
  }
  @media (max-width: ${theme.breakpoints.mobile}) {
    min-width: 0;
    max-width: 100%;
    padding: 0 6px;
  }
`;

const Line1 = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 3px;
  font-size: 12px;
  line-height: 14px;
  color: #CCCCCC;
  white-space: nowrap;
  max-width: 100%;
  svg {
    flex: none;
  }
  .cut {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
  }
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
  /* 긴 나라 이름(United States, ...)이 옆 글자를 덮지 않게 줄인다 */
  max-width: 100%;
  svg {
    flex: none;
  }
  .cut {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
  }
`;

const Logo = styled(NavItem)`
  flex-direction: row;
  align-items: center;
  gap: 8px;
  padding: 0 10px 0 8px;
  flex: none;
`;

const LogoImg = styled.img`
  display: block;
  width: auto;
  height: 30px;
  @media (max-width: ${theme.breakpoints.mobile}) {
    height: 22px;
  }
`;

/** 남은 이용권 수는 줄이지 않는다. 자리가 모자라면 나라 이름이 줄어든다 */
const PassItem = styled(NavItem)`
  flex: none;
`;

const Avatar = styled.img`
  flex: none;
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
  @media (max-width: ${theme.breakpoints.desktop}) {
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
  /* 좁은 화면에서는 G 로고만 남긴다. 이름은 aria-label로 읽힌다 */
  @media (max-width: ${theme.breakpoints.desktop}) {
    flex: none;
    width: 36px;
    padding: 0;
    margin-left: 4px;
    justify-content: center;
    > span {
      display: none;
    }
  }
`;

/* ── 약관과 정책 팝오버 ─────────────────────────── */

const PolicyWrap = styled.div`
  position: relative;
  min-width: 0;
`;

/** 좁은 화면에서는 자리가 없어 아래 줄의 링크(PolicyLink)로 대신한다 */
const WideOnly = styled.div`
  @media (max-width: ${theme.breakpoints.tablet}) {
    display: none;
  }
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

  /* 좁은 화면: 버튼 위치와 상관없이 화면 폭에 맞춰 띄운다 */
  @media (max-width: ${theme.breakpoints.mobile}) {
    position: fixed;
    top: 64px;
    left: 8px;
    right: 8px;
    width: auto !important;
    max-height: calc(100dvh - 80px);
    overflow-y: auto;
    &::before {
      display: none;
    }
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

const RegionList = styled.ul`
  list-style: none;
  margin: 0;
  padding: 0 12px;
`;

const RegionOption = styled.button<{ $on: boolean }>`
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 7px 8px;
  border: 0;
  border-radius: 6px;
  background: ${(p) => (p.$on ? '#EDF8FF' : 'transparent')};
  font: inherit;
  font-size: 14px;
  font-weight: ${(p) => (p.$on ? 700 : 400)};
  color: ${theme.colors.textPrimary};
  text-align: left;
  cursor: pointer;

  &:hover:not(:disabled) {
    background: ${(p) => (p.$on ? '#EDF8FF' : '#F3F5F5')};
  }
  &:disabled {
    color: ${theme.colors.textMuted};
    cursor: default;
  }
  small {
    font-size: 12px;
    font-weight: 400;
    color: ${theme.colors.textMuted};
  }
`;

const StateField = styled.label`
  display: block;
  padding: 4px 20px 0;
  font-size: 12px;
  color: ${theme.colors.textSecondary};

  select {
    display: block;
    width: 100%;
    margin-top: 4px;
    height: 32px;
    padding: 0 8px;
    border: 1px solid #888C8C;
    border-radius: 8px;
    background: #F0F2F2;
    font: inherit;
    font-size: 13px;
    color: ${theme.colors.textPrimary};
    cursor: pointer;
  }
`;

const PopoverNote = styled.p`
  margin: 0;
  padding: 0 20px 10px;
  font-size: 12px;
  line-height: 17px;
  color: ${theme.colors.textSecondary};
`;

function RegionMenu({ onChange }: { onChange?: (j: Jurisdiction) => void }) {
  const { t, lang, setLang, jurisdiction: value, setJurisdiction } = useI18n();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const pick = (j: Jurisdiction) => {
    setJurisdiction(j);
    onChange?.(j);
  };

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

  return (
    <PolicyWrap ref={ref}>
      <NavItem type="button" onClick={() => setOpen((v) => !v)} aria-haspopup="dialog" aria-expanded={open} title={t.nav.regionTitle}>
        <Line1>
          <Icon name="globe" size={12} />
          <span className="cut">{LANGS.find((l) => l.id === lang)?.label}</span>
        </Line1>
        <Line2 data-u>
          <span className="cut">{jurisdictionLabel(value, lang)}</span>
          <Icon name="chevronDown" size={14} />
        </Line2>
      </NavItem>
      {open && (
        <Popover role="dialog" aria-label={t.nav.regionTitle}>
          <PopoverTitle>{t.nav.country}</PopoverTitle>
          <PopoverNote>{t.nav.countryNote}</PopoverNote>
          <RegionList>
            {COUNTRIES.map((c) => (
              <li key={c.id}>
                <RegionOption
                  type="button"
                  $on={value.country === c.id}
                  disabled={!c.ready}
                  aria-pressed={value.country === c.id}
                  onClick={() => {
                    pick({ ...value, country: c.id });
                    if (c.id !== 'US') setOpen(false);
                  }}
                >
                  <span>{countryName(c.id, lang)}</span>
                  {!c.ready ? <small>{t.nav.soon}</small> : value.country === c.id ? <Icon name="check" size={16} /> : null}
                </RegionOption>
              </li>
            ))}
          </RegionList>
          {value.country === 'US' && (
            <>
              <StateField>
                {t.nav.state}
                <select value={value.state} onChange={(e) => pick({ ...value, state: e.target.value })}>
                  {US_STATES.map((st) => (
                    <option key={st.code} value={st.code}>
                      {lang === 'en' ? st.name : `${stateName(st.code, lang)} (${st.name})`}
                    </option>
                  ))}
                  <option value={OTHER_STATE}>{t.nav.otherState}</option>
                </select>
              </StateField>
              <PopoverNote style={{ paddingTop: 8, paddingBottom: 0 }}>{t.nav.stateNote}</PopoverNote>
            </>
          )}
          <PopoverDivider />
          <PopoverTitle>{t.nav.language}</PopoverTitle>
          <RegionList>
            {LANGS.map((l) => (
              <li key={l.id}>
                <RegionOption type="button" $on={lang === l.id} aria-pressed={lang === l.id} lang={l.id} onClick={() => setLang(l.id)}>
                  <span>{l.label}</span>
                  {lang === l.id ? <Icon name="check" size={16} /> : null}
                </RegionOption>
              </li>
            ))}
          </RegionList>
        </Popover>
      )}
    </PolicyWrap>
  );
}

const AccountHead = styled.div`
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 0 20px 4px;
  img {
    width: 36px;
    height: 36px;
    border-radius: 50%;
  }
  strong {
    display: block;
    font-size: 14px;
  }
  span {
    display: block;
    font-size: 12px;
    color: ${theme.colors.textSecondary};
    overflow: hidden;
    text-overflow: ellipsis;
  }
`;

const MenuButton = styled.button`
  display: block;
  width: 100%;
  padding: 4px 20px;
  border: 0;
  background: none;
  font: inherit;
  font-size: 13px;
  line-height: 20px;
  text-align: left;
  color: ${theme.colors.textPrimary};
  cursor: pointer;
  &:hover {
    color: ${theme.colors.textLinkHover};
    text-decoration: underline;
  }
`;

function AccountMenu({ user, credits, onSignOut }: { user: User; credits?: number | null; onSignOut: () => void }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const name = user.name || user.email || '';

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <PolicyWrap ref={ref}>
      <UserItem type="button" onClick={() => setOpen((v) => !v)} aria-haspopup="menu" aria-expanded={open}>
        {user.image && <Avatar src={user.image} alt="" referrerPolicy="no-referrer" />}
        <UserText>
          <Line1>{t.nav.hello(name)}</Line1>
          <Line2 data-u>
            {t.nav.myAccount}
            <Icon name="chevronDown" size={14} />
          </Line2>
        </UserText>
      </UserItem>
      {open && (
        <Popover role="menu" style={{ width: 260 }}>
          <AccountHead>
            {user.image && <Avatar src={user.image} alt="" referrerPolicy="no-referrer" style={{ width: 36, height: 36 }} />}
            <div style={{ minWidth: 0 }}>
              <strong>{user.name || name}</strong>
              {user.email && <span>{user.email}</span>}
            </div>
          </AccountHead>
          <PopoverDivider />
          <PopoverLink href="/point" role="menuitem" onClick={() => setOpen(false)}>
            {t.nav.menuCredits}
            {typeof credits === 'number' ? ` (${t.credits(credits)})` : ''}
          </PopoverLink>
          <PopoverLink href="/point#history" role="menuitem" onClick={() => setOpen(false)}>
            {t.nav.menuHistory}
          </PopoverLink>
          <PopoverDivider />
          <PopoverLink href="/terms" role="menuitem" onClick={() => setOpen(false)}>
            {t.nav.terms}
          </PopoverLink>
          <PopoverLink href="/legal-notice" role="menuitem" onClick={() => setOpen(false)}>
            {t.nav.legalNotice}
          </PopoverLink>
          <PopoverLink href="/privacy" role="menuitem" onClick={() => setOpen(false)}>
            {t.nav.privacy}
          </PopoverLink>
          <PopoverLink href="/refund" role="menuitem" onClick={() => setOpen(false)}>
            {t.nav.refund}
          </PopoverLink>
          <PopoverDivider />
          <MenuButton
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              onSignOut();
            }}
          >
            {t.nav.signOut}
          </MenuButton>
        </Popover>
      )}
    </PolicyWrap>
  );
}

function PolicyMenu() {
  const { t, lang } = useI18n();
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
        <Line1>{t.nav.guide}</Line1>
        <Line2 data-u>
          {t.nav.policies}
          <Icon name="chevronDown" size={14} />
        </Line2>
      </NavItem>
      {open && (
        <Popover role="menu">
          <PopoverTitle>{t.nav.policies}</PopoverTitle>
          <PopoverLink href="/terms" role="menuitem" onClick={close}>
            {t.nav.terms}
          </PopoverLink>
          <PopoverLink href="/legal-notice" role="menuitem" onClick={close}>
            {t.nav.legalNotice}
          </PopoverLink>
          <PopoverLink href="/privacy" role="menuitem" onClick={close}>
            {t.nav.privacy}
          </PopoverLink>
          <PopoverLink href="/refund" role="menuitem" onClick={close}>
            {t.nav.refund}
          </PopoverLink>
          <PopoverDivider />
          <BizBlock>
            <dt>{t.nav.biz.name}</dt>
            <dd>{companyFor(lang).name}</dd>
            <dt>{t.nav.biz.ceo}</dt>
            <dd>{companyFor(lang).ceo}</dd>
            <dt>{t.nav.biz.bizNo}</dt>
            <dd>{COMPANY_INFO.bizRegNo}</dd>
            <dt>{t.nav.biz.address}</dt>
            <dd>{companyFor(lang).address}</dd>
            {isFilled(COMPANY_INFO.phone) && (
              <>
                <dt>{t.nav.biz.phone}</dt>
                <dd>{COMPANY_INFO.phone}</dd>
              </>
            )}
            <dt>{t.nav.biz.email}</dt>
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
  /* 검색 줄 바로 아래에 같이 붙어 있는다 */
  position: sticky;
  top: 60px;
  z-index: 950;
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
  background: transparent;
  border: none;
  border-radius: 0;
  color: #FFFFFF;
  font-size: 14px;
  font-weight: ${({ $active }) => ($active ? 700 : 400)};
  white-space: nowrap;
  cursor: pointer;
  /* 고른 분야는 굵게만, 마우스를 올리면 밑줄 */
  &:hover {
    text-decoration: underline;
    text-underline-offset: 4px;
    text-decoration-thickness: 1px;
  }
  &:focus-visible {
    outline: 2px solid ${theme.colors.focusRing};
    outline-offset: -2px;
  }
`;

/** 약관과 정책: 좁은 화면에서만 메뉴 줄 끝에 보인다 */
const PolicyLink = styled(Link)`
  display: none;
  padding: 0 9px;
  font-size: 14px;
  color: #FFFFFF;
  white-space: nowrap;
  &:hover {
    color: #FFFFFF;
  }
  @media (max-width: ${theme.breakpoints.tablet}) {
    display: inline-block;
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
  onPasses,
  onHome,
  credits,
  onSearch,
  activeCategory = null,
  initialQuery = '',
  onJurisdiction,
}: NavbarProps) {
  const router = useRouter();
  const { t, lang, jurisdiction } = useI18n();
  const cats = CATEGORIES.filter((c) => templatesOf(jurisdiction.country).some((x) => x.category === c.id));
  const [query, setQuery] = useState(initialQuery);
  const [scope, setScope] = useState<CategoryId | 'all'>(
    activeCategory && activeCategory !== 'all' ? activeCategory : 'all'
  );
  // 밖에서 검색어나 분야가 바뀌면(검색 지우기, 분야 클릭) 입력칸도 따라간다
  const [seen, setSeen] = useState({ q: initialQuery, c: activeCategory });
  if (seen.q !== initialQuery || seen.c !== activeCategory) {
    setSeen({ q: initialQuery, c: activeCategory });
    if (seen.q !== initialQuery) setQuery(initialQuery);
    if (seen.c !== activeCategory) setScope(activeCategory && activeCategory !== 'all' ? activeCategory : 'all');
  }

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
      ? t.nav.checking
      : t.nav.creditsLeft(formatCount(typeof credits === 'number' ? credits : 0));

  const logo = brandLogo(lang);

  return (
    <>
      <Belt>
        <Logo type="button" onClick={() => (onHome ? onHome() : router.push('/'))} aria-label={t.nav.home}>
          <LogoImg src={logo.src} width={logo.width} height={logo.height} alt="" />
        </Logo>
        <SearchForm role="search" onSubmit={submit}>
          <ScopeSelect
            aria-label={t.nav.searchScope}
            value={scope}
            onChange={(e) => {
              const cat = e.target.value as CategoryId | 'all';
              setScope(cat);
              if (onSearch) onSearch(query, cat);
            }}
          >
            <option value="all">{t.nav.allTemplates}</option>
            {cats.map((c) => (
              <option key={c.id} value={c.id}>
                {categoryLabel(c.id, lang)}
              </option>
            ))}
          </ScopeSelect>
          <SearchInput
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              // 홈에서는 치는 대로 바로 찾는다. 다른 페이지는 엔터로 홈에 넘어간다
              if (onSearch) onSearch(e.target.value, scope);
            }}
            placeholder={t.nav.searchPlaceholder}
            aria-label={t.nav.searchLabel}
          />
          <SearchSubmit type="submit" aria-label={t.nav.search}>
            <Icon name="search" size={20} strokeWidth={2} />
          </SearchSubmit>
        </SearchForm>
        <RegionMenu onChange={onJurisdiction} />
        {/* 로그인하면 약관은 계정 메뉴 안으로 들어간다 */}
        {!user && (
          <WideOnly>
            <PolicyMenu />
          </WideOnly>
        )}
        <PassItem
          type="button"
          onClick={() => {
            onPasses?.();
            router.push('/point');
          }}
          title={user ? t.nav.passesUser : t.nav.passesGuest}
        >
          <Line1>{t.nav.passes}</Line1>
          <Line2 data-u>{creditsText}</Line2>
        </PassItem>
        {user ? (
          <AccountMenu user={user} credits={credits} onSignOut={onSignOut} />
        ) : (
          <GoogleButton type="button" onClick={onSignIn} aria-label={t.nav.signIn}>
            <GoogleIcon size={18} />
            <span>{t.nav.signIn}</span>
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
          {t.nav.allTemplates}
        </MainLink>
        {cats.map((c) => (
          <MainLink
            key={c.id}
            type="button"
            $active={activeCategory === c.id}
            onClick={() => {
              setScope(c.id);
              go('', c.id);
            }}
          >
            {categoryLabel(c.id, lang)}
          </MainLink>
        ))}
        <PolicyLink href="/terms">{t.nav.policies}</PolicyLink>
        <MainNote>{t.nav.note}</MainNote>
      </Main>
    </>
  );
}
