import React, { useState } from 'react';
import { View } from 'react-native';

import { spacing } from '../config/theme';
import { useFlowState, useVerificationConfig, useVerificationStore } from '../components/runtime';
import { UiButton } from '../components/UiButton';
import { currencyKeyFor, otherKeyFor, validateQuestionnaire } from '../config/questionnaire';
import { QuestionnaireFieldView } from './QuestionnaireField';
import type { QuestionnaireAnswerValue } from '../types/workflow';
import { useText } from '../i18n/useText';
import { useFlowLanguage } from '../i18n/useFlowLanguage';

// ---------------------------------------------------------------------------
// Extra-info questionnaire — compliance declarations asked after capture and
// just before submission.
//
// Questions come from the workflow; answers ride the /verify submission and are
// re-validated server-side against the PUBLISHED definition, so what happens
// here is purely about telling the user before they spend a round trip.
//
// The step's title/description live in the sheet header (VerificationFlow reads them),
// matching every other step.
// ---------------------------------------------------------------------------

export function QuestionnaireStep(): React.ReactElement {
  const config = useVerificationConfig();
  const t = useText();
  const { code: language } = useFlowLanguage();
  const store = useVerificationStore();
  const answers = useFlowState((s) => s.questionnaireAnswers);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const fields = config.questionnaire?.fields ?? [];

  const setAnswer = (key: string, value: QuestionnaireAnswerValue | undefined): void => {
    store.getState().setQuestionnaireAnswer(key, value);
    // Clear this field's error as soon as it is touched — leaving it up while
    // the user is fixing it reads as though the fix didn't take.
    setErrors((prev) => (prev[key] ? { ...prev, [key]: '' } : prev));
  };

  const handleContinue = (): void => {
    const nextErrors = validateQuestionnaire(fields, answers, t, language);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;
    store.getState().nextStep();
  };

  return (
    <View>
      {fields.map((field) => (
        <QuestionnaireFieldView
          key={field.key}
          field={field}
          value={answers[field.key]}
          currencyValue={answers[currencyKeyFor(field)] as string | undefined}
          detailValue={answers[otherKeyFor(field)] as string | undefined}
          error={errors[field.key] || undefined}
          onChange={(value) => setAnswer(field.key, value)}
          onCurrencyChange={(currency) => setAnswer(currencyKeyFor(field), currency)}
          onDetailChange={(detail) => setAnswer(otherKeyFor(field), detail)}
        />
      ))}

      <View style={{ height: spacing.sm }} />
      <UiButton label={t('common.continue')} onPress={handleContinue} />
    </View>
  );
}
