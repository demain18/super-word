'use client';

/**
 * 회사 정보: 한 번 저장하면 새로 여는 모든 문서의 우리 회사 칸과 로고, 직인에 들어간다.
 * 이 브라우저에만 저장한다(localStorage). 직인은 흰 바탕을 지워 문서 위에 자연스럽게 찍히게 한다.
 */
import { useEffect, useRef, useState } from 'react';
import styled from '@emotion/styled';
import { theme } from '@/styles/theme';
import Modal, { ModalBody, ModalFooter } from '@/components/ui/Modal';
import Button from '@/components/common/Button';
import { TextInput } from '@/components/ui/form';
import { EMPTY_COMPANY, MAX_IMAGE_CHARS, type CompanyProfile } from '@/engine/company';
import { useI18n } from '@/i18n/I18nProvider';

const c = theme.colors;
const STORE = 'sw_company';

export function loadCompany(): CompanyProfile | null {
  try {
    const raw = localStorage.getItem(STORE);
    if (!raw) return null;
    const co = { ...EMPTY_COMPANY, ...(JSON.parse(raw) as Partial<CompanyProfile>) };
    return co.name || co.logo || co.seal ? co : null;
  } catch {
    return null;
  }
}

function saveCompany(co: CompanyProfile | null) {
  try {
    if (co) localStorage.setItem(STORE, JSON.stringify(co));
    else localStorage.removeItem(STORE);
  } catch {
    /* 저장 공간이 없으면 이번 화면에서만 쓴다 */
  }
}

/** 그림 파일 → 크기를 줄인 png data URL. seal이면 흰 바탕을 투명하게 */
async function toPng(file: File, maxW: number, maxH: number, seal: boolean): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, bad) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = bad;
      i.src = url;
    });
    const k = Math.min(1, maxW / img.width, maxH / img.height);
    const w = Math.max(1, Math.round(img.width * k));
    const h = Math.max(1, Math.round(img.height * k));
    const cv = document.createElement('canvas');
    cv.width = w;
    cv.height = h;
    const g = cv.getContext('2d')!;
    g.drawImage(img, 0, 0, w, h);
    if (seal) {
      const d = g.getImageData(0, 0, w, h);
      for (let p = 0; p < d.data.length; p += 4) {
        const [r, gg, b] = [d.data[p], d.data[p + 1], d.data[p + 2]];
        const light = Math.min(r, gg, b);
        // 밝을수록 투명하게(가장자리는 부드럽게)
        if (light > 200) d.data[p + 3] = Math.round(d.data[p + 3] * Math.max(0, (255 - light) / 55));
      }
      g.putImageData(d, 0, 0);
    }
    return cv.toDataURL('image/png');
  } finally {
    URL.revokeObjectURL(url);
  }
}

const Grid = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px 16px;
  label {
    display: block;
    font-size: 13px;
    font-weight: 700;
    margin-bottom: 4px;
    color: ${c.textPrimary};
  }
  .wide {
    grid-column: 1 / -1;
  }
`;

const ClearRow = styled.div`
  display: flex;
  justify-content: flex-end;
  margin: -8px 0 8px;
  button {
    border: 0;
    background: none;
    padding: 0;
    font: inherit;
    font-size: 13px;
    color: ${c.textLink};
    cursor: pointer;
  }
  button:hover {
    text-decoration: underline;
  }
`;

const Lead = styled.p`
  margin: 0 0 16px;
  font-size: 13px;
  line-height: 20px;
  color: ${c.textSecondary};
`;

const Images = styled.div`
  display: grid;
  grid-template-columns: 1.6fr 1fr;
  gap: 16px;
  margin-top: 16px;
`;

const Drop = styled.div`
  strong {
    display: block;
    font-size: 13px;
    margin-bottom: 4px;
  }
  .box {
    display: grid;
    place-items: center;
    height: 88px;
    border: 1px dashed ${c.borderGray};
    border-radius: 8px;
    background: #FAFAFA;
    overflow: hidden;
  }
  img {
    max-width: 90%;
    max-height: 72px;
    object-fit: contain;
  }
  .empty {
    font-size: 12px;
    color: ${c.textSecondary};
  }
  .row {
    display: flex;
    gap: 12px;
    margin-top: 6px;
    font-size: 12px;
  }
  button {
    border: 0;
    background: none;
    padding: 0;
    font: inherit;
    color: ${c.textLink};
    cursor: pointer;
  }
  button:hover {
    text-decoration: underline;
  }
`;

const ResetAsk = styled.div`
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px 12px;
  button {
    border: 0;
    background: none;
    padding: 0;
    font: inherit;
    color: ${c.textLink};
    cursor: pointer;
  }
  button:hover {
    text-decoration: underline;
  }
  .danger {
    color: #B12704;
    font-weight: 700;
  }
`;

const FIELDS: Array<[keyof CompanyProfile, boolean]> = [
  ['name', false],
  ['ceo', false],
  ['bizNo', false],
  ['tel', false],
  ['addr', true],
  ['email', true],
];

export default function CompanyDialog({ open, onClose, onSave }: { open: boolean; onClose: () => void; onSave: (co: CompanyProfile | null) => void }) {
  const { t } = useI18n();
  const ct = t.company;
  const [co, setCo] = useState<CompanyProfile>(EMPTY_COMPANY);
  const [err, setErr] = useState('');
  const [saved, setSaved] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const logoRef = useRef<HTMLInputElement>(null);
  const sealRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    // 열 때마다 저장된 값을 다시 읽는다(외부 저장소와 맞추는 용도)
    const stored = loadCompany();
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCo(stored ?? EMPTY_COMPANY);
    setSaved(!!stored);
    setConfirmReset(false);
    setErr('');
  }, [open]);

  const pick = async (file: File | undefined, kind: 'logo' | 'seal') => {
    if (!file) return;
    try {
      const data = kind === 'logo' ? await toPng(file, 480, 160, false) : await toPng(file, 240, 240, true);
      if (data.length > MAX_IMAGE_CHARS) {
        setErr(ct.tooBig);
        return;
      }
      setErr('');
      setCo((p) => ({ ...p, [kind]: data }));
    } catch {
      setErr(ct.badImage);
    }
  };

  const hasAny = Object.values(co).some((v) => typeof v === 'string' && v.trim() !== '');

  const reset = () => {
    saveCompany(null);
    setCo(EMPTY_COMPANY);
    onSave(null);
    onClose();
  };

  const save = () => {
    const clean = Object.fromEntries(Object.entries(co).map(([k, v]) => [k, typeof v === 'string' ? v.trim() : v])) as unknown as CompanyProfile;
    const empty = !clean.name && !clean.logo && !clean.seal;
    saveCompany(empty ? null : clean);
    onSave(empty ? null : clean);
    onClose();
  };

  return (
    <Modal open={open} title={ct.title} onClose={onClose} width={560}>
      <ModalBody>
        <Lead>{ct.lead}</Lead>
        {hasAny && (
          <ClearRow>
            <button type="button" onClick={() => { setCo(EMPTY_COMPANY); setErr(''); }}>
              {ct.clearAll}
            </button>
          </ClearRow>
        )}
        <Grid>
          {FIELDS.map(([key, wide]) => (
            <div key={key} className={wide ? 'wide' : undefined}>
              <label htmlFor={`co-${key}`}>{ct.fields[key as keyof typeof ct.fields]}</label>
              <TextInput
                id={`co-${key}`}
                value={String(co[key] ?? '')}
                placeholder={ct.placeholders[key as keyof typeof ct.placeholders]}
                onChange={(e) => setCo((p) => ({ ...p, [key]: e.target.value }))}
              />
            </div>
          ))}
        </Grid>
        <Images>
          {(['logo', 'seal'] as const).map((kind) => (
            <Drop key={kind}>
              <strong>{kind === 'logo' ? ct.logo : ct.seal}</strong>
              <div className="box">
                {/* data URL 미리보기라 next/image 최적화가 필요 없다 */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {co[kind] ? <img src={co[kind]} alt="" /> : <span className="empty">{kind === 'logo' ? ct.logoHint : ct.sealHint}</span>}
              </div>
              <div className="row">
                <button type="button" onClick={() => (kind === 'logo' ? logoRef : sealRef).current?.click()}>
                  {co[kind] ? ct.change : ct.upload}
                </button>
                {co[kind] && (
                  <button type="button" onClick={() => setCo((p) => ({ ...p, [kind]: undefined }))}>
                    {ct.remove}
                  </button>
                )}
              </div>
              <input
                ref={kind === 'logo' ? logoRef : sealRef}
                type="file"
                accept="image/png,image/jpeg"
                hidden
                onChange={(e) => {
                  void pick(e.target.files?.[0], kind);
                  e.target.value = '';
                }}
              />
            </Drop>
          ))}
        </Images>
        {err && <p style={{ margin: '12px 0 0', fontSize: 13, color: '#B12704' }}>{err}</p>}
      </ModalBody>
      <ModalFooter>
        {confirmReset ? (
          <ResetAsk>
            <span>{ct.resetAsk}</span>
            <button type="button" className="danger" onClick={reset}>
              {ct.resetYes}
            </button>
            <button type="button" onClick={() => setConfirmReset(false)}>
              {ct.resetNo}
            </button>
          </ResetAsk>
        ) : (
          <ResetAsk>
            <span>{ct.local}</span>
            {saved && (
              <button type="button" onClick={() => setConfirmReset(true)}>
                {ct.reset}
              </button>
            )}
          </ResetAsk>
        )}
        <Button variant="primary" onClick={save} disabled={confirmReset}>
          {ct.save}
        </Button>
      </ModalFooter>
    </Modal>
  );
}
