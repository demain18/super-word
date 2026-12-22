import type { Issue, TemplateDef, Values } from './types';
import { withDefaults } from './build';
import { isValidBizNo, isValidEmail, isValidPhone, parseDate, parseNumber } from './format';

/**
 * 공통 검증: 필수값, 형식(날짜, 금액, 숫자, 이메일, 전화, 사업자번호), 반복 행 필수 열.
 * 그다음 템플릿별 규칙(validate)을 붙인다. 숨겨진 필드(showIf=false)는 검사하지 않는다.
 */
export function validateDoc(tpl: TemplateDef, values: Values): Issue[] {
  const v = withDefaults(tpl, values);
  const issues: Issue[] = [];

  for (const f of tpl.fields) {
    if (f.showIf && !f.showIf(v)) continue;
    const raw = v[f.id];

    if (f.type === 'items') {
      const rows = Array.isArray(raw)
        ? raw.filter((r) => r && Object.values(r).some((x) => String(x ?? '').trim()))
        : [];
      if (f.required && rows.length === 0) {
        issues.push({ level: 'error', field: f.id, message: `${f.label}을(를) 1개 이상 입력하세요` });
      }
      rows.forEach((row, i) => {
        for (const col of f.columns ?? []) {
          const cell = String(row[col.id] ?? '').trim();
          if (col.required && !cell) {
            issues.push({ level: 'error', field: f.id, message: `${f.label} ${i + 1}행: ${col.label} 비어 있음` });
            continue;
          }
          if (!cell) continue;
          if ((col.type === 'money' || col.type === 'number') && !Number.isFinite(parseNumber(cell))) {
            issues.push({ level: 'error', field: f.id, message: `${f.label} ${i + 1}행: ${col.label}은(는) 숫자만` });
          } else if ((col.type === 'money' || col.type === 'number') && parseNumber(cell) < 0) {
            issues.push({ level: 'error', field: f.id, message: `${f.label} ${i + 1}행: ${col.label}은(는) 0 이상` });
          }
          if (col.type === 'date' && !parseDate(cell)) {
            issues.push({ level: 'error', field: f.id, message: `${f.label} ${i + 1}행: ${col.label} 날짜 형식 확인` });
          }
        }
      });
      continue;
    }

    const s = String(raw ?? '').trim();
    if (!s) {
      if (f.required) issues.push({ level: 'error', field: f.id, message: `${f.label}을(를) 입력하세요` });
      continue;
    }
    switch (f.type) {
      case 'date':
        if (!parseDate(s)) issues.push({ level: 'error', field: f.id, message: `${f.label} 날짜 형식을 확인하세요 (예: 2026-12-22)` });
        break;
      case 'money':
      case 'number': {
        const n = parseNumber(s);
        if (!Number.isFinite(n)) issues.push({ level: 'error', field: f.id, message: `${f.label}은(는) 숫자로 입력하세요` });
        else if (n < 0) issues.push({ level: 'error', field: f.id, message: `${f.label}은(는) 0 이상이어야 합니다` });
        break;
      }
      case 'email':
        if (!isValidEmail(s)) issues.push({ level: 'error', field: f.id, message: `${f.label} 형식을 확인하세요` });
        break;
      case 'phone':
        if (!isValidPhone(s)) issues.push({ level: 'warning', field: f.id, message: `${f.label} 번호 형식을 확인하세요` });
        break;
      case 'bizno':
        if (!isValidBizNo(s)) issues.push({ level: 'warning', field: f.id, message: `${f.label}가 맞는지 확인해 주세요. 체크섬이 맞지 않습니다` });
        break;
      case 'select':
        if (f.options && !f.options.some((o) => o.value === s)) {
          issues.push({ level: 'error', field: f.id, message: `${f.label} 값을 목록에서 고르세요` });
        }
        break;
    }
  }

  if (tpl.validate) issues.push(...tpl.validate(v));
  if (tpl.risk === 'high') {
    issues.push({
      level: 'info',
      message: '법적 효력이 있는 문서입니다. 서명 전에 관련 법령을 확인하고 전문가 검토를 받아 보세요.',
    });
  }
  return issues;
}

export function hasErrors(issues: Issue[]): boolean {
  return issues.some((i) => i.level === 'error');
}
