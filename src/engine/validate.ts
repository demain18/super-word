import type { Issue, TemplateDef, Values } from './types';
import { withDefaults } from './build';
import { isValidBizNo, isValidEmail, isValidPhone, parseDate, parseNumber } from './format';
import { localePack } from './locale';

/**
 * 빈칸은 막지 않는다. 양식이라 비운 채 받아 손으로 쓸 수 있다. 주요 칸이 비면 empty로만 알린다.
 * 공통 검증: 형식(날짜, 금액, 숫자, 이메일, 전화, 사업자번호).
 * 그다음 템플릿별 규칙(validate)을 붙인다. 숨겨진 필드(showIf=false)는 검사하지 않는다.
 */
export function validateDoc(tpl: TemplateDef, values: Values): Issue[] {
  const v = withDefaults(tpl, values);
  const M = localePack(tpl.locale).msg;
  const issues: Issue[] = [];

  for (const f of tpl.fields) {
    if (f.showIf && !f.showIf(v)) continue;
    const raw = v[f.id];

    if (f.type === 'items') {
      const rows = Array.isArray(raw)
        ? raw.filter((r) => r && Object.values(r).some((x) => String(x ?? '').trim()))
        : [];
      if (f.required && rows.length === 0) {
        issues.push({ level: 'empty', field: f.id, message: M.requiredItems(f.label) });
      }
      rows.forEach((row, i) => {
        for (const col of f.columns ?? []) {
          const cell = String(row[col.id] ?? '').trim();
          if (col.required && !cell) {
            issues.push({ level: 'empty', field: f.id, message: M.cellEmpty(f.label, i + 1, col.label) });
            continue;
          }
          if (!cell) continue;
          if ((col.type === 'money' || col.type === 'number') && !Number.isFinite(parseNumber(cell))) {
            issues.push({ level: 'error', field: f.id, message: M.cellNumber(f.label, i + 1, col.label) });
          } else if ((col.type === 'money' || col.type === 'number') && parseNumber(cell) < 0) {
            issues.push({ level: 'error', field: f.id, message: M.cellNonNegative(f.label, i + 1, col.label) });
          }
          if (col.type === 'date' && !parseDate(cell)) {
            issues.push({ level: 'error', field: f.id, message: M.cellDate(f.label, i + 1, col.label) });
          }
        }
      });
      continue;
    }

    const s = String(raw ?? '').trim();
    if (!s) {
      if (f.required) issues.push({ level: 'empty', field: f.id, message: M.required(f.label) });
      continue;
    }
    switch (f.type) {
      case 'date':
        if (!parseDate(s)) issues.push({ level: 'error', field: f.id, message: M.date(f.label) });
        break;
      case 'money':
      case 'number': {
        const n = parseNumber(s);
        if (!Number.isFinite(n)) issues.push({ level: 'error', field: f.id, message: M.number(f.label) });
        else if (n < 0) issues.push({ level: 'error', field: f.id, message: M.nonNegative(f.label) });
        break;
      }
      case 'email':
        if (!isValidEmail(s)) issues.push({ level: 'error', field: f.id, message: M.email(f.label) });
        break;
      case 'phone':
        if (!isValidPhone(s)) issues.push({ level: 'warning', field: f.id, message: M.phone(f.label) });
        break;
      case 'bizno':
        if (!isValidBizNo(s)) issues.push({ level: 'warning', field: f.id, message: M.bizno(f.label) });
        break;
      case 'select':
        if (f.options && !f.options.some((o) => o.value === s)) {
          issues.push({ level: 'error', field: f.id, message: M.select(f.label) });
        }
        break;
    }
  }

  if (tpl.validate) {
    // 고른 조건에 필요한 칸이라도 비어 있으면 안내만 한다
    const vacant = (id?: string) => !!id && (Array.isArray(v[id]) ? !v[id].length : !String(v[id] ?? '').trim());
    issues.push(...tpl.validate(v).map((i): Issue => (i.level === 'error' && vacant(i.field) ? { ...i, level: 'warning' } : i)));
  }
  if (tpl.risk === 'high') {
    issues.push({
      level: 'info',
      message: M.legalReview,
    });
  }
  return issues;
}

export function hasErrors(issues: Issue[]): boolean {
  return issues.some((i) => i.level === 'error');
}
