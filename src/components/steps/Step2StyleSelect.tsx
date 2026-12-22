'use client';

import { useState } from 'react';
import styled from '@emotion/styled';
import { theme } from '@/styles/theme';
import Card from '@/components/common/Card';
import Button from '@/components/common/Button';
import Icon from '@/components/ui/Icon';
import {
  PanelTitle,
  PanelSubtitle,
  Section,
  FieldLabel,
  FieldHint,
  TextInput,
  ActionArea,
  BackLink,
} from '@/components/ui/form';
import { STYLE_OPTIONS, StyleType } from '@/types';

interface Step2Props {
  onStyleSelect: (style: StyleType) => void;
  onCustomFeedback: (feedback: string) => void;
  onNext: () => void;
  onBack: () => void;
  onDownload: () => void;
  isLoading: boolean;
}

const Container = styled.div`
  display: flex;
  flex-direction: column;
  gap: 16px;
`;

const List = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
`;

const CardTitle = styled.div`
  font-size: 14px;
  line-height: 20px;
  font-weight: 700;
  color: ${theme.colors.textPrimary};
`;

const CardDesc = styled.div`
  font-size: 13px;
  line-height: 18px;
  color: ${theme.colors.textSecondary};
`;

const Row = styled.div`
  display: flex;
  gap: 8px;
  align-items: center;
`;

export default function Step2StyleSelect({
  onStyleSelect,
  onCustomFeedback,
  onNext,
  onBack,
  onDownload,
  isLoading,
}: Step2Props) {
  const [customFeedback, setCustomFeedback] = useState('');

  const handleCustomSubmit = () => {
    if (customFeedback.trim()) {
      onCustomFeedback(customFeedback.trim());
      setCustomFeedback('');
    }
  };

  return (
    <Container>
      <div>
        <BackLink onClick={onBack} disabled={isLoading}>
          양식 선택
        </BackLink>
        <PanelTitle>양식 스타일</PanelTitle>
        <PanelSubtitle>
          스타일을 누르면 양식에 바로 반영돼요. 같은 스타일을 다시 누르면 더 강하게 적용돼요.
        </PanelSubtitle>
      </div>

      <List>
        {STYLE_OPTIONS.map((style) => (
          <Card
            key={style.id}
            onClick={isLoading ? undefined : () => onStyleSelect(style.id)}
            hoverable={!isLoading}
          >
            <CardTitle>{style.label}</CardTitle>
            <CardDesc>{style.description}</CardDesc>
          </Card>
        ))}
      </List>

      <Section>
        <FieldLabel htmlFor="style-input">스타일 직접 지정</FieldLabel>
        <FieldHint>색, 글꼴, 분위기를 설명하세요. 예: 노랑과 주황 톤, 둥근 글꼴</FieldHint>
        <Row>
          <TextInput
            id="style-input"
            placeholder="원하는 스타일"
            value={customFeedback}
            onChange={(e) => setCustomFeedback(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleCustomSubmit();
              }
            }}
            readOnly={isLoading}
          />
          <Button
            variant="normal"
            onClick={handleCustomSubmit}
            disabled={!customFeedback.trim() || isLoading}
          >
            적용
          </Button>
        </Row>
      </Section>

      <ActionArea>
        <Button variant="primary" fullWidth size="lg" onClick={onNext} disabled={isLoading}>
          내용 작성으로 이동
        </Button>
        <Button variant="normal" fullWidth onClick={onDownload} disabled={isLoading}>
          <Icon name="download" size={14} />
          현재 양식 다운로드
        </Button>
      </ActionArea>
    </Container>
  );
}
