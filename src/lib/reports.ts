import { getPool, iso } from '@/lib/db';
import { deleteObject, putObject } from '@/lib/storage';
import { MAX_PROJECTS, PRUNE_SQL } from '@/lib/prune';

export { createSignedDownloadUrl } from '@/lib/storage';

const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

interface SaveReportInput {
  guestId: string;
  sessionId: string;
  version: number;
  reportType?: string | null;
  style?: string | null;
  label?: string | null;
  title?: string | null;
  previewHtml?: string | null;
  aiContent?: unknown;
  /** 없으면 파일은 올리지 않는다(엔진 문서는 받을 때 만든다) */
  buffer?: Buffer;
  filename: string;
}

export interface ReportRow {
  id: string;
  guest_id: string | null;
  session_id: string;
  version: number;
  storage_path: string;
  filename: string;
  report_type: string | null;
  style: string | null;
  label: string | null;
  title: string | null;
  preview_html: string | null;
  created_at: string;
}

export interface ProjectSummary {
  sessionId: string;
  title: string | null;
  reportType: string | null;
  style: string | null;
  versionCount: number;
  maxVersion: number;
  updatedAt: string;
  /** 최신 버전이 엔진 문서면 썸네일용 값(용량이 크면 생략) */
  preview?: { templateId: string; values: unknown; style: unknown } | null;
}

const PREVIEW_MAX_CHARS = 24_000;

function enginePreview(ai: unknown): ProjectSummary['preview'] {
  if (!ai || typeof ai !== 'object') return null;
  const a = ai as { engine?: unknown; templateId?: unknown; values?: unknown; style?: unknown };
  if (a.engine !== 1 || typeof a.templateId !== 'string') return null;
  try {
    if (JSON.stringify(a.values ?? {}).length > PREVIEW_MAX_CHARS) return null;
  } catch {
    return null;
  }
  return { templateId: a.templateId, values: a.values ?? {}, style: a.style ?? null };
}

export interface ProjectVersion {
  id: string;
  version: number;
  label: string | null;
  reportType: string | null;
  style: string | null;
  previewHtml: string | null;
  aiContent: unknown;
  /** 한 번이라도 받은 버전(고정, 덮어쓰지 않는다) */
  downloaded: boolean;
}

const REPORT_COLUMNS = `id, guest_id, session_id, version, storage_path, filename,
  report_type, style, label, title, preview_html, created_at`;

function toReportRow(r: Record<string, unknown>): ReportRow {
  return { ...(r as unknown as ReportRow), created_at: iso(r.created_at as Date) };
}

export async function saveReport(input: SaveReportInput): Promise<ReportRow> {
  const storagePath = `${input.guestId}/${input.sessionId}/${input.filename}`;
  if (input.buffer) await putObject(storagePath, input.buffer, DOCX_MIME);

  const { rows } = await getPool().query(
    `INSERT INTO reports (guest_id, session_id, version, report_type, style, label, title,
                          preview_html, ai_content, storage_path, filename)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
     ON CONFLICT (guest_id, session_id, version) DO UPDATE SET
       report_type = EXCLUDED.report_type, style = EXCLUDED.style, label = EXCLUDED.label,
       title = EXCLUDED.title, preview_html = EXCLUDED.preview_html,
       ai_content = EXCLUDED.ai_content, storage_path = EXCLUDED.storage_path,
       filename = EXCLUDED.filename
     RETURNING ${REPORT_COLUMNS}`,
    [
      input.guestId,
      input.sessionId,
      input.version,
      input.reportType ?? null,
      input.style ?? null,
      input.label ?? null,
      input.title ?? null,
      input.previewHtml ?? null,
      input.aiContent == null ? null : JSON.stringify(input.aiContent),
      storagePath,
      input.filename,
    ]
  );
  // 새 문서가 생길 때만 오래된 문서를 정리한다. 정리에 실패해도 저장은 성공이다
  if (input.version === 1) await pruneProjects(input.guestId).catch((e) => console.error('prune failed:', e));
  return toReportRow(rows[0]);
}

/**
 * 최근 작업을 99건까지만 남긴다. 오래된 문서부터 지우되, 한 번이라도 받은 문서는 지우지 않고 목록에서만 뺀다.
 * reports를 지우면 downloads(결제 사용 기록, 동의 기록)까지 함께 지워지기 때문이다.
 */
async function pruneProjects(guestId: string): Promise<void> {
  const { rows } = await getPool().query(PRUNE_SQL, [guestId, MAX_PROJECTS]);
  // AI 맞춤 문서는 받기 전에도 파일이 있다. 엔진 문서는 파일이 없다
  await Promise.all(rows.filter((r) => r.has_file).map((r) => deleteObject(r.storage_path)));
}

/** 브라우저(게스트)의 세션(=프로젝트)별 요약 목록. 최근 수정 순. */
export async function listProjects(guestId: string): Promise<ProjectSummary[]> {
  const { rows } = await getPool().query(
    `SELECT session_id, version, report_type, style, title, created_at, ai_content
       FROM reports WHERE guest_id = $1 ORDER BY version ASC`,
    [guestId]
  );

  const bySession = new Map<string, ProjectSummary>();
  for (const r of rows) {
    const sid = r.session_id as string;
    const prev = bySession.get(sid);
    const version = r.version as number;
    const createdAt = iso(r.created_at);
    if (!prev) {
      bySession.set(sid, {
        sessionId: sid,
        title: r.title ?? null,
        reportType: r.report_type ?? null,
        style: r.style ?? null,
        versionCount: 1,
        maxVersion: version,
        updatedAt: createdAt,
        preview: enginePreview(r.ai_content),
      });
    } else {
      prev.versionCount += 1;
      if (version >= prev.maxVersion) {
        prev.maxVersion = version;
        prev.style = r.style ?? prev.style;
        prev.preview = enginePreview(r.ai_content);
      }
      // 행은 version 오름차순 — 최신 행의 비어있지 않은 title을 채택
      if (r.title) prev.title = r.title;
      if (createdAt > prev.updatedAt) prev.updatedAt = createdAt;
    }
  }

  return Array.from(bySession.values()).sort((a, b) =>
    a.updatedAt < b.updatedAt ? 1 : a.updatedAt > b.updatedAt ? -1 : 0
  ).slice(0, MAX_PROJECTS);
}

/** 특정 세션(프로젝트)의 전체 버전 목록 — 복원용. version 오름차순. */
export async function getProjectVersions(
  guestId: string,
  sessionId: string
): Promise<ProjectVersion[]> {
  const { rows } = await getPool().query(
    `SELECT r.id, r.version, r.label, r.report_type, r.style, r.preview_html, r.ai_content,
            EXISTS (SELECT 1 FROM downloads d WHERE d.report_id = r.id) AS downloaded
       FROM reports r WHERE r.guest_id = $1 AND r.session_id = $2 ORDER BY r.version ASC`,
    [guestId, sessionId]
  );
  return rows.map((r) => ({
    id: r.id,
    version: r.version,
    label: r.label ?? null,
    reportType: r.report_type ?? null,
    style: r.style ?? null,
    previewHtml: r.preview_html ?? null,
    aiContent: r.ai_content ?? null,
    downloaded: !!r.downloaded,
  }));
}

/** 받은 적 있는 버전인지. 받은 버전은 내용을 고정한다 */
export async function isVersionLocked(guestId: string, sessionId: string, version: number): Promise<boolean> {
  const { rows } = await getPool().query(
    `SELECT 1 FROM reports r JOIN downloads d ON d.report_id = r.id
      WHERE r.guest_id = $1 AND r.session_id = $2 AND r.version = $3 LIMIT 1`,
    [guestId, sessionId, version]
  );
  return rows.length > 0;
}

/**
 * 자동 저장: 입력값(ai_content)과 스타일만 덮어쓴다. 워드 파일은 받을 때 만든다.
 * 받은 적 있는 버전이거나 없는 버전이면 null.
 */
export async function updateDraft(
  guestId: string,
  sessionId: string,
  version: number,
  input: { style: string | null; aiContent: unknown }
): Promise<string | null> {
  const { rows } = await getPool().query(
    `UPDATE reports SET style = $4, ai_content = $5
      WHERE guest_id = $1 AND session_id = $2 AND version = $3
        AND NOT EXISTS (SELECT 1 FROM downloads d WHERE d.report_id = reports.id)
      RETURNING id`,
    [guestId, sessionId, version, input.style, JSON.stringify(input.aiContent)]
  );
  return rows[0]?.id ?? null;
}

/** 엔진 문서면 저장된 입력값으로 워드 파일을 새로 만들어 올린다. 엔진 문서가 아니면 false */
export async function writeEngineFile(
  reportId: string,
  render: (ai: { templateId: string; values: unknown; style: unknown }) => Promise<Buffer | null>
): Promise<boolean> {
  const { rows } = await getPool().query(`SELECT storage_path, ai_content FROM reports WHERE id = $1`, [reportId]);
  const r = rows[0];
  const ai = r?.ai_content as { engine?: number; templateId?: string; values?: unknown; style?: unknown } | null;
  if (!r || !ai || ai.engine !== 1 || typeof ai.templateId !== 'string') return false;
  const buffer = await render({ templateId: ai.templateId, values: ai.values ?? {}, style: ai.style ?? null });
  if (!buffer) return false;
  await putObject(r.storage_path, buffer, DOCX_MIME);
  return true;
}

export async function findReportById(reportId: string): Promise<ReportRow | null> {
  // 잘못된 형식의 id는 uuid 캐스팅 에러 대신 "없음"으로 처리
  if (!/^[0-9a-f-]{36}$/i.test(reportId)) return null;
  const { rows } = await getPool().query(`SELECT ${REPORT_COLUMNS} FROM reports WHERE id = $1`, [
    reportId,
  ]);
  return rows[0] ? toReportRow(rows[0]) : null;
}

export async function findDownloadForReport(
  userId: string,
  reportId: string
): Promise<{ id: string } | null> {
  const { rows } = await getPool().query(
    `SELECT id FROM downloads WHERE user_id = $1 AND report_id = $2`,
    [userId, reportId]
  );
  return rows[0] ?? null;
}

/** 받기 기록. 법적 고지에 동의한 시각과 고지 버전을 함께 남긴다 */
export async function recordDownload(userId: string, reportId: string, consentVersion: string): Promise<string> {
  const { rows } = await getPool().query(
    `INSERT INTO downloads (user_id, report_id, consented_at, consent_version) VALUES ($1, $2, now(), $3) RETURNING id`,
    [userId, reportId, consentVersion]
  );
  return rows[0].id;
}

/** 다시 받을 때: 동의 기록이 없던 예전 기록에만 채운다. 처음 동의한 기록은 덮어쓰지 않는다 */
export async function fillConsent(userId: string, reportId: string, consentVersion: string): Promise<void> {
  await getPool().query(
    `UPDATE downloads SET consented_at = now(), consent_version = $3 WHERE user_id = $1 AND report_id = $2 AND consented_at IS NULL`,
    [userId, reportId, consentVersion]
  );
}

export async function deleteDownload(downloadId: string): Promise<void> {
  await getPool().query(`DELETE FROM downloads WHERE id = $1`, [downloadId]);
}
