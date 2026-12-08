'use client';

import { useState } from 'react';
import {
  AlertTriangle,
  BookMarked,
  Check,
  HelpCircle,
  Info,
  X,
} from 'lucide-react';
import type {
  AnsweredQuestion,
  ConfidenceLevel,
  InputMode,
  LanguageMode,
  QuizQuestion,
} from '@/lib/types';

interface QuestionCardProps {
  question: QuizQuestion;
  conceptTitle: string;
  questionLabel: string;
  answer: AnsweredQuestion | null;
  animateFeedback?: boolean;
  language: LanguageMode;
  sourceMode: InputMode;
  onSubmitAnswer: (optionIndex: number, confidence: ConfidenceLevel) => void;
  onFeedbackAnimationEnd?: () => void;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

const CONFIDENCE_OPTIONS: Array<{
  id: ConfidenceLevel;
  label: string;
}> = [
  { id: 'sure', label: 'Sure' },
  { id: 'unsure', label: 'Unsure' },
  { id: 'guessing', label: 'Guessing' },
];

export default function QuestionCard({
  question,
  conceptTitle,
  questionLabel,
  answer,
  animateFeedback = false,
  language,
  sourceMode,
  onSubmitAnswer,
  onFeedbackAnimationEnd,
}: QuestionCardProps) {
  const [pendingSelection, setPendingSelection] = useState<{
    questionId: string;
    optionIndex: number;
  } | null>(null);

  const isAnswered = answer !== null;
  const selectedIndex = isAnswered ? answer.optionIndex : null;
  const activePendingIndex =
    !isAnswered && pendingSelection?.questionId === question.id
      ? pendingSelection.optionIndex
      : null;

  const isCorrect = isAnswered && selectedIndex === question.correctIndex;
  const isMisconception =
    isAnswered && !isCorrect && answer.confidence === 'sure';
  const isLuckyGuess =
    isAnswered && isCorrect && answer.confidence === 'guessing';

  const hasNotes = sourceMode === 'notes' || sourceMode === 'pdf';
  const explanation =
    language === 'hinglish'
      ? question.explanationHinglish
      : question.explanationEn;

  const feedbackAnimClass = animateFeedback
    ? isCorrect
      ? 'ws-correct-glow'
      : 'ws-wrong-shake'
    : '';

  return (
    <div
      key={question.id}
      className="ws-quiz-enter rounded-[12px] border border-[#2E3332] bg-[#1C1F1F] p-6 md:p-8"
    >
      {/* Metadata Header */}
      <div className="mb-3 flex flex-wrap items-center gap-2.5 text-sm text-[#A8B0AD]">
        <span className="font-semibold text-[#C9A0FF] tabular-nums">
          {questionLabel}
        </span>
        <span aria-hidden="true">·</span>
        <span className="font-semibold text-[#F2F2F2]">{conceptTitle}</span>
      </div>

      {/* Question Prompt */}
      <h3 className="text-xl md:text-2xl font-bold leading-snug text-[#F2F2F2]">
        {question.prompt}
      </h3>

      {/* Large Readable Option Buttons */}
      <div
        className="mt-6 space-y-3"
        role="radiogroup"
        aria-label={question.prompt}
      >
        {question.options.map((option, idx) => {
          const isChosen = selectedIndex === idx;
          const isPending = activePendingIndex === idx;
          const isRightOption = idx === question.correctIndex;

          let optionStyle =
            'border-[#2E3332] bg-[#121414] text-[#F2F2F2] hover:border-[#B57BFF] hover:bg-[#191622]';

          if (isAnswered) {
            if (isRightOption) {
              optionStyle =
                'border-[#1F6F43] bg-[#1F6F43]/25 text-[#F2F2F2] font-semibold';
            } else if (isChosen && !isRightOption) {
              optionStyle =
                'border-[#B11235] bg-[#B11235]/25 text-[#F2F2F2] font-semibold';
            } else {
              optionStyle =
                'border-[#2E3332] bg-[#121414]/60 text-[#A8B0AD]';
            }
          } else if (isPending) {
            optionStyle =
              'border-[#B57BFF] bg-[#B57BFF]/15 text-[#F2F2F2] font-semibold';
          }

          return (
            <button
              key={idx}
              type="button"
              disabled={isAnswered}
              onClick={() =>
                setPendingSelection({ questionId: question.id, optionIndex: idx })
              }
              className={`ws-lift flex w-full items-start gap-4 rounded-[12px] border px-5 py-4 text-left text-base leading-relaxed min-h-[58px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B57BFF] ${optionStyle} ${
                isAnswered ? 'cursor-default' : 'cursor-pointer'
              }`}
            >
              <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] border border-[#2E3332] bg-[#1C1F1F] text-sm font-bold text-[#F2F2F2]">
                {OPTION_LETTERS[idx]}
              </span>
              <span className="flex-1 pt-0.5">{option}</span>
              {isAnswered && isRightOption && (
                <span className="mt-0.5 inline-flex items-center gap-1 text-sm font-semibold text-[#6FCF97] shrink-0">
                  <Check className="h-4 w-4" aria-hidden="true" />
                  <span>Correct</span>
                </span>
              )}
              {isAnswered && isChosen && !isRightOption && (
                <span className="mt-0.5 inline-flex items-center gap-1 text-sm font-semibold text-[#FF6B81] shrink-0">
                  <X className="h-4 w-4" aria-hidden="true" />
                  <span>Wrong</span>
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Confidence Check Step (Before Revealing Answer) */}
      {!isAnswered && activePendingIndex !== null && (
        <div className="ws-quiz-enter mt-6 rounded-[12px] border border-[#B57BFF]/45 bg-[#121414] p-5">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-base font-semibold text-[#F2F2F2]">
                {language === 'hinglish'
                  ? `Option ${OPTION_LETTERS[activePendingIndex]} check karne se pehle: kitne confident ho?`
                  : `Before revealing option ${OPTION_LETTERS[activePendingIndex]}: how confident are you?`}
              </p>
              <p className="mt-1 text-sm text-[#A8B0AD]">
                {language === 'hinglish'
                  ? 'Sure, Unsure ya Guessing chuno — answer turant reveal hoga.'
                  : 'Pick Sure, Unsure, or Guessing to reveal the answer.'}
              </p>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              {CONFIDENCE_OPTIONS.map((conf) => (
                <button
                  key={conf.id}
                  type="button"
                  onClick={() => {
                    onSubmitAnswer(activePendingIndex, conf.id);
                    setPendingSelection(null);
                  }}
                  className="ws-lift rounded-[12px] border border-[#B57BFF]/45 bg-[#1C1F1F] px-4 py-2.5 text-sm font-semibold text-[#F2F2F2] hover:border-[#B57BFF] hover:bg-[#7C3AED] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B57BFF]"
                >
                  {conf.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Feedback Card: Coloured Left Border + One-Time Correct Glow / Wrong Shake */}
      {isAnswered && (
        <div
          onAnimationEnd={onFeedbackAnimationEnd}
          className={`mt-6 rounded-[12px] border border-[#2E3332] border-l-4 bg-[#121414] p-5 md:p-6 ${
            isCorrect ? 'border-l-[#1F6F43]' : 'border-l-[#B11235]'
          } ${feedbackAnimClass}`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-base font-bold">
              {isCorrect ? (
                <>
                  <Check
                    className="h-5 w-5 text-[#6FCF97]"
                    aria-hidden="true"
                  />
                  <span className="text-[#6FCF97]">
                    {language === 'hinglish'
                      ? 'Correct — Sahi jawab'
                      : 'Correct'}
                  </span>
                </>
              ) : (
                <>
                  <X className="h-5 w-5 text-[#FF6B81]" aria-hidden="true" />
                  <span className="text-[#FF6B81]">
                    {language === 'hinglish'
                      ? `Wrong — Sahi option ${OPTION_LETTERS[question.correctIndex]} hai`
                      : `Wrong — Correct option is ${OPTION_LETTERS[question.correctIndex]}`}
                  </span>
                </>
              )}
            </div>

            <span className="text-sm font-medium text-[#A8B0AD] capitalize">
              Confidence: {answer.confidence}
            </span>
          </div>

          {isMisconception && (
            <div className="mt-3 flex items-start gap-2.5 rounded-[10px] border border-[#B11235] bg-[#B11235]/15 px-4 py-3 text-sm text-[#FF6B81]">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#FF6B81]" />
              <span>
                <strong className="font-semibold text-[#F2F2F2]">
                  Misconception (Wrong + Sure):
                </strong>{' '}
                Flagged as highest priority to fix on your Dashboard.
              </span>
            </div>
          )}

          {isLuckyGuess && (
            <div className="mt-3 flex items-start gap-2.5 rounded-[10px] border border-[#2E3332] bg-[#1C1F1F] px-4 py-3 text-sm text-[#A8B0AD]">
              <HelpCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#A8B0AD]" />
              <span>
                <strong className="font-semibold text-[#F2F2F2]">
                  Right + Guessing:
                </strong>{' '}
                Not counted as Strong yet—prioritized for re-testing.
              </span>
            </div>
          )}

          <p className="mt-3.5 text-base leading-relaxed text-[#F2F2F2]">
            {explanation}
          </p>

          <div className="mt-4 rounded-[10px] border border-[#2E3332] bg-[#1C1F1F] px-4 py-3.5 text-sm leading-relaxed text-[#A8B0AD]">
            {hasNotes && question.isInNotes && question.supportingQuote ? (
              <div>
                <div className="mb-1 flex items-center gap-2 font-semibold text-[#6FCF97]">
                  <BookMarked className="h-4 w-4" />
                  <span>Supporting line from your notes</span>
                </div>
                <p className="italic text-[#F2F2F2]">
                  &ldquo;{question.supportingQuote}&rdquo;
                </p>
              </div>
            ) : hasNotes ? (
              <div className="flex items-start gap-2.5">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#A8B0AD]" />
                <span>
                  <strong className="font-semibold text-[#F2F2F2]">
                    Not explicitly in your notes:
                  </strong>{' '}
                  This explanation draws on general subject knowledge because
                  the supporting line was not in your uploaded notes.
                </span>
              </div>
            ) : (
              <div className="flex items-start gap-2.5">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#A8B0AD]" />
                <span>
                  <strong className="font-semibold text-[#F2F2F2]">
                    Topic mode · General knowledge:
                  </strong>{' '}
                  No notes were provided, so this explanation uses standard
                  subject knowledge.
                </span>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
