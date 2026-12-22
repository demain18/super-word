'use client';

import { useI18n } from '@/i18n/I18nProvider';
import { useState, useRef, useEffect } from 'react';
import styled from '@emotion/styled';
import { keyframes } from '@emotion/react';
import { theme } from '@/styles/theme';
import Button from '@/components/common/Button';
import Icon from '@/components/ui/Icon';
import { PanelTitle, PanelSubtitle, TextArea, ActionArea, BackLink } from '@/components/ui/form';
import { Message } from '@/types';

interface Step3Props {
  messages: Message[];
  onSendMessage: (message: string) => void;
  onBack: () => void;
  onDownload: () => void;
  isLoading: boolean;
}

const c = theme.colors;

const Container = styled.div`
  display: flex;
  flex-direction: column;
  height: 100%;
  gap: 16px;
`;

const ChatArea = styled.div`
  flex: 1;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px;
  background: ${c.backgroundLight};
  border: 1px solid ${c.divider};
  border-radius: 8px;
  min-height: 200px;
  max-height: 400px;
`;

const enter = keyframes`
  from { opacity: 0; transform: translateY(4px); }
  to { opacity: 1; transform: translateY(0); }
`;

// 꼬리 없는 상자형 메시지. 사용자는 오른쪽 연한 청록, 안내는 왼쪽 흰 상자
const Bubble = styled.div<{ $role: 'user' | 'assistant' }>`
  max-width: 88%;
  padding: 8px 12px;
  border-radius: 8px;
  font-size: 13px;
  line-height: 20px;
  white-space: pre-wrap;
  align-self: ${({ $role }) => ($role === 'user' ? 'flex-end' : 'flex-start')};
  background: ${({ $role }) => ($role === 'user' ? '#EDFDFF' : c.white)};
  border: 1px solid ${({ $role }) => ($role === 'user' ? '#A6E3EC' : c.borderGray)};
  color: ${c.textPrimary};
  animation: ${enter} 160ms ease-out both;
`;

const Sender = styled.div`
  font-size: 12px;
  line-height: 16px;
  color: ${c.textSecondary};
  margin-bottom: 2px;
`;

const spin = keyframes`
  to { transform: rotate(360deg); }
`;

const Working = styled.div`
  align-self: flex-start;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  font-size: 13px;
  color: ${c.textSecondary};
  &::before {
    content: '';
    width: 14px;
    height: 14px;
    border: 2px solid ${c.borderGray};
    border-top-color: ${c.accent};
    border-radius: 50%;
    animation: ${spin} 0.8s linear infinite;
  }
`;

const InputArea = styled.div`
  display: flex;
  gap: 8px;
  align-items: flex-end;
`;

const MessageInput = styled(TextArea)`
  flex: 1;
  min-height: 64px;
  max-height: 120px;
`;

export default function Step3ContentFill({
  messages,
  onSendMessage,
  onBack,
  onDownload,
  isLoading,
}: Step3Props) {
  const [input, setInput] = useState('');
  const chatRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (chatRef.current) {
      chatRef.current.scrollTop = chatRef.current.scrollHeight;
    }
  }, [messages, isLoading]);

  const { t } = useI18n();
  const L = t.legacy;
  const handleSend = () => {
    if (input.trim() && !isLoading) {
      onSendMessage(input.trim());
      setInput('');
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <Container>
      <div>
        <BackLink onClick={onBack} disabled={isLoading}>
          {L.back2}
        </BackLink>
        <PanelTitle>{L.writeTitle}</PanelTitle>
        <PanelSubtitle>{L.writeSub}</PanelSubtitle>
      </div>

      <ChatArea ref={chatRef} aria-live="polite">
        <Bubble $role="assistant">
          <Sender>SuperWord</Sender>
          {L.writeGreeting}
        </Bubble>
        {messages.map((msg, i) => (
          <Bubble key={i} $role={msg.role}>
            {msg.role === 'assistant' && <Sender>SuperWord</Sender>}
            {msg.content}
          </Bubble>
        ))}
        {isLoading && <Working>{L.working}</Working>}
      </ChatArea>

      <InputArea>
        <MessageInput
          aria-label={L.inputLabel}
          placeholder={L.inputPh}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          readOnly={isLoading}
        />
        <Button
          variant="normal"
          onClick={handleSend}
          disabled={!input.trim() || isLoading}
          aria-label={t.common.send}
        >
          <Icon name="send" size={14} />
          {t.common.send}
        </Button>
      </InputArea>

      <ActionArea>
        <Button variant="buy" fullWidth size="lg" onClick={onDownload} disabled={isLoading}>
          <Icon name="download" size={16} />
          {L.finish}
        </Button>
      </ActionArea>
    </Container>
  );
}
