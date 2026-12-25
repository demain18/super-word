'use client';

import { memo, useMemo } from 'react';
import styled from '@emotion/styled';
import { theme } from '@/styles/theme';
import Icon from '@/components/ui/Icon';
import { TextInput, TextArea } from '@/components/ui/form';
import { TextLink } from '@/components/ui/amz';
import type { FieldDef, Issue, ItemRow, TemplateDef, Values } from '@/engine/types';
import { withDefaults } from '@/engine/build';
import { useI18n } from '@/i18n/I18nProvider';

const c = theme.colors;

interface FieldFormProps {
  tpl: TemplateDef;
  values: Values;
  issues: Issue[];
  onChange: (id: string, value: string | ItemRow[]) => void;
  /** 입력칸에 초점이 가면 미리보기에서 그 칸을 강조할 때 쓴다 */
  onFocusField?: (id: string | null) => void;
}

const Group = styled.fieldset`
  border: none;
  margin: 0 0 22px;
  padding: 0;
  /* fieldset은 기본값이 내용 폭이라, 넓은 품목 표가 화면을 밀어낸다 */
  min-width: 0;
`;

const GroupTitle = styled.legend`
  width: 100%;
  padding: 0 0 6px;
  margin-bottom: 12px;
  border-bottom: 1px solid ${c.borderGray};
  font-size: 16px;
  line-height: 24px;
  font-weight: 700;
  color: ${c.textPrimary};
`;

const Grid = styled.div`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px 16px;
  @media (max-width: 720px) {
    grid-template-columns: minmax(0, 1fr);
  }
`;

const Field = styled.div<{ $wide: boolean }>`
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
  grid-column: ${({ $wide }) => ($wide ? '1 / -1' : 'auto')};
`;

const Label = styled.label`
  font-size: 13px;
  line-height: 19px;
  font-weight: 700;
  color: ${c.textPrimary};
  .req {
    color: ${c.price};
    font-weight: 700;
    margin-left: 2px;
  }
`;

const Msg = styled.div<{ $level: 'error' | 'warning' | 'info' }>`
  display: flex;
  align-items: flex-start;
  gap: 4px;
  font-size: 12px;
  line-height: 16px;
  color: ${({ $level }) => ($level === 'error' ? c.error : $level === 'warning' ? c.warning : c.textSecondary)};
  svg {
    flex: none;
    margin-top: 1px;
  }
`;

const Select = styled.select`
  height: 32px;
  padding: 0 32px 0 11px;
  border: 1px solid ${c.inputBorder};
  border-radius: 8px;
  background: #F0F2F2 url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%230F1111' stroke-width='2'><path d='m6 9 6 6 6-6'/></svg>") no-repeat right 10px center;
  appearance: none;
  font-size: 14px;
  color: ${c.textPrimary};
  cursor: pointer;
  box-shadow: 0 2px 5px 0 rgba(213, 217, 217, 0.5);
  &:hover {
    background-color: #E3E6E6;
  }
  &:focus {
    outline: none;
    border-color: ${c.accent};
    box-shadow: ${theme.shadows.focus};
  }
`;

const invalid = `border-color: ${c.error}; box-shadow: 0 0 0 3px rgba(193, 0, 21, 0.12);`;

const Input = styled(TextInput)<{ $invalid?: boolean }>`
  ${({ $invalid }) => ($invalid ? invalid : '')}
`;
const Area = styled(TextArea)<{ $invalid?: boolean }>`
  ${({ $invalid }) => ($invalid ? invalid : '')}
`;

/* ── 반복 행 편집 ──────────────────────────────── */

const TableWrap = styled.div`
  border: 1px solid ${c.borderGray};
  border-radius: 8px;
  overflow-x: auto;
`;

const Table = styled.table`
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
  th {
    padding: 6px 8px;
    background: ${c.offset};
    border-bottom: 1px solid ${c.borderGray};
    text-align: left;
    font-weight: 700;
    white-space: nowrap;
    color: ${c.textPrimary};
  }
  td {
    padding: 4px;
    border-bottom: 1px solid ${c.divider};
    vertical-align: middle;
  }
  tr:last-of-type td {
    border-bottom: none;
  }
  td input {
    height: 29px;
    min-width: 64px;
    font-size: 13px;
  }
  td.num {
    width: 32px;
    text-align: center;
    color: ${c.textSecondary};
    font-variant-numeric: tabular-nums;
  }
  td.act {
    width: 36px;
    text-align: center;
  }
`;

const IconBtn = styled.button`
  width: 28px;
  height: 28px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: none;
  border-radius: 50%;
  background: none;
  color: ${c.textSecondary};
  cursor: pointer;
  &:hover {
    background: ${c.offset};
    color: ${c.textPrimary};
  }
  &:focus-visible {
    outline: 2px solid #888C8C;
    outline-offset: 1px;
  }
`;

const ItemsFoot = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 8px 10px;
  background: ${c.backgroundLight};
  border-top: 1px solid ${c.borderGray};
  font-size: 13px;
`;

const isNumeric = (t: string) => t === 'money' || t === 'number';

function ItemsEditor({ field, rows, onChange, onFocus }: { field: FieldDef; rows: ItemRow[]; onChange: (rows: ItemRow[]) => void; onFocus?: () => void }) {
  const { t } = useI18n();
  const cols = field.columns ?? [];
  const shown = rows.length ? rows : [{}];
  const set = (i: number, key: string, val: string) => {
    const next = shown.map((r, j) => (j === i ? { ...r, [key]: val } : r));
    onChange(next);
  };
  const add = () => onChange([...shown, {}]);
  const remove = (i: number) => onChange(shown.filter((_, j) => j !== i));
  return (
    <TableWrap>
      <Table>
        <thead>
          <tr>
            <th aria-label={t.form.no} />
            {cols.map((col) => (
              <th key={col.id}>
                {col.label}
                {col.required && (
                  <span style={{ color: c.price, fontWeight: 700, marginLeft: 2 }} aria-label={t.form.required}>
                    *
                  </span>
                )}
              </th>
            ))}
            <th aria-label={t.form.remove} />
          </tr>
        </thead>
        <tbody>
          {shown.map((row, i) => (
            <tr key={i}>
              <td className="num">{i + 1}</td>
              {cols.map((col) => (
                <td key={col.id}>
                  <TextInput
                    value={row[col.id] ?? ''}
                    onChange={(e) => set(i, col.id, e.target.value)}
                    onFocus={onFocus}
                    inputMode={isNumeric(col.type) ? 'decimal' : undefined}
                    placeholder={col.type === 'date' ? 'YYYY-MM-DD' : undefined}
                    style={{ textAlign: isNumeric(col.type) ? 'right' : 'left' }}
                    aria-label={t.form.cell(field.label, i + 1, col.label)}
                  />
                </td>
              ))}
              <td className="act">
                <IconBtn type="button" onClick={() => remove(i)} aria-label={t.form.rowRemove(i + 1)} title={t.form.rowRemoveTitle}>
                  <Icon name="trash" size={14} />
                </IconBtn>
              </td>
            </tr>
          ))}
        </tbody>
      </Table>
      <ItemsFoot>
        <TextLink type="button" onClick={add}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <Icon name="plus" size={14} />
            {t.form.addRow}
          </span>
        </TextLink>
        <span style={{ color: c.textSecondary }}>{t.form.rowsFilled(rows.filter((r) => Object.values(r).some((v) => String(v ?? '').trim())).length)}</span>
      </ItemsFoot>
    </TableWrap>
  );
}

function FieldFormInner({ tpl, values, issues, onChange, onFocusField }: FieldFormProps) {
  const { t } = useI18n();
  const filled = useMemo(() => withDefaults(tpl, values), [tpl, values]);
  const defaultGroup = t.form.defaultGroup;
  const groups = useMemo(() => {
    const m = new Map<string, FieldDef[]>();
    for (const f of tpl.fields) {
      const g = f.group ?? defaultGroup;
      if (!m.has(g)) m.set(g, []);
      m.get(g)!.push(f);
    }
    return [...m.entries()];
  }, [tpl, defaultGroup]);
  const byField = useMemo(() => {
    const m = new Map<string, Issue[]>();
    for (const i of issues) if (i.field) m.set(i.field, [...(m.get(i.field) ?? []), i]);
    return m;
  }, [issues]);

  return (
    <div>
      {groups.map(([group, fields]) => (
        <Group key={group}>
          <GroupTitle>{group}</GroupTitle>
          <Grid>
            {fields.map((f) => {
              if (f.showIf && !f.showIf(filled)) return null;
              const id = `f-${f.id}`;
              const raw = filled[f.id];
              const str = typeof raw === 'string' ? raw : '';
              const msgs = byField.get(f.id) ?? [];
              const bad = msgs.some((m) => m.level === 'error');
              const wide = f.type === 'textarea' || f.type === 'items';
              const focus = () => onFocusField?.(f.id);
              return (
                <Field key={f.id} $wide={wide}>
                  <Label htmlFor={id}>
                    {f.label}
                    {f.required && (
                      <span className="req" aria-label={t.form.required}>
                        *
                      </span>
                    )}
                  </Label>
                  {f.type === 'items' ? (
                    <ItemsEditor field={f} rows={Array.isArray(raw) ? raw : []} onChange={(rows) => onChange(f.id, rows)} onFocus={focus} />
                  ) : f.type === 'textarea' ? (
                    <Area id={id} rows={3} value={str} placeholder={f.placeholder} $invalid={bad} onChange={(e) => onChange(f.id, e.target.value)} onFocus={focus} onBlur={() => onFocusField?.(null)} />
                  ) : f.type === 'select' ? (
                    <Select id={id} value={str} onChange={(e) => onChange(f.id, e.target.value)} onFocus={focus}>
                      {f.options?.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </Select>
                  ) : (
                    <Input
                      id={id}
                      type={f.type === 'email' ? 'email' : 'text'}
                      value={str}
                      placeholder={f.placeholder ?? (f.type === 'date' ? 'YYYY-MM-DD' : undefined)}
                      inputMode={f.type === 'money' || f.type === 'number' || f.type === 'bizno' || f.type === 'phone' ? 'numeric' : undefined}
                      $invalid={bad}
                      aria-invalid={bad || undefined}
                      onChange={(e) => onChange(f.id, e.target.value)}
                      onFocus={focus}
                      onBlur={() => onFocusField?.(null)}
                    />
                  )}
                  {f.hint && <Msg $level="info">{f.hint}</Msg>}
                  {msgs.map((m, i) => (
                    <Msg key={i} $level={m.level}>
                      <Icon name={m.level === 'info' ? 'info' : 'alert'} size={14} />
                      {m.message}
                    </Msg>
                  ))}
                </Field>
              );
            })}
          </Grid>
        </Group>
      ))}
    </div>
  );
}

export default memo(FieldFormInner);
