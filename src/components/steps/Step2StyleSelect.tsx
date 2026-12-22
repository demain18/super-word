'use client';

import { useI18n } from '@/i18n/I18nProvider';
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
  const { t } = useI18n();
  const L = t.legacy;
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
          {L.back1}
        </BackLink>
        <PanelTitle>{L.styleTitle}</PanelTitle>
        <PanelSubtitle>{L.styleSub}</PanelSubtitle>
      </div>

      <List>
        {STYLE_OPTIONS.map((style) => (
          <Card
            key={style.id}
            onClick={isLoading ? undefined : () => onStyleSelect(style.id)}
            hoverable={!isLoading}
          >
            <CardTitle>{L.styleOptions[style.id]?.[0] ?? style.label}</CardTitle>
            <CardDesc>{L.styleOptions[style.id]?.[1] ?? style.description}</CardDesc>
          </Card>
        ))}
      </List>

      <Section>
        <FieldLabel htmlFor="style-input">{L.customStyle}</FieldLabel>
        <FieldHint>{L.customStyleHint}</FieldHint>
        <Row>
          <TextInput
            id="style-input"
            placeholder={L.customStylePh}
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
            {L.apply}
          </Button>
        </Row>
      </Section>

      <ActionArea>
        <Button variant="primary" fullWidth size="lg" onClick={onNext} disabled={isLoading}>
          {L.toWrite}
        </Button>
        <Button variant="normal" fullWidth onClick={onDownload} disabled={isLoading}>
          <Icon name="download" size={14} />
          {L.downloadNow}
        </Button>
      </ActionArea>
    </Container>
  );
}
