'use client';

import { useState, useCallback, useEffect, useMemo, useRef } from 'react';
import styled from '@emotion/styled';
import { theme } from '@/styles/theme';
import Navbar from '@/components/layout/Navbar';
import Catalog from '@/components/catalog/Catalog';
import Step2StyleSelect from '@/components/steps/Step2StyleSelect';
import Step3ContentFill from '@/components/steps/Step3ContentFill';
import PurchaseDialog from '@/components/PurchaseDialog';
import AuthModal from '@/components/AuthModal';
import { versionLabel } from '@/lib/ai-doc-lang';
import DoneModal, { type DoneState } from '@/components/DoneModal';
import Toast from '@/components/Toast';
import StylePicker from '@/components/StylePicker';
import RecentProjects, { projectLabel } from '@/components/RecentProjects';
import WorkBar from '@/components/layout/WorkBar';
import LoadingOverlay from '@/components/common/LoadingOverlay';
import DocSheet, { type DocPick } from '@/components/doc/DocSheet';
import LegacyFrame from '@/components/doc/LegacyFrame';
import FieldForm from '@/components/detail/FieldForm';
import AiChat, { type ChatMsg } from '@/components/detail/AiChat';
import { ActionBar, CenterCol, CreditNote, DetailGrid, PreviewColumn, SaveStatus, Section } from '@/components/detail/DetailParts';
import {
  Alert,
  Breadcrumb,
  BulletList,
  Divider,
  OptionLabel,
  ProductTitle,
  SectionTitle,
  StepTracker,
  TextLink,
} from '@/components/ui/amz';
import Icon from '@/components/ui/Icon';
import { AppState, ReportType, StyleType, Message, VersionEntry } from '@/types';
import type { ProjectSummary } from '@/lib/reports';
import { authClient } from '@/lib/auth-client';
import type { AppUser as User } from '@/lib/auth-types';
import { getTemplate, categoryLabel, tplText } from '@/engine/templates';
import { buildDoc } from '@/engine/build';
import { renderHtmlParts } from '@/engine/render-html';
import { validateDoc } from '@/engine/validate';
import { SAMPLE_VALUES } from '@/engine/samples';
import type { CategoryId, ItemRow, Values } from '@/engine/types';
import { REGION_KEY, type Jurisdiction } from '@/engine/regions';
import { EXTRA_KEY, OVERRIDE_KEY, extrasOf, overridesOf } from '@/engine/custom';
import { applyCompany, chooseSide, removeCompany, type CompanyProfile } from '@/engine/company';
import { SIDE_KEY, sideAt, sidesOf } from '@/engine/sides';
import SidePicker from '@/components/detail/SidePicker';
import CompanyDialog, { loadCompany } from '@/components/CompanyDialog';
import { useI18n } from '@/i18n/I18nProvider';
import { pageView, track } from '@/lib/analytics';
import type { Messages } from '@/i18n/messages';
import { countryOf } from '@/engine/templates';

const c = theme.colors;

/* 화면 하나에 다 들어가는 앱 틀: 페이지 자체는 스크롤하지 않고 목록과 입력 칸만 안에서 스크롤한다.
 * 아래 고정 줄(ActionBar)이 있으면 그 높이만큼 뺀다(--sw-actionbar). */
/* 양식 선택은 페이지 전체가 스크롤되고, 스타일과 내용 작성은 화면에 고정해 두 칸이 각자 스크롤한다 */
const Shell = styled.div<{ $fixed: boolean }>`
  min-height: 100dvh;
  padding-bottom: var(--sw-actionbar, 0px);
  display: flex;
  flex-direction: column;
  @media (min-width: 769px) {
    ${({ $fixed }) => $fixed && 'height: 100dvh; overflow: hidden;'}
  }
`;

const Page = styled.main`
  flex: 1;
  min-height: 0;
  width: 100%;
  max-width: 1500px;
  margin: 0 auto;
  padding: 12px 18px 0;
  display: flex;
  flex-direction: column;
`;

const AutoSaveNote = styled.span`
  display: inline-flex;
  margin-right: 12px;
  vertical-align: middle;
  /* 휴대폰에서는 미리보기 위에 이미 나온다 */
  @media (max-width: ${theme.breakpoints.tablet}) {
    display: none;
  }
`;

const SubHeader = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 16px;
  margin-bottom: 12px;
  flex: none;
`;

const Byline = styled.div`
  margin: 2px 0 8px;
  font-size: 14px;
  line-height: 20px;
`;

const Meta = styled.div`
  font-size: 12px;
  line-height: 16px;
  color: ${c.textSecondary};
  display: flex;
  align-items: center;
  gap: 4px;
`;

/** 예시를 넣거나 비워도 우리 회사가 어느 쪽인지는 남긴다 */
const keepSide = (v: Values): Values => (v[SIDE_KEY] ? { [SIDE_KEY]: v[SIDE_KEY] } : {});

const FormActions = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
  font-size: 14px;
  margin: -6px 0 22px;
`;

const ENGINE_STYLES: Array<{ id: StyleType | null; key: keyof Messages['styles']; head: string; line: string; serif?: boolean }> = [
  { id: null, key: 'base', head: '#BFBFBF', line: '#7F7F7F' },
  { id: 'corporate', key: 'corporate', head: '#1F3864', line: '#1F3864' },
  { id: 'global-startup', key: 'startup', head: '#0066FF', line: '#C8CDD6' },
  { id: 'government', key: 'government', head: '#000000', line: '#000000', serif: true },
];

const styleNameOf = (t: Messages, s: StyleType | null) => t.styles[ENGINE_STYLES.find((x) => x.id === s)?.key ?? 'base'][0];

const WATERMARK = 'SuperWord';

/* ── 엔진 문서 상태 ─────────────────────────────── */

interface EngineVersion {
  version: number;
  reportId: string;
  label: string;
  values: Values;
  style: StyleType | null;
  /** 받은 적 있는 버전. 내용을 고정하고, 고치면 다음 버전에 저장한다 */
  locked?: boolean;
}

interface EngineDoc {
  templateId: string;
  values: Values;
  style: StyleType | null;
  sessionId: string;
  versions: EngineVersion[];
}

const snapshot = (values: Values, style: StyleType | null) => JSON.stringify({ values, style });

/* ── 예전(AI 생성) 흐름 ──────────────────────────── */

type LoadingType = 'generate' | 'style' | 'custom-feedback' | 'content';
const loadingMsgs = (t: Messages, type: LoadingType): string[] => t.loading[type === 'custom-feedback' ? 'feedback' : type];

interface HomeClientProps {
  initialUser: User | null;
  initialCredits: number | null;
  /** 다른 페이지 검색창에서 넘어온 ?q=&cat= */
  initialQuery?: string;
  initialCategory?: string | null;
  /** 주소의 ?form=&project=&step= (새로고침, 뒤로 가기 복원용) */
  initialNav?: { form: string | null; project: string | null; step: string | null };
}

/* ── 주소 ↔ 화면 상태 ───────────────────────────────
 * 1단계: /?q=&cat=   2단계: /?form=id&step=style   3단계: /?form=id&step=write
 * 저장된 문서는 project=세션 id가 붙는다. 단계나 양식이 바뀌면 기록을 쌓고(뒤로 가기),
 * 같은 화면에서 세션 id만 생기면 기록을 바꿔 끼운다.
 */
const STEP_PARAM: Record<2 | 3, string> = { 2: 'style', 3: 'write' };
const stepFromParam = (p: string | null): 2 | 3 => (p === 'write' ? 3 : 2);
const navKey = (search: string) => {
  const sp = new URLSearchParams(search);
  return ['step', 'form', 'q', 'cat'].map((k) => sp.get(k) ?? '').join('|');
};

const DRAFT_KEY = 'sw_pending_draft';
const GUEST_KEY = 'sw_guest_id';

function getGuestId(): string {
  if (typeof window === 'undefined') return '';
  try {
    let id = window.localStorage.getItem(GUEST_KEY);
    if (!id) {
      id = crypto.randomUUID();
      window.localStorage.setItem(GUEST_KEY, id);
    }
    return id;
  } catch {
    return '';
  }
}

const initialAppState: AppState = {
  currentStep: 1,
  selectedReport: null,
  selectedStyle: null,
  styleHistory: [],
  isLoading: false,
  loadingMessage: '',
  messages: [],
  sessionId: '',
  versions: [],
  currentVersionIndex: 0,
  lockedVersionIndex: null,
  aiContent: null,
  styleSpec: null,
};

const isCategory = (v: string | null): v is CategoryId =>
  !!v && ['hr', 'org', 'ops', 'biz', 'trade', 'report', 'work'].includes(v);

export default function HomeClient({ initialUser, initialCredits, initialQuery = '', initialCategory = null, initialNav }: HomeClientProps) {
  // 주소에 양식이 있으면 첫 화면부터 그 양식으로 연다(새로고침해도 같은 단계)
  const initialForm = initialNav?.form && !initialNav.project && getTemplate(initialNav.form) ? initialNav.form : null;
  const [state, setState] = useState<AppState>(() =>
    initialForm ? { ...initialAppState, currentStep: stepFromParam(initialNav?.step ?? null) } : initialAppState
  );
  const [engine, setEngine] = useState<EngineDoc | null>(() =>
    initialForm ? { templateId: initialForm, values: {}, style: null, sessionId: '', versions: [] } : null
  );
  const [user, setUser] = useState<User | null>(initialUser);
  const [credits, setCredits] = useState<number | null>(initialCredits);
  const [purchaseDialog, setPurchaseDialog] = useState<{ open: boolean; reportId?: string }>({ open: false });
  const [authModal, setAuthModal] = useState<{ open: boolean; reportId?: string }>({ open: false });
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [projectsLoading, setProjectsLoading] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [query, setQuery] = useState(initialQuery);
  const [category, setCategory] = useState<CategoryId | 'all'>(isCategory(initialCategory) ? initialCategory : 'all');
  const [touched, setTouched] = useState<Set<string>>(() => new Set());
  const [showAllIssues, setShowAllIssues] = useState(false);
  const [focusField, setFocusField] = useState<string | null>(null);
  /** AI가 방금 바꾼 칸과 블록. 미리보기에서 노랗게 표시한다 */
  const [aiMarks, setAiMarks] = useState<{ fields: string[]; blocks: string[] } | null>(null);
  /** 미리보기에서 고른 부분. 고를 때의 값과 같을 때만 유효하다(문서가 바뀌면 저절로 풀린다) */
  const [pick, setPick] = useState<{ sel: DocPick; values: Values } | null>(null);
  const focusByUser = useCallback((id: string | null) => {
    setAiMarks(null);
    setFocusField(id);
  }, []);
  // 화면 언어와 문서 기준 국가(상단 바, 쿠키에 저장)
  const { t, lang, jurisdiction, setJurisdiction } = useI18n();
  const styleName = (s: StyleType | null) => styleNameOf(t, s);

  // 대화식 작성: 양식별 대화와 마지막 답 직전 값(되돌리기용)
  const [chat, setChat] = useState<{ tplId: string; msgs: ChatMsg[]; undo: Values | null }>({ tplId: '', msgs: [], undo: null });
  const [chatBusy, setChatBusy] = useState(false);
  /** AI 대화 남은 횟수(오늘 무료분 + 이용권 추가분) */
  const [chatQuota, setChatQuota] = useState<{ freePerDay: number; freeLeft: number; bonusTotal: number; bonusLeft: number } | null>(null);
  const loadChatQuota = useCallback(async () => {
    try {
      const res = await fetch('/api/engine/chat/quota', { headers: { 'x-guest-id': getGuestId() }, cache: 'no-store' });
      if (res.ok) setChatQuota(await res.json());
    } catch {
      /* 못 받으면 표시만 생략 */
    }
  }, []);

  // 결제, 다운로드 결과 모달(충전 → 자동 차감 → 다운로드를 한 창에서 보여 준다)
  const [done, setDone] = useState<DoneState | null>(null);
  const hideToast = useCallback(() => setToast(null), []);

  const userRef = useRef<User | null>(initialUser);
  useEffect(() => {
    userRef.current = user;
  }, [user]);

  const goCatalog = useCallback(
    (q: string, cat: CategoryId | 'all') => {
      setQuery(q);
      setCategory(cat);
      setState((prev) => (prev.currentStep === 1 ? prev : { ...prev, currentStep: 1, lockedVersionIndex: null, messages: [] }));
      window.scrollTo({ top: 0 });
    },
    []
  );


  const refreshCredits = useCallback(async () => {
    try {
      const res = await fetch('/api/passes');
      if (!res.ok) return;
      const data = await res.json();
      if (!userRef.current) return;
      setCredits(data.totalCredits);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (user) refreshCredits();
    else setCredits(null);
  }, [user, refreshCredits]);

  const fetchProjects = useCallback(async () => {
    const gid = getGuestId();
    if (!gid) return;
    setProjectsLoading(true);
    try {
      const res = await fetch('/api/projects', { headers: { 'x-guest-id': gid } });
      if (!res.ok) {
        setProjects([]);
        return;
      }
      const data = await res.json();
      setProjects(Array.isArray(data.projects) ? data.projects : []);
    } catch {
      // ignore
    } finally {
      setProjectsLoading(false);
    }
  }, []);

  const versionCount = state.versions.length + (engine?.versions.length ?? 0);
  useEffect(() => {
    fetchProjects();
  }, [fetchProjects, versionCount]);

  /* ── 엔진 문서 ─────────────────────────────────── */

  const tpl = getTemplate(engine?.templateId);

  /** 미국 양식이면 상단 바에서 고른 주를 값에 넣는다 */
  /** 회사 정보(이 브라우저에 저장). 새 문서의 우리 회사 칸과 로고, 직인에 들어간다 */
  const [company, setCompany] = useState<CompanyProfile | null>(null);
  const [companyOpen, setCompanyOpen] = useState(false);
  const companyRef = useRef<CompanyProfile | null>(null);
  useEffect(() => {
    const co = loadCompany();
    companyRef.current = co;
    // 브라우저 저장소에서 읽은 값을 화면 상태로 옮긴다
    setCompany(co);
    if (!co) return;
    // 주소로 바로 연 새 문서에도 회사 정보를 넣는다(이미 저장한 문서는 그대로)
    setEngine((prev) => {
      const t = prev && !prev.sessionId ? getTemplate(prev.templateId) : undefined;
      return prev && t ? { ...prev, values: applyCompany(t, prev.values, co) } : prev;
    });
  }, []);

  /** 미국 양식이면 상단 바에서 고른 주를 값에 넣고, 회사 정보를 채운다 */
  const withRegion = useCallback(
    (templateId: string, values: Values): Values => {
      const t = getTemplate(templateId);
      if (!t) return values;
      const v = countryOf(t) === 'US' ? { ...values, [REGION_KEY]: jurisdiction.state } : values;
      return applyCompany(t, v, companyRef.current);
    },
    [jurisdiction.state]
  );

  const handleCompanySave = useCallback((co: CompanyProfile | null) => {
    const before = companyRef.current;
    companyRef.current = co;
    setCompany(co);
    setEngine((prev) => {
      const t = prev ? getTemplate(prev.templateId) : undefined;
      if (!prev || !t) return prev;
      return { ...prev, values: co ? applyCompany(t, prev.values, co, true) : removeCompany(t, prev.values, before) };
    });
  }, []);

  const handleJurisdiction = useCallback((j: Jurisdiction) => {
    // 작성 중인 미국 문서는 주를 바로 바꿔 준거법 등에 반영한다
    setEngine((prev) => {
      if (!prev) return prev;
      const t = getTemplate(prev.templateId);
      if (!t || countryOf(t) !== 'US' || j.country !== 'US') return prev;
      return { ...prev, values: { ...prev.values, [REGION_KEY]: j.state } };
    });
  }, []);

  /** 내용 작성 자동 저장을 이미 시도한 양식 */
  const autoSaveRef = useRef<string | null>(null);

  /** 법적 조항 검토 동의. 문서를 새로 열 때마다 다시 받는다 */
  const [consent, setConsent] = useState({ checked: false, warn: false });
  const resetConsent = useCallback(() => setConsent({ checked: false, warn: false }), []);

  const openTemplate = useCallback((templateId: string) => {
    autoSaveRef.current = null;
    resetConsent();
    setEngine({ templateId, values: withRegion(templateId, {}), style: null, sessionId: '', versions: [] });
    setState({ ...initialAppState, currentStep: 2 });
    setTouched(new Set());
    setShowAllIssues(false);
    setChat({ tplId: templateId, msgs: [], undo: null });
    setAiMarks(null);
    window.scrollTo({ top: 0 });
    track('template_open', { template: templateId });
  }, [withRegion, resetConsent]);

  /** 다른 나라 양식을 고르면 그 나라로 바꾸고 바로 연다 */
  const openForeign = useCallback(
    (templateId: string) => {
      const t = getTemplate(templateId);
      if (!t) return;
      const j = { country: countryOf(t), state: jurisdiction.state };
      setJurisdiction(j);
      handleJurisdiction(j);
      setQuery('');
      openTemplate(templateId);
    },
    [jurisdiction.state, setJurisdiction, handleJurisdiction, openTemplate]
  );

  const issues = useMemo(() => (tpl && engine ? validateDoc(tpl, engine.values) : []), [tpl, engine]);
  const errorCount = issues.filter((i) => i.level === 'error').length;
  const warningCount = issues.filter((i) => i.level === 'warning').length;
  const visibleIssues = useMemo(
    () => (showAllIssues ? issues : issues.filter((i) => i.field && touched.has(i.field))),
    [issues, showAllIssues, touched]
  );

  // 스타일 카드용: 지금 문서 한 벌을 4가지 스타일로 그린다
  const styleDoc = useMemo(() => (tpl && engine ? buildDoc(tpl, engine.values) : null), [tpl, engine]);
  const sheet = useMemo(() => {
    if (!tpl || !engine) return null;
    const parts = renderHtmlParts(buildDoc(tpl, engine.values), { style: engine.style, watermark: WATERMARK });
    const q = (v: string) => v.replace(/["\\]/g, '');
    const fields = [...(focusField ? [focusField] : []), ...(aiMarks?.fields ?? [])].map((f) => `[data-field="${q(f)}"]`);
    const blocks = (aiMarks?.blocks ?? []).map((b) => `[data-block="${q(b)}"]`);
    let highlight = '';
    if (fields.length) highlight += `${fields.join(',')}{background:#FEF3C7;box-shadow:0 0 0 1px #F0B800;border-radius:2px}`;
    if (blocks.length) {
      // 블록은 바탕을 칠하고, 표 머리칸처럼 자기 바탕이 있는 칸도 같이 칠한다
      highlight += `${blocks.join(',')}{background:#FEF3C7!important;outline:1px solid #F0B800;outline-offset:1mm;border-radius:2px}`;
      highlight += `${blocks.map((b) => `${b} th,${b} td`).join(',')}{background:#FEF3C7!important}`;
    }
    return { css: parts.css + highlight, html: parts.html };
  }, [tpl, engine, focusField, aiMarks]);

  // 미리보기에서 sel에 맞는 첫 곳이 보이도록 미리보기 칸만 스크롤한다(페이지 전체는 움직이지 않음)
  const scrollPreviewTo = useCallback((sel: string) => {
    if (!sel) return () => {};
    const timer = window.setTimeout(() => {
      // 문서 미리보기는 그림자 DOM 안에 있다
      for (const host of document.querySelectorAll<HTMLElement>('div')) {
        if (!host.shadowRoot) continue;
        const el = host.shadowRoot.querySelector<HTMLElement>(sel);
        if (!el) continue;
        let sc: HTMLElement | null = host.parentElement;
        while (sc && !/(auto|scroll)/.test(getComputedStyle(sc).overflowY)) sc = sc.parentElement;
        if (!sc) return;
        const top = el.getBoundingClientRect().top - sc.getBoundingClientRect().top;
        if (top < 40 || top > sc.clientHeight - 60) sc.scrollTo({ top: sc.scrollTop + top - sc.clientHeight / 3, behavior: 'smooth' });
        return;
      }
    }, 80);
    return () => window.clearTimeout(timer);
  }, []);

  // AI가 바꾼 첫 곳으로
  useEffect(() => {
    if (!aiMarks) return;
    return scrollPreviewTo([...aiMarks.fields.map((f) => `[data-field="${f.replace(/["\\]/g, '')}"]`), ...aiMarks.blocks.map((b) => `[data-block="${b.replace(/["\\]/g, '')}"]`)].join(','));
  }, [aiMarks, scrollPreviewTo]);

  // 입력 칸을 고르면 그 칸이 문서에서 처음 나오는 곳으로
  useEffect(() => {
    if (!focusField) return;
    return scrollPreviewTo(`[data-field="${focusField.replace(/["\\]/g, '')}"]`);
  }, [focusField, scrollPreviewTo]);

  const setValue = useCallback((id: string, value: string | ItemRow[]) => {
    setEngine((prev) => (prev ? { ...prev, values: { ...prev.values, [id]: value } } : prev));
    setTouched((prev) => (prev.has(id) ? prev : new Set(prev).add(id)));
  }, []);

  const setEngineStyle = (style: StyleType | null) => setEngine((prev) => (prev ? { ...prev, style } : prev));

  const currentSnapshot = engine ? snapshot(engine.values, engine.style) : '';
  const activeVersion = engine?.versions.find((v) => snapshot(v.values, v.style) === currentSnapshot) ?? null;

  /*
   * 자동 저장. 입력이 잠시 멈추면 지금 버전의 입력값만 서버에 덮어쓴다(워드 파일은 받을 때 만든다).
   * 받은 버전은 고정이라, 그 뒤에 고치면 다음 버전을 하나 만들어 거기에 이어서 저장한다.
   */
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const engineRef = useRef(engine);
  useEffect(() => {
    engineRef.current = engine;
  }, [engine]);
  const saveChain = useRef<Promise<unknown>>(Promise.resolve());

  const saveOnce = useCallback(async (): Promise<string | null> => {
    const e = engineRef.current;
    const tp = getTemplate(e?.templateId);
    if (!e || !tp) return null;
    const last = e.versions[e.versions.length - 1];
    if (last && snapshot(last.values, last.style) === snapshot(e.values, e.style)) return last.reportId;
    const headers = { 'Content-Type': 'application/json', 'x-guest-id': getGuestId() };
    const body = { templateId: tp.id, values: e.values, style: e.style };
    const same = (prev: EngineDoc | null) => !!prev && prev.templateId === e.templateId && (!e.sessionId || prev.sessionId === e.sessionId);
    setSaveState('saving');
    try {
      let lockedLast = false;
      if (last && !last.locked && e.sessionId) {
        const res = await fetch('/api/engine', { method: 'PATCH', headers, body: JSON.stringify({ ...body, sessionId: e.sessionId, version: last.version }) });
        if (res.ok) {
          const data = await res.json();
          const versions = e.versions.map((v) => (v.version === last.version ? { ...v, values: e.values, style: e.style } : v));
          engineRef.current = { ...e, versions };
          setEngine((prev) => (same(prev) ? { ...prev!, versions: prev!.versions.map((v) => (v.version === last.version ? { ...v, values: e.values, style: e.style } : v)) } : prev));
          setSaveState('saved');
          return data.reportId as string;
        }
        if (res.status !== 409) throw new Error('SAVE_FAILED');
        lockedLast = true; // 그사이 받은 버전이 됐다
      }
      const res = await fetch('/api/engine', {
        method: 'POST',
        headers,
        body: JSON.stringify({ ...body, sessionId: e.sessionId || undefined, version: last?.version ?? 0, label: '내용 작성' }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'SAVE_FAILED');
      const entry: EngineVersion = { version: data.version, reportId: data.reportId, label: data.label, values: e.values, style: e.style };
      const lockOld = (vs: EngineVersion[]) => vs.map((v) => (lockedLast && v.version === last?.version ? { ...v, locked: true } : v));
      engineRef.current = { ...e, sessionId: data.sessionId, versions: [...lockOld(e.versions), entry] };
      setEngine((prev) => (same(prev) ? { ...prev!, sessionId: data.sessionId, versions: [...lockOld(prev!.versions), entry] } : prev));
      setSaveState('saved');
      return data.reportId as string;
    } catch {
      setSaveState('error');
      return null;
    }
  }, []);

  /** 저장을 한 번에 하나씩 차례로 돌린다 */
  const saveNow = useCallback((): Promise<string | null> => {
    const p = saveChain.current.then(saveOnce, saveOnce);
    saveChain.current = p.catch(() => null);
    return p;
  }, [saveOnce]);

  const dirty = !!engine && engine.versions.length > 0 && !activeVersion;
  const saveUi: 'saving' | 'saved' | 'error' | 'none' = !engine?.versions.length
    ? 'none'
    : saveState === 'error'
      ? 'error'
      : saveState === 'saving'
        ? 'saving'
        : 'saved';
  const autoSaveText = !engine?.versions.length
    ? t.detail.notSaved
    : saveState === 'error'
      ? t.detail.autoFailed
      : saveState === 'saving'
        ? t.detail.autoSaving
        : t.detail.autoSaved;
  useEffect(() => {
    if (!dirty) return;
    // 입력이 1초 멈추면 저장. 표시는 실제로 저장하는 동안만 돈다. 실패했으면 10초 뒤 다시
    const timer = setTimeout(() => void saveNow(), saveState === 'error' ? 10_000 : 1_000);
    return () => clearTimeout(timer);
  }, [dirty, currentSnapshot, saveState, saveNow]);

  // 창을 닫거나 다른 탭으로 갈 때 남은 변경을 보낸다(받지 않은 버전만, 크면 생략)
  useEffect(() => {
    const flush = () => {
      const e = engineRef.current;
      const last = e?.versions[e.versions.length - 1];
      if (!e || !last || last.locked || !e.sessionId || snapshot(last.values, last.style) === snapshot(e.values, e.style)) return;
      const payload = JSON.stringify({ templateId: e.templateId, values: e.values, style: e.style, sessionId: e.sessionId, version: last.version });
      if (payload.length > 60_000) return;
      void fetch('/api/engine', { method: 'PATCH', keepalive: true, headers: { 'Content-Type': 'application/json', 'x-guest-id': getGuestId() }, body: payload }).catch(() => {});
    };
    const onHide = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onHide);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onHide);
    };
  }, []);

  const chatMsgs = tpl && chat.tplId === tpl.id ? chat.msgs : [];
  const chatOpen = !!(tpl && engine);
  useEffect(() => {
    // 작성 화면이 열리거나 로그인 상태가 바뀌면 남은 횟수를 다시 받는다
    if (chatOpen) void loadChatQuota();
  }, [chatOpen, user?.id, credits, loadChatQuota]);

  const picked = pick && engine && pick.values === engine.values && state.currentStep === 3 ? pick.sel : null;
  const handlePick = (sel: DocPick | null) => {
    if (chatBusy) return;
    // 같은 곳을 다시 누르면 푼다
    const same = !!sel && !!picked && sel.text === picked.text && sel.units.join() === picked.units.join();
    setAiMarks(null);
    setFocusField(null);
    setPick(sel && engine && !same ? { sel, values: engine.values } : null);
  };

  const handleChat = async (text: string) => {
    if (!tpl || !engine || chatBusy) return;
    const tplId = tpl.id;
    const before = engine.values;
    const msgs: ChatMsg[] = [...chatMsgs, { role: 'user', text, quote: picked?.text }];
    setChat({ tplId, msgs, undo: chat.tplId === tplId ? chat.undo : null });
    setChatBusy(true);
    try {
      const res = await fetch('/api/engine/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-guest-id': getGuestId() },
        body: JSON.stringify({
          templateId: tplId,
          values: before,
          // 되돌린 답은 표시해서 보내, AI가 이미 바꿨다고 착각하지 않게 한다
          messages: msgs.filter((m) => !m.error).map((m) => ({ role: m.role, text: m.quote ? `(문서에서 고른 부분: "${m.quote.slice(0, 200)}") ${m.text}` : m.text, undone: m.undone || undefined })),
          lang,
          selection: picked ? { text: picked.text, blocks: picked.blocks, fields: picked.fields } : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || t.chat.error);
      const patch = (data.values ?? {}) as Values;
      const keys = Object.keys(patch);
      if (keys.length) {
        setEngine((prev) => (prev && prev.templateId === tplId ? { ...prev, values: { ...prev.values, ...patch } } : prev));
        setTouched((prev) => {
          const next = new Set(prev);
          keys.forEach((k) => next.add(k));
          return next;
        });
        const blocks: string[] = [];
        if (OVERRIDE_KEY in patch) {
          const was = overridesOf(before);
          const now = overridesOf(patch);
          for (const id of new Set([...was.keys(), ...now.keys()])) if (was.get(id) !== now.get(id)) blocks.push(id);
        }
        if (EXTRA_KEY in patch) {
          const was = extrasOf(before);
          extrasOf(patch).forEach((x, i) => {
            if (JSON.stringify(x) !== JSON.stringify(was[i])) blocks.push(`x-${i}-h`, `x-${i}-p`);
          });
        }
        setFocusField(null);
        setAiMarks({ fields: keys.filter((k) => !k.startsWith('__')), blocks });
      }
      setChat((prev) =>
        prev.tplId !== tplId
          ? prev
          : {
              tplId,
              undo: keys.length ? before : prev.undo,
              msgs: [...msgs, { role: 'assistant', text: String(data.reply ?? ''), changed: data.changed ?? [], canUndo: keys.length > 0 }],
            }
      );
    } catch (e) {
      setChat((prev) =>
        prev.tplId !== tplId ? prev : { ...prev, msgs: [...msgs, { role: 'assistant', text: e instanceof Error ? e.message : t.chat.error, error: true }] }
      );
    } finally {
      void loadChatQuota();
      setChatBusy(false);
    }
  };

  const handleChatUndo = () => {
    setAiMarks(null);
    if (!tpl || !chat.undo || chat.tplId !== tpl.id) return;
    const snapshot = chat.undo;
    setEngine((prev) => (prev ? { ...prev, values: snapshot } : prev));
    setChat((prev) => {
      const idx = prev.msgs.reduce((acc, m, i) => (m.canUndo && !m.undone ? i : acc), -1);
      return { ...prev, undo: null, msgs: prev.msgs.map((m, i) => (i === idx ? { ...m, undone: true } : m)) };
    });
  };

  const chatExamples = tpl
    ? [
        t.chat.examples.ask,
        tpl.risk === 'high' ? t.chat.examples.clause : t.chat.examples.notes,
        t.chat.examples.polish,
      ]
    : [];

  /* ── 프로젝트 열기 ─────────────────────────────── */

  const handleOpenProject = useCallback(async (sessionId: string) => {
    resetConsent();
    try {
      const res = await fetch(`/api/projects?sessionId=${encodeURIComponent(sessionId)}`, {
        headers: { 'x-guest-id': getGuestId() },
      });
      if (!res.ok) throw new Error(t.detail.loadFailed);
      const data = await res.json();
      const rows = (data.versions || []) as Array<{
        id: string;
        version: number;
        label: string | null;
        reportType: string | null;
        style: string | null;
        previewHtml: string | null;
        aiContent: unknown;
        downloaded?: boolean;
      }>;
      if (!rows.length) return;
      const last = rows[rows.length - 1];
      const lastAi = last.aiContent as { engine?: number; templateId?: string; values?: Values; style?: StyleType | null } | null;

      if (lastAi?.engine && getTemplate(lastAi.templateId)) {
        const versions: EngineVersion[] = rows
          .map((r) => ({ r, ai: r.aiContent as typeof lastAi }))
          .filter(({ ai }) => ai?.engine)
          .map(({ r, ai }) => ({
            version: r.version,
            reportId: r.id,
            label: r.label ?? `버전 ${r.version}`,
            values: ai?.values ?? {},
            style: (typeof ai?.style === 'string' ? ai.style : null) as StyleType | null,
            locked: !!r.downloaded,
          }));
        setEngine({
          templateId: lastAi.templateId!,
          values: lastAi.values ?? {},
          style: (typeof lastAi.style === 'string' ? lastAi.style : null) as StyleType | null,
          sessionId,
          versions,
        });
        setState({ ...initialAppState, currentStep: 3, sessionId });
        setTouched(new Set());
        setShowAllIssues(false);
        window.scrollTo({ top: 0 });
        return;
      }

      const versions: VersionEntry[] = rows.map((r) => ({
        version: r.version,
        reportId: r.id,
        previewHtml: r.previewHtml ?? '',
        label: r.label ?? `버전 ${r.version}`,
      }));
      const reportType = (rows.find((r) => r.reportType)?.reportType ?? null) as ReportType | null;
      const styles = rows.map((r) => r.style).filter(Boolean) as StyleType[];
      const latestStyle = styles.length ? styles[styles.length - 1] : null;
      const lastIdx = versions.length - 1;
      const reachedContent = rows.some((r) => (r.label ?? '').includes('내용'));
      const restoreStep: 1 | 2 | 3 = reachedContent ? 3 : 2;
      setEngine(null);
      setState({
        ...initialAppState,
        currentStep: restoreStep,
        selectedReport: reportType,
        selectedStyle: latestStyle,
        styleHistory: latestStyle ? [latestStyle] : [],
        sessionId,
        versions,
        currentVersionIndex: lastIdx,
        lockedVersionIndex: restoreStep === 3 ? lastIdx : null,
        aiContent: (last.aiContent ?? null) as AppState['aiContent'],
        styleSpec: null,
      });
      window.scrollTo({ top: 0 });
    } catch (e) {
      alert(e instanceof Error ? e.message : t.detail.loadFailed);
    }
  }, [t, resetConsent]);

  const handleNewProject = useCallback(() => {
    setState(initialAppState);
    setEngine(null);
    goCatalog('', 'all');
  }, [goCatalog]);

  /* ── 주소 동기화 (뒤로/앞으로 가기) ─────────────── */

  const projectSid = engine ? engine.sessionId : state.sessionId;
  const desiredSearch = useMemo(() => {
    const p = new URLSearchParams();
    const st = state.currentStep;
    if (st === 1 || (!engine && !state.sessionId)) {
      if (query) p.set('q', query);
      if (category !== 'all') p.set('cat', category);
    } else {
      if (engine) p.set('form', engine.templateId);
      if (projectSid) p.set('project', projectSid);
      p.set('step', STEP_PARAM[st as 2 | 3]);
    }
    const qs = p.toString();
    return qs ? `?${qs}` : '';
  }, [state.currentStep, state.sessionId, engine, projectSid, query, category]);

  // 주소에 저장된 문서(project)가 있으면 처음 한 번 불러오고, 그동안은 주소를 덮어쓰지 않는다
  const [navReady, setNavReady] = useState(() => !initialNav?.project);
  useEffect(() => {
    if (navReady || !initialNav?.project) return;
    const step = initialNav.step;
    void handleOpenProject(initialNav.project).then(() => {
      if (step) setState((prev) => ({ ...prev, currentStep: stepFromParam(step) }));
      setNavReady(true);
    });
  }, [navReady, initialNav, handleOpenProject]);

  // 내용 작성 단계에 들어오면 바로 최근 작업에 올린다(양식마다 한 번, 실패해도 다시 조르지 않는다)
  useEffect(() => {
    if (!navReady || state.currentStep !== 3 || !engine || engine.sessionId || engine.versions.length) return;
    if (autoSaveRef.current === engine.templateId) return;
    autoSaveRef.current = engine.templateId;
    void saveNow();
  }, [navReady, state.currentStep, engine, saveNow]);

  useEffect(() => {
    if (!navReady) return;
    const current = window.location.search;
    // 로그인 복귀 직후 자동 다운로드 표시는 그 처리 쪽이 지운다
    if (new URLSearchParams(current).has('autoDownload')) return;
    if (desiredSearch === current || (desiredSearch === '' && current === '')) return;
    const url = `${window.location.pathname}${desiredSearch}`;
    if (navKey(desiredSearch) === navKey(current)) window.history.replaceState(null, '', url);
    else window.history.pushState(null, '', url);
  }, [desiredSearch, navReady]);

  // 방문 통계에는 양식과 단계만 알린다(검색어, 문서 번호는 뺀다)
  const viewForm = engine?.templateId;
  useEffect(() => {
    const st = state.currentStep;
    pageView(st === 1 ? '/' : `/?${viewForm ? `form=${viewForm}&` : ''}step=${STEP_PARAM[st as 2 | 3]}`);
  }, [state.currentStep, viewForm]);

  // 뒤로/앞으로 가기: 주소를 읽어 화면을 맞춘다. 같은 문서면 입력값은 그대로 둔다
  const stateRef = useRef(state);
  useEffect(() => {
    engineRef.current = engine;
    stateRef.current = state;
  });
  useEffect(() => {
    const onPop = () => {
      const sp = new URLSearchParams(window.location.search);
      const form = sp.get('form');
      const project = sp.get('project');
      const stepParam = sp.get('step');
      const cur = engineRef.current;
      if (!form && !project) {
        setQuery(sp.get('q') ?? '');
        const cat = sp.get('cat');
        setCategory(isCategory(cat) ? cat : 'all');
        setState((prev) => ({ ...prev, currentStep: 1 }));
        return;
      }
      const step = stepFromParam(stepParam);
      const sameEngine = form && cur?.templateId === form && (!project || !cur.sessionId || cur.sessionId === project);
      const sameLegacy = !form && project && stateRef.current.sessionId === project;
      if (sameEngine || sameLegacy) {
        setState((prev) => ({ ...prev, currentStep: step }));
        return;
      }
      if (project) {
        void handleOpenProject(project).then(() => setState((prev) => ({ ...prev, currentStep: step })));
        return;
      }
      if (form && getTemplate(form)) {
        openTemplate(form);
        setState((prev) => ({ ...prev, currentStep: step }));
      }
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [handleOpenProject, openTemplate]);

  /* ── 로그인 ───────────────────────────────────── */

  /** 로그인하고 돌아왔을 때 이어서 쓰도록 작성 중인 내용을 남긴다 */
  const saveDraft = useCallback(
    (pendingReportId?: string) => {
      try {
        window.localStorage.setItem(DRAFT_KEY, JSON.stringify({ state, engine, pendingReportId: pendingReportId ?? null }));
      } catch {
        // 저장 실패는 무시
      }
    },
    [state, engine]
  );

  const handleLoginIntent = useCallback(
    async (pendingReportId?: string) => {
      saveDraft(pendingReportId);
      await authClient.signIn.social({ provider: 'google', callbackURL: '/' });
    },
    [saveDraft]
  );

  const handleSignOut = useCallback(async () => {
    userRef.current = null;
    setUser(null);
    setCredits(null);
    await authClient.signOut();
  }, []);

  /* ── 예전 AI 흐름 ─────────────────────────────── */

  const animateLoadingMessages = useCallback((type: LoadingType) => {
    const msgs = loadingMsgs(t, type);
    let i = 0;
    const interval = setInterval(() => {
      i = (i + 1) % msgs.length;
      setState((prev) => ({ ...prev, loadingMessage: msgs[i] }));
    }, 3000);
    return () => clearInterval(interval);
  }, [t]);

  const getVersionLabel = (type: LoadingType, body: Record<string, unknown>): string => {
    switch (type) {
      case 'generate':
        return '기본 양식';
      case 'style': {
        const styleLabels: Record<string, string> = { corporate: '대기업', 'global-startup': '스타트업', government: '정부' };
        return `${styleLabels[body.style as string] || ''} 스타일`;
      }
      case 'custom-feedback':
        return '피드백 반영';
      case 'content':
        return '내용 작성';
      default:
        return '수정';
    }
  };

  const callGenerateApi = useCallback(
    async (body: Record<string, unknown>, loadingType: LoadingType) => {
      setState((prev) => ({ ...prev, isLoading: true, loadingMessage: loadingMsgs(t, loadingType)[0] }));
      const cleanup = animateLoadingMessages(loadingType);
      try {
        const res = await fetch('/api/generate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-guest-id': getGuestId() },
          body: JSON.stringify({ ...body, lang, sessionId: state.sessionId || undefined, version: state.versions.length }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || t.detail.genericError);
        const newVersion: VersionEntry = {
          version: data.version,
          reportId: data.reportId,
          previewHtml: data.previewHtml,
          label: getVersionLabel(loadingType, body),
        };
        setState((prev) => {
          const newVersions = [...prev.versions, newVersion];
          return {
            ...prev,
            sessionId: data.sessionId,
            isLoading: false,
            loadingMessage: '',
            versions: newVersions,
            currentVersionIndex: newVersions.length - 1,
            aiContent: (data.aiContent ?? null) as AppState['aiContent'],
          };
        });
        return data;
      } catch (err) {
        console.error(err);
        setState((prev) => ({ ...prev, isLoading: false, loadingMessage: '' }));
        alert(err instanceof Error ? err.message : t.detail.genericError);
        return null;
      } finally {
        cleanup();
      }
    },
    [state.sessionId, state.versions.length, animateLoadingMessages, t, lang]
  );

  const handleCustomGenerate = async (prompt: string): Promise<boolean> => {
    if (!prompt.trim()) return false;
    resetConsent();
    setEngine(null);
    setState({ ...initialAppState, currentStep: 2, isLoading: true, loadingMessage: loadingMsgs(t, 'generate')[0] });
    window.scrollTo({ top: 0 });
    const result = await callGenerateApi({ action: 'custom-generate', prompt }, 'generate');
    if (result) {
      setState((prev) => ({ ...prev, selectedReport: null, currentStep: 2, selectedStyle: null, styleSpec: null }));
      return true;
    }
    setState((prev) => ({ ...prev, currentStep: 1 }));
    return false;
  };

  const handleStyleSelect = async (style: StyleType) => {
    const body = state.aiContent
      ? { action: 'custom-style', aiContent: state.aiContent, style }
      : { action: 'style', reportType: state.selectedReport, style, styleHistory: state.styleHistory };
    const result = await callGenerateApi(body, 'style');
    if (result) {
      setState((prev) => ({ ...prev, selectedStyle: style, styleHistory: [...prev.styleHistory, style], styleSpec: null }));
    }
  };

  const handleStylePrompt = async (prompt: string) => {
    if (!prompt.trim()) return;
    const body = state.aiContent
      ? { action: 'style-prompt', prompt, aiContent: state.aiContent }
      : { action: 'style-prompt', prompt, reportType: state.selectedReport };
    const result = await callGenerateApi(body, 'custom-feedback');
    if (result?.styleSpec) setState((prev) => ({ ...prev, styleSpec: result.styleSpec, selectedStyle: null }));
  };

  const handleSendMessage = async (message: string) => {
    const newMessages: Message[] = [...state.messages, { role: 'user', content: message }];
    setState((prev) => ({ ...prev, messages: newMessages }));
    const activeStyle = state.styleSpec ?? state.selectedStyle;
    const body = state.aiContent
      ? { action: 'custom-edit', aiContent: state.aiContent, instruction: message, currentStyle: activeStyle }
      : { action: 'content', reportType: state.selectedReport, userInput: message, currentStyle: activeStyle };
    const result = await callGenerateApi(body, 'content');
    if (result?.message) {
      setState((prev) => ({ ...prev, messages: [...prev.messages, { role: 'assistant', content: result.message }] }));
    }
  };

  /* ── 단계 이동 ───────────────────────────────── */

  const hasDoc = !!engine || state.versions.length > 0;

  const handleStepNavigate = (step: 1 | 2 | 3) => {
    if (step === state.currentStep) return;
    if (step === 1) {
      goCatalog(query, category);
      return;
    }
    if (!hasDoc) return;
    setState((prev) => ({
      ...prev,
      currentStep: step,
      lockedVersionIndex: step === 3 && !engine ? prev.currentVersionIndex : null,
      messages: step === 3 ? prev.messages : [],
    }));
    window.scrollTo({ top: 0 });
  };

  /* ── 다운로드 ─────────────────────────────────── */

  const triggerBlobDownload = useCallback((signedUrl: string, filename: string) => {
    const a = document.createElement('a');
    a.href = signedUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }, []);

  const requestDownload = useCallback(
    async (reportId: string): Promise<boolean> => {
      if (!userRef.current) {
        setAuthModal({ open: true, reportId });
        return false;
      }
      setDone((prev) => ({ ...(prev ?? {}), download: { status: 'busy' } }));
      try {
        const res = await fetch('/api/download', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          // 여기까지 오는 길은 모두 동의 체크를 거친다(로그인, 충전 뒤 이어 받기 포함)
          body: JSON.stringify({ reportId, guestId: getGuestId(), agreed: true }),
        });
        const data = await res.json();
        if (res.status === 409 && data.error === 'NO_CREDITS') {
          setDone(null);
          setCredits(typeof data.creditsRemaining === 'number' ? data.creditsRemaining : 0);
          setPurchaseDialog({ open: true, reportId });
          return false;
        }
        if (!res.ok) throw new Error(data.error || t.detail.downloadFailed);
        triggerBlobDownload(data.signedUrl, data.filename);
        track('document_download', { template: engineRef.current?.templateId ?? 'custom', consumed: !!data.consumed });
        // 받은 버전은 고정. 이후 고치면 다음 버전에 저장된다
        setEngine((prev) => (prev ? { ...prev, versions: prev.versions.map((v) => (v.reportId === reportId ? { ...v, locked: true } : v)) } : prev));
        const remaining = typeof data.creditsRemaining === 'number' ? data.creditsRemaining : null;
        if (remaining !== null) setCredits(remaining);
        setDone((prev) => ({
          ...(prev ?? {}),
          download: { status: 'done', consumed: !!data.consumed, remaining, filename: data.filename, url: data.signedUrl },
        }));
        return true;
      } catch (e) {
        setDone((prev) => ({
          ...(prev ?? {}),
          download: { status: 'error', message: e instanceof Error ? e.message : t.detail.downloadFailed },
        }));
        return false;
      }
    },
    [triggerBlobDownload, t]
  );

  const consentBar = { ...consent, onChange: (checked: boolean) => setConsent({ checked, warn: false }) };
  const needConsent = () => {
    if (consent.checked) return false;
    setConsent({ checked: false, warn: true });
    document.getElementById('download-consent')?.focus();
    return true;
  };

  const handleEngineDownload = async () => {
    if (errorCount > 0) {
      setShowAllIssues(true);
      if (state.currentStep !== 3) setState((prev) => ({ ...prev, currentStep: 3 }));
      // 알림 대신 첫 빈 필수 칸으로 바로 데려간다
      setTimeout(() => {
        const el = document.querySelector<HTMLElement>('[aria-invalid="true"]');
        el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        el?.focus({ preventScroll: true });
      }, 50);
      return;
    }
    if (needConsent()) return;
    // 받기 전에 남은 변경을 먼저 저장한다. 파일은 서버가 그 내용으로 만든다
    const id = await saveNow();
    if (!id) {
      alert(t.detail.saveFailed);
      return;
    }
    await requestDownload(id);
  };

  const handleLegacyDownload = () => {
    if (needConsent()) return;
    const version = state.versions[state.currentVersionIndex];
    if (version?.reportId) requestDownload(version.reportId);
  };

  useEffect(() => {
    if (!user) return;
    const url = new URL(window.location.href);
    const auto = url.searchParams.get('autoDownload');
    if (!auto) return;
    url.searchParams.delete('autoDownload');
    window.history.replaceState({}, '', url.toString());
    (async () => {
      await refreshCredits();
      await requestDownload(auto);
    })();
  }, [user, refreshCredits, requestDownload]);

  // 로그인 복귀: 작업 상태를 되살리고 누르던 다운로드를 이어간다
  const restoredRef = useRef(false);
  useEffect(() => {
    if (restoredRef.current || !user) return;
    restoredRef.current = true;
    let draftRaw: string | null = null;
    try {
      draftRaw = window.localStorage.getItem(DRAFT_KEY);
      if (draftRaw) window.localStorage.removeItem(DRAFT_KEY);
    } catch {
      draftRaw = null;
    }
    if (!draftRaw) return;
    try {
      const draft = JSON.parse(draftRaw) as { state?: AppState; engine?: EngineDoc | null; pendingReportId?: string | null };
      if (draft.state) setState({ ...draft.state, isLoading: false, loadingMessage: '' });
      if (draft.engine) setEngine(draft.engine);
      if (draft.pendingReportId) {
        const rid = draft.pendingReportId;
        void (async () => {
          await refreshCredits();
          await requestDownload(rid);
        })();
      }
    } catch {
      // 손상된 임시 저장은 무시
    }
  }, [user, refreshCredits, requestDownload]);

  /* ── 화면 ─────────────────────────────────────── */

  const step = state.currentStep;
  const legacyVersion = state.versions[state.currentVersionIndex];
  const legacyTitle = state.aiContent?.title || projectLabel(state.selectedReport, null, lang) || t.detail.custom;

  const renderEngineDetail = () => {
    if (!tpl || !engine || !sheet) return null;
    const requiredCount = tpl.fields.filter((f) => f.required).length;
    const hasSample = !!SAMPLE_VALUES[tpl.id];
    const tplName = tplText(tpl, lang).name;
    return (
      <>
        <SubHeader>
          <Breadcrumb
            items={[
              { label: t.nav.allTemplates, onClick: () => goCatalog('', 'all') },
              { label: categoryLabel(tpl.category, lang), onClick: () => goCatalog('', tpl.category) },
              { label: tplName },
            ]}
          />
        </SubHeader>
        <DetailGrid>
          <PreviewColumn
            status={<span>{step === 3 ? t.chat.pickHint : t.detail.previewLive}</span>}
            statusRight={<SaveStatus state={saveUi} text={autoSaveText} />}
            big={{ title: tplName, content: (scale) => <DocSheet styles={sheet.css} html={sheet.html} scale={scale} /> }}
            versions={
              engine.versions.length > 1
                ? engine.versions.map((v) => ({ key: String(v.version), label: `v${v.version}`, title: v.locked ? t.detail.lockedVersion(v.version) : t.detail.loadVersion(v.version) }))
                : []
            }
            activeKey={activeVersion ? String(activeVersion.version) : null}
            onSelectVersion={(key) => {
              const v = engine.versions.find((x) => String(x.version) === key);
              if (!v) return;
              setEngine((prev) => (prev ? { ...prev, values: v.values, style: v.style } : prev));
            }}
          >
            <DocSheet styles={sheet.css} html={sheet.html} onPick={step === 3 ? handlePick : undefined} picked={picked?.units} />
          </PreviewColumn>

          <CenterCol>
            <ProductTitle>{tplName}</ProductTitle>
            <Byline>
              {/* 이전 단계로: 내용 작성 → 스타일, 스타일 → 양식 선택 */}
              <TextLink type="button" onClick={() => (step === 3 ? handleStepNavigate(2) : goCatalog(query, category))}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 2 }}>
                  <Icon name="chevronLeft" size={14} />
                  {step === 3 ? t.detail.backStyle : t.detail.backCatalog}
                </span>
              </TextLink>
            </Byline>
            {tpl.risk === 'high' && (
              <Meta style={{ marginBottom: 10 }}>
                <Icon name="scale" size={14} />
                {t.detail.legal}
              </Meta>
            )}
            <Divider />

            {step === 2 ? (
              <>
                <Section>
                  <OptionLabel name={t.detail.style} value={styleName(engine.style)} />
                  <StylePicker
                    choices={ENGINE_STYLES.map((s) => ({
                      key: s.key,
                      label: t.styles[s.key][0],
                      desc: t.styles[s.key][1],
                      selected: engine.style === s.id,
                      onSelect: () => setEngineStyle(s.id),
                      sheet: renderHtmlParts(styleDoc!, { style: s.id }),
                    }))}
                  />
                  <Meta>{t.detail.styleNote}</Meta>
                </Section>
                <Divider />
                <Section>
                  <SectionTitle>{t.detail.about}</SectionTitle>
                  <BulletList>
                    {tplText(tpl, lang).about.map((a) => (
                      <li key={a}>{a}</li>
                    ))}
                    <li>
                      {t.detail.fieldCount(tpl.fields.length, requiredCount)}
                    </li>
                  </BulletList>
                </Section>
              </>
            ) : (
              <>
                <Byline style={{ marginTop: -4 }}>
                  <span style={{ color: c.textSecondary }}>{t.detail.styleColon}</span>
                  <strong>{styleName(engine.style)}</strong>{' '}
                  <TextLink type="button" onClick={() => handleStepNavigate(2)}>
                    {t.detail.change}
                  </TextLink>
                </Byline>
                <Section>
                  <AiChat
                    quota={chatQuota}
                    picked={picked?.text}
                    onClearPick={() => setPick(null)}
                    messages={chatMsgs}
                    busy={chatBusy}
                    onSend={handleChat}
                    onUndo={handleChatUndo}
                    onReset={() => setChat({ tplId: tpl.id, msgs: [], undo: null })}
                    examples={chatExamples}
                  />
                </Section>
                {showAllIssues && errorCount > 0 && (
                  <Section>
                    <Alert tone="error" title={t.detail.requiredLeft(errorCount)}>
                      {t.detail.requiredHint}
                    </Alert>
                  </Section>
                )}
                <FormActions>
                  {hasSample && (
                    <TextLink
                      type="button"
                      onClick={() => {
                        setEngine((prev) => (prev ? { ...prev, values: withRegion(tpl.id, { ...SAMPLE_VALUES[tpl.id], ...keepSide(prev.values) }) } : prev));
                        setTouched(new Set(Object.keys(SAMPLE_VALUES[tpl.id])));
                      }}
                    >
                      {t.detail.sample}
                    </TextLink>
                  )}
                  <TextLink type="button" onClick={() => setCompanyOpen(true)}>
                    {company?.name ? t.company.linkSet(company.name) : t.company.link}
                  </TextLink>
                  <TextLink
                    type="button"
                    onClick={() => {
                      setEngine((prev) => (prev ? { ...prev, values: withRegion(tpl.id, keepSide(prev.values)) } : prev));
                      setTouched(new Set());
                      setShowAllIssues(false);
                    }}
                  >
                    {t.detail.clear}
                  </TextLink>
                </FormActions>
                {company && sidesOf(tpl).length > 0 && (
                  <SidePicker
                    sides={sidesOf(tpl)}
                    value={sideAt(tpl, engine.values)}
                    onChange={(v) => setEngine((prev) => (prev ? { ...prev, values: chooseSide(tpl, prev.values, v, companyRef.current) } : prev))}
                  />
                )}
                <FieldForm tpl={tpl} values={engine.values} issues={visibleIssues} onChange={setValue} onFocusField={focusByUser} />
              </>
            )}
            {step === 2 ? (
              <ActionBar
                title={t.detail.titleStyle(tplName, styleName(engine.style))}
                status={t.detail.styleDone}
                note={t.detail.styleDoneNote}
                actions={[{ label: t.detail.toWrite, onClick: () => handleStepNavigate(3), tone: 'primary' }]}
              />
            ) : (
              <ActionBar
                title={t.detail.titleStyle(tplName, styleName(engine.style))}
                status={errorCount > 0 ? t.detail.requiredLeft(errorCount) : t.detail.ready}
                tone={errorCount > 0 ? 'warning' : 'success'}
                note={
                  <>
                    <AutoSaveNote>
                      <SaveStatus state={saveUi} text={autoSaveText} />
                    </AutoSaveNote>
                    {warningCount > 0 && <>{t.detail.checks(warningCount)}</>}
                    <CreditNote loggedIn={!!user} credits={credits} />
                  </>
                }
                actions={[{ label: t.detail.download, onClick: handleEngineDownload, icon: 'download' }]}
                consent={consentBar}
              />
            )}
          </CenterCol>

        </DetailGrid>
      </>
    );
  };

  const renderLegacyDetail = () => (
    <>
      <SubHeader>
        <Breadcrumb items={[{ label: t.nav.allTemplates, onClick: () => goCatalog('', 'all') }, { label: t.detail.custom }, { label: legacyTitle }]} />
      </SubHeader>
      <DetailGrid>
        <PreviewColumn
          status={
            <>
              <span>{t.detail.preview}</span>
              <span>{legacyVersion ? `${t.detail.version(legacyVersion.version)} ${versionLabel(legacyVersion.label, lang)}` : t.detail.making}</span>
            </>
          }
          versions={state.versions.map((v, i) => ({ key: String(i), label: `v${v.version}`, title: versionLabel(v.label, lang) }))}
          activeKey={String(state.currentVersionIndex)}
          onSelectVersion={(key) => {
            if (step === 3) return;
            setState((prev) => ({ ...prev, currentVersionIndex: Number(key) }));
          }}
          overlay={state.isLoading ? <LoadingOverlay message={state.loadingMessage} /> : null}
        >
          {legacyVersion?.previewHtml ? <LegacyFrame html={legacyVersion.previewHtml} /> : null}
        </PreviewColumn>
        <CenterCol>
          <ProductTitle>{legacyTitle}</ProductTitle>
          <Byline>
            <span style={{ color: c.textSecondary }}>{t.detail.customByline}</span>
          </Byline>
          <Divider />
          {step === 2 ? (
            <Step2StyleSelect
              onStyleSelect={handleStyleSelect}
              onCustomFeedback={handleStylePrompt}
              onNext={() => handleStepNavigate(3)}
              onBack={() => goCatalog(query, category)}
              onDownload={handleLegacyDownload}
              isLoading={state.isLoading}
            />
          ) : (
            <Step3ContentFill
              messages={state.messages}
              onSendMessage={handleSendMessage}
              onBack={() => handleStepNavigate(2)}
              onDownload={handleLegacyDownload}
              isLoading={state.isLoading}
            />
          )}
          <ActionBar
            title={legacyTitle}
            status={legacyVersion ? (step === 2 ? t.detail.styleDone : t.detail.ready) : t.detail.making}
            tone={legacyVersion ? (step === 2 ? 'neutral' : 'success') : 'warning'}
            note={<CreditNote loggedIn={!!user} credits={credits} />}
            consent={legacyVersion ? consentBar : undefined}
            actions={[
              step === 2
                ? { label: t.detail.toWrite, onClick: () => handleStepNavigate(3), disabled: !legacyVersion || state.isLoading, tone: 'primary' }
                : { label: t.detail.download, onClick: handleLegacyDownload, disabled: !legacyVersion || state.isLoading, icon: 'download' },
            ]}
          />
        </CenterCol>
      </DetailGrid>
    </>
  );

  return (
    <Shell $fixed={step !== 1}>
      <Navbar
        user={user}
        onSignOut={handleSignOut}
        onSignIn={() => handleLoginIntent()}
        onPasses={() => {
          if (!user) saveDraft();
        }}
        credits={credits}
        onSearch={goCatalog}
        onHome={() => goCatalog('', 'all')}
        activeCategory={step === 1 ? category : tpl ? tpl.category : null}
        initialQuery={query}
        onJurisdiction={handleJurisdiction}
      />
      <WorkBar
        left={<StepTracker current={step} canGo={(n) => n === 1 || hasDoc} onGo={handleStepNavigate} />}
        right={
          <RecentProjects
            projects={projects}
            loading={projectsLoading}
            activeSessionId={engine?.sessionId || state.sessionId || null}
            onOpen={handleOpenProject}
            onNewProject={handleNewProject}
          />
        }
      />
      <Page>
        {step === 1 ? (
          <Catalog
            query={query}
            category={category}
            onCategory={(cat) => goCatalog(query, cat)}
            onClearQuery={() => goCatalog('', category)}
            onQuery={(q) => goCatalog(q, category)}
            onOpen={openTemplate}
            onOpenForeign={openForeign}
            onCustomGenerate={handleCustomGenerate}
            busy={state.isLoading}
            country={jurisdiction.country}
          />
        ) : engine ? (
          renderEngineDetail()
        ) : (
          renderLegacyDetail()
        )}
      </Page>
      {user && (
        <PurchaseDialog
          open={purchaseDialog.open}
          user={user}
          reportId={purchaseDialog.reportId}
          creditsBefore={credits ?? 0}
          onClose={() => setPurchaseDialog({ open: false })}
          onPurchased={(total, added) => {
            const pendingReport = purchaseDialog.reportId;
            setPurchaseDialog({ open: false });
            setCredits(total);
            setDone({ charged: { added, total } });
            track('credits_purchase', { credits: added });
            // 충전 완료를 잠깐 보여 준 뒤 이어서 1장 차감하고 받는다
            if (pendingReport) setTimeout(() => void requestDownload(pendingReport), 1500);
          }}
        />
      )}
      <CompanyDialog open={companyOpen} onClose={() => setCompanyOpen(false)} onSave={handleCompanySave} />
      <AuthModal open={authModal.open} onClose={() => setAuthModal({ open: false })} onGoogle={() => handleLoginIntent(authModal.reportId)} />
      <DoneModal state={done} onClose={() => setDone(null)} onRedownload={triggerBlobDownload} />
      {toast && <Toast message={toast} onClose={hideToast} />}
    </Shell>
  );
}
