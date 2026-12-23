import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import {
  findReportById,
  findDownloadForReport,
  recordDownload,
  fillConsent,
  deleteDownload,
  createSignedDownloadUrl,
  writeEngineFile,
} from '@/lib/reports';
import { getTemplate } from '@/engine/templates';
import { buildDoc } from '@/engine/build';
import { renderDocxBuffer } from '@/engine/render-docx';
import type { Values } from '@/engine/types';
import type { StyleArg } from '@/engine/style';
import { LEGAL_NOTICE_VERSION } from '@/lib/legal';
import { consumeCredit, getCreditsSummary, NoCreditsError } from '@/lib/passes';

/** 저장된 입력값으로 워드 파일을 만든다 */
async function renderEngine(ai: { templateId: string; values: unknown; style: unknown }): Promise<Buffer | null> {
  const tpl = getTemplate(ai.templateId);
  if (!tpl) return null;
  return renderDocxBuffer(buildDoc(tpl, (ai.values ?? {}) as Values), { style: (ai.style ?? null) as StyleArg });
}

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });
    }

    const body = await req.json();
    const reportId = String(body.reportId || '');
    const guestId = String(body.guestId || '');
    if (!reportId || !guestId) {
      return NextResponse.json({ error: 'BAD_REQUEST' }, { status: 400 });
    }

    // 법적 조항을 직접 검토하고 쓰겠다는 동의 없이는 주지 않는다
    if (body.agreed !== true) {
      return NextResponse.json({ error: 'CONSENT_REQUIRED' }, { status: 400 });
    }

    // 다운로드는 로그인 계정에 과금하되, 대상 문서는 이 브라우저(게스트)의 것이어야 한다.
    const report = await findReportById(reportId);
    if (!report || report.guest_id !== guestId) {
      return NextResponse.json({ error: 'REPORT_NOT_FOUND' }, { status: 404 });
    }

    const existing = await findDownloadForReport(user.id, reportId);
    let creditsRemaining: number;

    if (existing) {
      await fillConsent(user.id, reportId, LEGAL_NOTICE_VERSION);
      const summary = await getCreditsSummary(user.id);
      creditsRemaining = summary.totalCredits;
    } else {
      const summary = await getCreditsSummary(user.id);
      if (summary.totalCredits < 1) {
        return NextResponse.json(
          { error: 'NO_CREDITS', creditsRemaining: 0 },
          { status: 409 }
        );
      }
      // 받는 기록을 먼저 남겨 이 버전을 고정한 뒤(자동 저장이 더는 못 덮어쓴다), 그 내용으로 파일을 만든다
      const downloadId = await recordDownload(user.id, reportId, LEGAL_NOTICE_VERSION);
      try {
        await writeEngineFile(reportId, renderEngine);
      } catch (e) {
        await deleteDownload(downloadId).catch(() => {});
        throw e;
      }
      try {
        const result = await consumeCredit(user.id, { downloadId });
        creditsRemaining = result.remainingTotal;
      } catch (e) {
        await deleteDownload(downloadId).catch(() => {});
        if (e instanceof NoCreditsError) {
          return NextResponse.json(
            { error: 'NO_CREDITS', creditsRemaining: 0 },
            { status: 409 }
          );
        }
        throw e;
      }
    }

    const signedUrl = await createSignedDownloadUrl(report.storage_path, 60);

    return NextResponse.json({
      ok: true,
      signedUrl,
      filename: report.filename,
      creditsRemaining,
      consumed: !existing,
    });
  } catch (error) {
    console.error('Download API error:', error);
    const message = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
