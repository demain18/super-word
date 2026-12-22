'use client';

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
          양식 스타일
        </BackLink>
        <PanelTitle>내용 작성</PanelTitle>
        <PanelSubtitle>
          이름, 부서, 날짜, 주요 내용을 적으면 양식에 맞게 채워 드려요. 몇 번이든 고쳐 달라고 할 수
          있어요.
        </PanelSubtitle>
      </div>

      <ChatArea ref={chatRef} aria-live="polite">
        <Bubble $role="assistant">
          <Sender>SuperWord</Sender>
          양식에 들어갈 내용을 알려 주세요. 한 번에 다 적지 않아도 괜찮아요.
        </Bubble>
        {messages.map((msg, i) => (
          <Bubble key={i} $role={msg.role}>
            {msg.role === 'assistant' && <Sender>SuperWord</Sender>}
            {msg.content}
          </Bubble>
        ))}
        {isLoading && <Working>양식에 반영하는 중</Working>}
      </ChatArea>

      <InputArea>
        <MessageInput
          aria-label="내용 입력"
          placeholder="예: 김철수, 영업팀, 4월 15일 거래처 방문"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          readOnly={isLoading}
        />
        <Button
          variant="normal"
          onClick={handleSend}
          disabled={!input.trim() || isLoading}
          aria-label="보내기"
        >
          <Icon name="send" size={14} />
          보내기
        </Button>
      </InputArea>

      <ActionArea>
        <Button variant="buy" fullWidth size="lg" onClick={onDownload} disabled={isLoading}>
          <Icon name="download" size={16} />
          완료하고 다운로드
        </Button>
      </ActionArea>
    </Container>
  );
}
