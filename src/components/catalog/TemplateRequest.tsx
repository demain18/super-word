'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import styled from '@emotion/styled';
import { theme } from '@/styles/theme';
import Button from '@/components/common/Button';
import Icon from '@/components/ui/Icon';
import Modal, { ModalBody } from '@/components/ui/Modal';
import { TextArea } from '@/components/ui/form';
import { useI18n } from '@/i18n/I18nProvider';
import type { Country } from '@/engine/regions';

const c = theme.colors;

/* 옆의 회색 버튼들보다 살짝만 눈에 띄게: 옅은 청록 바탕과 테두리 */
const OpenWrap = styled.div`
  > button {
    background: #EDF7F9;
    border-color: ${c.accent};
    color: #00606E;
    font-weight: 700;
  }
  > button:hover:not(:disabled) {
    background: #DCF0F4;
    border-color: ${c.accent};
  }
`;

const Form = styled.form`
  p {
    margin: 0 0 12px;
    font-size: 13px;
    line-height: 20px;
    color: ${c.textSecondary};
  }
  p[role] {
    margin: 8px 0 0;
  }
  .ok {
    color: ${c.success};
  }
  .bad {
    color: ${c.error};
  }
`;

/** 추가됐으면 하는 양식 요청: 버튼을 누르면 모달에서 적어 보낸다 */
export default function TemplateRequest({ country }: { country: Country }) {
  const { t, lang } = useI18n();
  const r = t.catalog.request;
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [state, setState] = useState<'idle' | 'busy' | 'done' | 'error'>('idle');
  const close = useCallback(() => {
    setOpen(false);
    setState((s) => (s === 'busy' ? s : 'idle'));
  }, []);

  // 보내고 나면 고맙다는 말을 잠깐 보여 주고 알아서 닫는다. 그 사이 다시 쓰기 시작하면 닫지 않는다
  useEffect(() => {
    if (state !== 'done') return;
    const id = setTimeout(close, 1200);
    return () => clearTimeout(id);
  }, [state, close]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim() || state === 'busy') return;
    setState('busy');
    try {
      const res = await fetch('/api/template-requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, country, lang }),
      });
      if (!res.ok) throw new Error();
      setText('');
      setState('done');
    } catch {
      setState('error');
    }
  };

  return (
    <>
      <OpenWrap>
        <Button type="button" variant="normal" size="sm" fullWidth onClick={() => setOpen(true)}>
          <Icon name="plus" size={14} />
          {r.open}
        </Button>
      </OpenWrap>
      <Modal open={open} title={r.title} onClose={close}>
        <ModalBody>
          <Form onSubmit={submit}>
            <p>{r.note}</p>
            <TextArea
              autoFocus
              rows={4}
              maxLength={500}
              value={text}
              placeholder={r.placeholder}
              aria-label={r.label}
              onChange={(e) => {
                setText(e.target.value);
                if (state !== 'busy') setState('idle');
              }}
            />
            <div style={{ marginTop: 12 }}>
              <Button type="submit" variant="primary" fullWidth disabled={!text.trim() || state === 'busy'}>
                {r.button}
              </Button>
            </div>
            {state === 'done' && <p role="status" className="ok">{r.done}</p>}
            {state === 'error' && <p role="alert" className="bad">{r.error}</p>}
          </Form>
        </ModalBody>
      </Modal>
    </>
  );
}
