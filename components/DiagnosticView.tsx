'use client';

import { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  LayoutDashboard,
} from 'lucide-react';
import type {
  AnsweredQuestion,
  Concept,
  ConfidenceLevel,
  InputMode,
  LanguageMode,
  QuizQuestion,
} from '@/lib/types';
import QuestionCard from './QuestionCard';
import MasteryStatus from './MasteryStatus';

interface DiagnosticViewProps {
  title: string;
  summary: string;
  concepts: Concept[];
  questions: QuizQuestion[];
  answers: Record<string, AnsweredQuestion>;
  freshFeedbackId: string | null;
  currentIndex: number;
  language: LanguageMode;
  sourceMode: InputMode;
  onIndexChange: (index: number) => void;
  onAnswer: (
    question: QuizQuestion,
    optionIndex: number,
    confidence: ConfidenceLevel
  ) => void;
  onFeedbackAnimationEnd: () => void;
  onGoToDashboard: () => void;
}

export default function DiagnosticView({
  title,
  summary,
  concepts,
  questions,
  answers,
  freshFeedbackId,
  currentIndex,
  language,
  sourceMode,
  onIndexChange,
  onAnswer,
  onFeedbackAnimationEnd,
  onGoToDashboard,
}: DiagnosticViewProps) {
  const [showConceptMap, setShowConceptMap] = useState(false);

  const currentQuestion = questions[currentIndex];
  const answeredCount = questions.filter((q) => answers[q.id] !== undefined).length;
  const totalCount = questions.length;
  const progressPct =
    totalCount > 0 ? Math.round((answeredCount / totalCount) * 100) : 0;
  const allAnswered = answeredCount === totalCount && totalCount > 0;

  const conceptMap = new Map(concepts.map((c) => [c.id, c]));
  const activeConcept = currentQuestion
    ? conceptMap.get(currentQuestion.conceptId)
    : undefined;
  const currentAnswer =
    currentQuestion && answers[currentQuestion.id] !== undefined
      ? answers[currentQuestion.id]
      : null;

  return (
    <div className="space-y-6">
      {/* Study Summary & Collapsible Concept Map */}
      <div className="rounded-[12px] border border-[#2E3332] bg-[#1C1F1F] p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <p className="text-sm font-medium text-[#A8B0AD]">
              Study summary · {concepts.length} key concepts extracted
            </p>
            <h2 className="mt-1 text-xl font-bold text-[#F2F2F2]">{title}</h2>
          </div>
          <button
            type="button"
            onClick={() => setShowConceptMap((prev) => !prev)}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#C9A0FF] hover:underline whitespace-nowrap shrink-0"
          >
            <span>
              {showConceptMap
                ? 'Hide concepts'
                : `View all ${concepts.length} concepts`}
            </span>
            {showConceptMap ? (
              <ChevronUp className="h-4 w-4" />
            ) : (
              <ChevronDown className="h-4 w-4" />
            )}
          </button>
        </div>

        <p className="mt-3 text-base leading-relaxed text-[#A8B0AD]">{summary}</p>

        {showConceptMap && (
          <div className="mt-5 divide-y divide-[#2E3332] border-t border-[#2E3332] pt-2">
            {concepts.map((concept, idx) => (
              <div
                key={concept.id}
                className="flex flex-wrap items-baseline justify-between gap-3 py-3 text-sm"
              >
                <div className="min-w-0 flex-1">
                  <span className="mr-2.5 font-semibold text-[#A8B0AD] tabular-nums">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <span className="font-semibold text-[#F2F2F2]">
                    {concept.title}
                  </span>
                  <p className="mt-1 pl-7 text-sm text-[#A8B0AD]">
                    {concept.shortExplanation}
                  </p>
                </div>
                <MasteryStatus
                  level={concept.mastery}
                  confidenceFlag={concept.confidenceFlag}
                />
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Diagnostic Progress Bar & Question Switcher */}
      <div className="rounded-[12px] border border-[#2E3332] bg-[#1C1F1F] p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 text-sm">
            <span className="font-semibold text-[#F2F2F2]">Quiz Progress</span>
            <span aria-hidden="true" className="text-[#2E3332]">
              ·
            </span>
            <span className="font-semibold text-[#C9A0FF] tabular-nums">
              {answeredCount} / {totalCount} answered ({progressPct}%)
            </span>
          </div>

          <div
            className="flex items-center gap-1.5"
            role="navigation"
            aria-label="Diagnostic questions"
          >
            {questions.map((q, idx) => {
              const isCurrent = idx === currentIndex;
              const ans = answers[q.id];
              const isDone = ans !== undefined;
              const isRight = isDone && ans.optionIndex === q.correctIndex;

              let btnStyle =
                'border-[#2E3332] bg-[#121414] text-[#A8B0AD] hover:border-[#B57BFF] hover:text-[#F2F2F2]';
              if (isCurrent) {
                btnStyle =
                  'border-[#B57BFF] bg-[#7C3AED] text-[#F2F2F2] font-bold';
              } else if (isDone) {
                btnStyle = isRight
                  ? 'border-[#1F6F43] bg-[#1F6F43]/25 text-[#6FCF97]'
                  : 'border-[#B11235] bg-[#B11235]/25 text-[#FF6B81]';
              }

              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => onIndexChange(idx)}
                  aria-label={`Question ${idx + 1}`}
                  className={`h-9 w-9 rounded-[8px] border text-sm font-semibold tabular-nums transition-colors ${btnStyle}`}
                >
                  {idx + 1}
                </button>
              );
            })}
          </div>
        </div>

        {/* Visual Progress Bar */}
        <div
          role="progressbar"
          aria-valuenow={progressPct}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Diagnostic quiz progress"
          className="mt-4 h-2.5 w-full overflow-hidden rounded-full bg-[#2E3332]"
        >
          <div
            className="h-full rounded-full bg-[#B57BFF] transition-all duration-200"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      {/* Active Diagnostic MCQ */}
      {currentQuestion && (
        <QuestionCard
          question={currentQuestion}
          conceptTitle={activeConcept?.title ?? 'Key Concept'}
          questionLabel={`Question ${currentIndex + 1} of ${questions.length}`}
          answer={currentAnswer}
          animateFeedback={freshFeedbackId === currentQuestion.id}
          language={language}
          sourceMode={sourceMode}
          onSubmitAnswer={(idx, confidence) =>
            onAnswer(currentQuestion, idx, confidence)
          }
          onFeedbackAnimationEnd={onFeedbackAnimationEnd}
        />
      )}

      {/* Navigation Footer */}
      <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
        <button
          type="button"
          disabled={currentIndex === 0}
          onClick={() => onIndexChange(currentIndex - 1)}
          className="ws-lift inline-flex items-center gap-2 rounded-[12px] border border-[#2E3332] bg-[#1C1F1F] px-5 py-3 text-sm font-semibold text-[#F2F2F2] hover:border-[#B57BFF] hover:text-[#C9A0FF] disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap shrink-0"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Previous</span>
        </button>

        <div className="flex items-center gap-3">
          {currentIndex < questions.length - 1 ? (
            <button
              type="button"
              onClick={() => onIndexChange(currentIndex + 1)}
              className="ws-lift inline-flex items-center gap-2 rounded-[12px] bg-[#1F6F43] px-5 py-3 text-sm font-semibold text-[#F2F2F2] hover:bg-[#268551] whitespace-nowrap shrink-0"
            >
              <span>Next Question</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onGoToDashboard}
              className="ws-lift inline-flex items-center gap-2 rounded-[12px] bg-[#1F6F43] px-5 py-3 text-sm font-semibold text-[#F2F2F2] hover:bg-[#268551] whitespace-nowrap shrink-0"
            >
              <LayoutDashboard className="h-4 w-4" />
              <span>
                {allAnswered
                  ? 'View Mastery Dashboard'
                  : 'Go to Mastery Dashboard'}
              </span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
