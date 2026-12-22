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
import DoneModal, { type DoneState } from '@/components/DoneModal';
import Toast from '@/components/Toast';
import RecentProjects, { projectLabel } from '@/components/RecentProjects';
import WorkBar from '@/components/layout/WorkBar';
import LoadingOverlay from '@/components/common/LoadingOverlay';
import DocSheet from '@/components/doc/DocSheet';
import LegacyFrame from '@/components/doc/LegacyFrame';
import FieldForm from '@/components/detail/FieldForm';
import { ActionBar, AiFill, CenterCol, CreditNote, DetailGrid, PreviewColumn, Section } from '@/components/detail/DetailParts';
import {
  Alert,
  Breadcrumb,
  BulletList,
  Divider,
  OptionLabel,
  ProductTitle,
  SectionTitle,
  StepTracker,
  Swatch,
  TextLink,
  ToggleButton,
} from '@/components/ui/amz';
import Icon from '@/components/ui/Icon';
import { AppState, ReportType, StyleType, Message, VersionEntry } from '@/types';
import type { ProjectSummary } from '@/lib/reports';
import { authClient } from '@/lib/auth-client';
import type { AppUser as User } from '@/lib/auth-types';
import { getTemplate, categoryLabel } from '@/engine/templates';
import { buildDoc } from '@/engine/build';
import { renderHtmlParts } from '@/engine/render-html';
import { validateDoc } from '@/engine/validate';
import { SAMPLE_VALUES } from '@/engine/samples';
import type { CategoryId, ItemRow, Values } from '@/engine/types';

const c = theme.colors;

/* 화면 하나에 다 들어가는 앱 틀: 페이지 자체는 스크롤하지 않고 목록과 입력 칸만 안에서 스크롤한다.
 * 아래 고정 줄(ActionBar)이 있으면 그 높이만큼 뺀다(--sw-actionbar). */
const Shell = styled.div`
  height: calc(100dvh - var(--sw-actionbar, 0px));
  display: flex;
  flex-direction: column;
  overflow: hidden;
  @media (max-width: ${theme.breakpoints.tablet}) {
    height: auto;
    min-height: calc(100dvh - var(--sw-actionbar, 0px));
    overflow: visible;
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

const Toggles = styled.div`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
  margin: 4px 0 10px;
`;

const FormActions = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
  font-size: 14px;
  margin: -6px 0 22px;
`;

const ENGINE_STYLES: Array<{ id: StyleType | null; label: string; desc: string; head: string; line: string; serif?: boolean }> = [
  { id: null, label: '기본', desc: '회색 선, 맑은 고딕', head: '#BFBFBF', line: '#7F7F7F' },
  { id: 'corporate', label: '대기업', desc: '남색 표 머리', head: '#1F3864', line: '#1F3864' },
  { id: 'global-startup', label: '스타트업', desc: '파랑 포인트', head: '#0066FF', line: '#C8CDD6' },
  { id: 'government', label: '공공기관', desc: '바탕체, 흑백', head: '#000000', line: '#000000', serif: true },
];

const styleName = (s: StyleType | null) => ENGINE_STYLES.find((x) => x.id === s)?.label ?? '기본';

const WATERMARK = 'SuperWord';

/* ── 엔진 문서 상태 ─────────────────────────────── */

interface EngineVersion {
  version: number;
  reportId: string;
  label: string;
  values: Values;
  style: StyleType | null;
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

const LOADING_MESSAGES = {
  generate: ['양식 구조 설계 중', '표와 결재란 구성 중', '워드 문서 만드는 중'],
  style: ['스타일 분석 중', '디자인 적용 중', '문서 고치는 중'],
  'custom-feedback': ['요청 분석 중', '요청 반영 중', '양식 다시 구성 중'],
  content: ['입력 내용 분석 중', '양식 내용 작성 중', '문서 마무리 중'],
};

type LoadingType = keyof typeof LOADING_MESSAGES;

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
  const [saving, setSaving] = useState(false);
  const [extracting, setExtracting] = useState(false);
  const [fillMessage, setFillMessage] = useState<string | null>(null);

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
      setState((prev) => ({ ...prev, currentStep: 1, lockedVersionIndex: null, messages: [] }));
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

  const openTemplate = useCallback((templateId: string) => {
    setEngine({ templateId, values: {}, style: null, sessionId: '', versions: [] });
    setState({ ...initialAppState, currentStep: 2 });
    setTouched(new Set());
    setShowAllIssues(false);
    setFillMessage(null);
    window.scrollTo({ top: 0 });
  }, []);

  const issues = useMemo(() => (tpl && engine ? validateDoc(tpl, engine.values) : []), [tpl, engine]);
  const errorCount = issues.filter((i) => i.level === 'error').length;
  const warningCount = issues.filter((i) => i.level === 'warning').length;
  const visibleIssues = useMemo(
    () => (showAllIssues ? issues : issues.filter((i) => i.field && touched.has(i.field))),
    [issues, showAllIssues, touched]
  );

  const sheet = useMemo(() => {
    if (!tpl || !engine) return null;
    const parts = renderHtmlParts(buildDoc(tpl, engine.values), { style: engine.style, watermark: WATERMARK });
    const highlight = focusField
      ? `[data-field="${focusField.replace(/"/g, '')}"]{background:#FEF3C7;box-shadow:0 0 0 1px #F0B800;border-radius:2px}`
      : '';
    return { css: parts.css + highlight, html: parts.html };
  }, [tpl, engine, focusField]);

  const setValue = useCallback((id: string, value: string | ItemRow[]) => {
    setEngine((prev) => (prev ? { ...prev, values: { ...prev.values, [id]: value } } : prev));
    setTouched((prev) => (prev.has(id) ? prev : new Set(prev).add(id)));
  }, []);

  const setEngineStyle = (style: StyleType | null) => setEngine((prev) => (prev ? { ...prev, style } : prev));

  const currentSnapshot = engine ? snapshot(engine.values, engine.style) : '';
  const activeVersion = engine?.versions.find((v) => snapshot(v.values, v.style) === currentSnapshot) ?? null;

  /** 지금 내용을 버전으로 저장. 같은 내용이 이미 있으면 그 버전을 쓴다 */
  const ensureSaved = useCallback(
    async (label = '내용 작성'): Promise<string | null> => {
      if (!engine || !tpl) return null;
      const same = engine.versions.find((v) => snapshot(v.values, v.style) === snapshot(engine.values, engine.style));
      if (same) return same.reportId;
      setSaving(true);
      try {
        const lastVersion = engine.versions.length ? engine.versions[engine.versions.length - 1].version : 0;
        const res = await fetch('/api/engine', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-guest-id': getGuestId() },
          body: JSON.stringify({
            templateId: tpl.id,
            values: engine.values,
            style: engine.style,
            sessionId: engine.sessionId || undefined,
            version: lastVersion,
            label,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || '저장하지 못했습니다');
        const entry: EngineVersion = { version: data.version, reportId: data.reportId, label: data.label, values: engine.values, style: engine.style };
        setEngine((prev) => (prev ? { ...prev, sessionId: data.sessionId, versions: [...prev.versions, entry] } : prev));
        return data.reportId as string;
      } catch (e) {
        alert(e instanceof Error ? e.message : '저장하지 못했습니다');
        return null;
      } finally {
        setSaving(false);
      }
    },
    [engine, tpl]
  );

  const handleSaveVersion = async () => {
    // 저장 결과는 하단 바와 버튼(저장됨)에 바로 보이므로 따로 알리지 않는다
    await ensureSaved();
  };

  const handleExtract = async (text: string): Promise<boolean> => {
    if (!tpl || !engine) return false;
    setExtracting(true);
    try {
      const res = await fetch('/api/engine/extract', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ templateId: tpl.id, text, values: engine.values }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '칸을 채우지 못했습니다');
      const got = (data.values ?? {}) as Values;
      setEngine((prev) => (prev ? { ...prev, values: { ...prev.values, ...got } } : prev));
      setTouched((prev) => {
        const next = new Set(prev);
        Object.keys(got).forEach((k) => next.add(k));
        return next;
      });
      setFillMessage(data.message ?? null);
      return true;
    } catch (e) {
      alert(e instanceof Error ? e.message : '칸을 채우지 못했어요. 다시 시도해 주세요');
      return false;
    } finally {
      setExtracting(false);
    }
  };

  /* ── 프로젝트 열기 ─────────────────────────────── */

  const handleOpenProject = useCallback(async (sessionId: string) => {
    try {
      const res = await fetch(`/api/projects?sessionId=${encodeURIComponent(sessionId)}`, {
        headers: { 'x-guest-id': getGuestId() },
      });
      if (!res.ok) throw new Error('프로젝트를 불러오지 못했습니다');
      const data = await res.json();
      const rows = (data.versions || []) as Array<{
        id: string;
        version: number;
        label: string | null;
        reportType: string | null;
        style: string | null;
        previewHtml: string | null;
        aiContent: unknown;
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
      alert(e instanceof Error ? e.message : '프로젝트를 불러오지 못했습니다');
    }
  }, []);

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

  // 뒤로/앞으로 가기: 주소를 읽어 화면을 맞춘다. 같은 문서면 입력값은 그대로 둔다
  const engineRef = useRef(engine);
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

  const handleLoginIntent = useCallback(
    async (pendingReportId?: string) => {
      try {
        window.localStorage.setItem(DRAFT_KEY, JSON.stringify({ state, engine, pendingReportId: pendingReportId ?? null }));
      } catch {
        // 저장 실패는 무시
      }
      await authClient.signIn.social({ provider: 'google', callbackURL: '/' });
    },
    [state, engine]
  );

  const handleSignOut = useCallback(async () => {
    userRef.current = null;
    setUser(null);
    setCredits(null);
    await authClient.signOut();
  }, []);

  /* ── 예전 AI 흐름 ─────────────────────────────── */

  const animateLoadingMessages = useCallback((type: LoadingType) => {
    const msgs = LOADING_MESSAGES[type];
    let i = 0;
    const interval = setInterval(() => {
      i = (i + 1) % msgs.length;
      setState((prev) => ({ ...prev, loadingMessage: msgs[i] }));
    }, 3000);
    return () => clearInterval(interval);
  }, []);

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
      setState((prev) => ({ ...prev, isLoading: true, loadingMessage: LOADING_MESSAGES[loadingType][0] }));
      const cleanup = animateLoadingMessages(loadingType);
      try {
        const res = await fetch('/api/generate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-guest-id': getGuestId() },
          body: JSON.stringify({ ...body, sessionId: state.sessionId || undefined, version: state.versions.length }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || '서버 오류가 발생했습니다');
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
        alert(err instanceof Error ? err.message : '오류가 났어요. 다시 시도해 주세요');
        return null;
      } finally {
        cleanup();
      }
    },
    [state.sessionId, state.versions.length, animateLoadingMessages]
  );

  const handleCustomGenerate = async (prompt: string): Promise<boolean> => {
    if (!prompt.trim()) return false;
    setEngine(null);
    setState({ ...initialAppState, currentStep: 2, isLoading: true, loadingMessage: LOADING_MESSAGES.generate[0] });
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
          body: JSON.stringify({ reportId, guestId: getGuestId() }),
        });
        const data = await res.json();
        if (res.status === 409 && data.error === 'NO_CREDITS') {
          setDone(null);
          setCredits(typeof data.creditsRemaining === 'number' ? data.creditsRemaining : 0);
          setPurchaseDialog({ open: true, reportId });
          return false;
        }
        if (!res.ok) throw new Error(data.error || '다운로드에 실패했습니다');
        triggerBlobDownload(data.signedUrl, data.filename);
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
          download: { status: 'error', message: e instanceof Error ? e.message : '다운로드에 실패했습니다' },
        }));
        return false;
      }
    },
    [triggerBlobDownload]
  );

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
    const id = await ensureSaved();
    if (id) await requestDownload(id);
  };

  const handleLegacyDownload = () => {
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
  const legacyTitle = state.aiContent?.title || projectLabel(state.selectedReport) || 'AI 맞춤 양식';

  const renderEngineDetail = () => {
    if (!tpl || !engine || !sheet) return null;
    const requiredCount = tpl.fields.filter((f) => f.required).length;
    const hasSample = !!SAMPLE_VALUES[tpl.id];
    return (
      <>
        <SubHeader>
          <Breadcrumb
            items={[
              { label: '전체 양식', onClick: () => goCatalog('', 'all') },
              { label: categoryLabel(tpl.category), onClick: () => goCatalog('', tpl.category) },
              { label: tpl.name },
            ]}
          />
        </SubHeader>
        <DetailGrid>
          <PreviewColumn
            status={
              <>
                <span>미리보기, 입력하면 바로 반영</span>
                <span>{activeVersion ? `버전 ${activeVersion.version} 저장됨` : engine.versions.length ? '저장 안 된 변경 있음' : '저장 전'}</span>
              </>
            }
            versions={engine.versions.map((v) => ({ key: String(v.version), label: `v${v.version}`, title: `버전 ${v.version} 불러오기` }))}
            activeKey={activeVersion ? String(activeVersion.version) : null}
            onSelectVersion={(key) => {
              const v = engine.versions.find((x) => String(x.version) === key);
              if (!v) return;
              setEngine((prev) => (prev ? { ...prev, values: v.values, style: v.style } : prev));
            }}
          >
            <DocSheet styles={sheet.css} html={sheet.html} />
          </PreviewColumn>

          <CenterCol>
            <ProductTitle>{tpl.name}</ProductTitle>
            <Byline>
              <TextLink type="button" onClick={() => goCatalog('', tpl.category)}>
                {categoryLabel(tpl.category)} 양식 더 보기
              </TextLink>
            </Byline>
            {tpl.risk === 'high' && (
              <Meta style={{ marginBottom: 10 }}>
                <Icon name="scale" size={14} />
                법적 효력이 있는 문서라 서명 전에 전문가 검토를 권합니다
              </Meta>
            )}
            <Divider />

            {step === 2 ? (
              <>
                <Section>
                  <OptionLabel name="스타일" value={styleName(engine.style)} />
                  <Toggles>
                    {ENGINE_STYLES.map((s) => (
                      <ToggleButton key={s.label} type="button" $selected={engine.style === s.id} aria-pressed={engine.style === s.id} onClick={() => setEngineStyle(s.id)}>
                        <Swatch head={s.head} line={s.line} serif={s.serif} />
                        <span>
                          <strong>{s.label}</strong>
                          <small>{s.desc}</small>
                        </span>
                      </ToggleButton>
                    ))}
                  </Toggles>
                  <Meta>왼쪽 미리보기에 바로 적용됩니다. 나중에 다시 바꿔도 돼요.</Meta>
                </Section>
                <Divider />
                <Section>
                  <SectionTitle>이 양식은</SectionTitle>
                  <BulletList>
                    {tpl.about.map((a) => (
                      <li key={a}>{a}</li>
                    ))}
                    <li>
                      입력 칸 {tpl.fields.length}개, 그중 필수 {requiredCount}개
                    </li>
                  </BulletList>
                </Section>
              </>
            ) : (
              <>
                <Byline style={{ marginTop: -4 }}>
                  <span style={{ color: c.textSecondary }}>스타일: </span>
                  <strong>{styleName(engine.style)}</strong>{' '}
                  <TextLink type="button" onClick={() => handleStepNavigate(2)}>
                    바꾸기
                  </TextLink>
                </Byline>
                <Section>
                  <AiFill busy={extracting} onSubmit={handleExtract} lastMessage={fillMessage} />
                </Section>
                {showAllIssues && errorCount > 0 && (
                  <Section>
                    <Alert tone="error" title={`필수 칸 ${errorCount}개 남음`}>
                      빨간 표시가 있는 칸만 채우면 바로 받을 수 있어요.
                    </Alert>
                  </Section>
                )}
                <FormActions>
                  {hasSample && (
                    <TextLink
                      type="button"
                      onClick={() => {
                        setEngine((prev) => (prev ? { ...prev, values: { ...SAMPLE_VALUES[tpl.id] } } : prev));
                        setTouched(new Set(Object.keys(SAMPLE_VALUES[tpl.id])));
                      }}
                    >
                      예시로 채워 보기
                    </TextLink>
                  )}
                  <TextLink
                    type="button"
                    onClick={() => {
                      setEngine((prev) => (prev ? { ...prev, values: {} } : prev));
                      setTouched(new Set());
                      setShowAllIssues(false);
                    }}
                  >
                    모두 지우기
                  </TextLink>
                </FormActions>
                <FieldForm tpl={tpl} values={engine.values} issues={visibleIssues} onChange={setValue} onFocusField={setFocusField} />
              </>
            )}
            {step === 2 ? (
              <ActionBar
                title={`${tpl.name}, 스타일 ${styleName(engine.style)}`}
                status="스타일을 골랐다면 내용 작성으로"
                note="칸에 맞춰 입력하거나 메모를 붙여 넣어 AI로 채워요"
                actions={[{ label: '내용 작성으로', onClick: () => handleStepNavigate(3), tone: 'primary' }]}
              />
            ) : (
              <ActionBar
                title={`${tpl.name}, 스타일 ${styleName(engine.style)}${activeVersion ? `, 버전 ${activeVersion.version} 저장됨` : ''}`}
                status={errorCount > 0 ? `필수 칸 ${errorCount}개 남음` : '받을 준비 완료'}
                tone={errorCount > 0 ? 'warning' : 'success'}
                note={
                  <>
                    {warningCount > 0 && <>확인할 점 {warningCount}개, </>}
                    <CreditNote loggedIn={!!user} credits={credits} />
                  </>
                }
                actions={[
                  { label: saving ? '저장 중' : activeVersion ? '저장됨' : '버전 저장', onClick: handleSaveVersion, disabled: saving || !!activeVersion, icon: 'save', tone: 'normal' },
                  { label: '워드로 받기', onClick: handleEngineDownload, disabled: saving, icon: 'download' },
                ]}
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
        <Breadcrumb items={[{ label: '전체 양식', onClick: () => goCatalog('', 'all') }, { label: 'AI 맞춤 양식' }, { label: legacyTitle }]} />
      </SubHeader>
      <DetailGrid>
        <PreviewColumn
          status={
            <>
              <span>미리보기</span>
              <span>{legacyVersion ? `버전 ${legacyVersion.version} ${legacyVersion.label}` : '만드는 중'}</span>
            </>
          }
          versions={state.versions.map((v, i) => ({ key: String(i), label: `v${v.version}`, title: v.label }))}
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
            <span style={{ color: c.textSecondary }}>AI가 만든 맞춤 양식. 고칠 때마다 AI를 거칩니다.</span>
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
            status={legacyVersion ? (step === 2 ? '스타일을 골랐다면 내용 작성으로' : '받을 준비 완료') : '만드는 중'}
            tone={legacyVersion ? (step === 2 ? 'neutral' : 'success') : 'warning'}
            note={<CreditNote loggedIn={!!user} credits={credits} />}
            actions={[
              step === 2
                ? { label: '내용 작성으로', onClick: () => handleStepNavigate(3), disabled: !legacyVersion || state.isLoading, tone: 'primary' }
                : { label: '워드로 받기', onClick: handleLegacyDownload, disabled: !legacyVersion || state.isLoading, icon: 'download' },
            ]}
          />
        </CenterCol>
      </DetailGrid>
    </>
  );

  return (
    <Shell>
      <Navbar
        user={user}
        onSignOut={handleSignOut}
        onSignIn={() => handleLoginIntent()}
        credits={credits}
        onSearch={goCatalog}
        onHome={() => goCatalog('', 'all')}
        activeCategory={step === 1 ? category : tpl ? tpl.category : null}
        initialQuery={query}
        key={`nav-${query}-${category}`}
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
            onOpen={openTemplate}
            onCustomGenerate={handleCustomGenerate}
            busy={state.isLoading}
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
            // 충전 완료를 잠깐 보여 준 뒤 이어서 1장 차감하고 받는다
            if (pendingReport) setTimeout(() => void requestDownload(pendingReport), 900);
          }}
        />
      )}
      <AuthModal open={authModal.open} onClose={() => setAuthModal({ open: false })} onGoogle={() => handleLoginIntent(authModal.reportId)} />
      <DoneModal state={done} onClose={() => setDone(null)} onRedownload={triggerBlobDownload} />
      {toast && <Toast message={toast} onClose={hideToast} />}
    </Shell>
  );
}
