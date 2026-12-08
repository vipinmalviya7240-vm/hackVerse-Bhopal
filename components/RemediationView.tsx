'use client';

import {
  AlertCircle,
  ArrowLeft,
  Lightbulb,
  RefreshCw,
} from 'lucide-react';
import { sortConceptsForRetesting } from '@/lib/mastery';
import type {
  AnsweredQuestion,
  Concept,
  ConfidenceLevel,
  InputMode,
  LanguageMode,
  QuizQuestion,
  RemediationPack,
} from '@/lib/types';
import MasteryStatus from './MasteryStatus';
import QuestionCard from './QuestionCard';
import ThinkingDots from './ThinkingDots';

interface RemediationViewProps {
  concepts: Concept[];
  activeConceptId: string | null;
  pack: RemediationPack | null;
  answers: Record<string, AnsweredQuestion>;
  freshFeedbackId: string | null;
  isLoading: boolean;
  errorMessage: string | null;
  language: LanguageMode;
  sourceMode: InputMode;
  onSelectConcept: (conceptId: string) => void;
  onRegeneratePack: (conceptId: string) => void;
  onAnswer: (
    question: QuizQuestion,
    optionIndex: number,
    confidence: ConfidenceLevel
  ) => void;
  onFeedbackAnimationEnd: () => void;
  onBackToDashboard: () => void;
}

export default function RemediationView({
  concepts,
  activeConceptId,
  pack,
  answers,
  freshFeedbackId,
  isLoading,
  errorMessage,
  language,
  sourceMode,
  onSelectConcept,
  onRegeneratePack,
  onAnswer,
  onFeedbackAnimationEnd,
  onBackToDashboard,
}: RemediationViewProps) {
  const orderedConcepts = sortConceptsForRetesting(concepts);
  const activeConcept =
    concepts.find((c) => c.id === activeConceptId) ?? orderedConcepts[0] ?? null;

  const simpleExplanation = pack
    ? language === 'hinglish'
      ? pack.simpleExplanationHinglish
      : pack.simpleExplanationEn
    : '';

  const everydayExample = pack
    ? language === 'hinglish'
      ? pack.everydayExampleHinglish
      : pack.everydayExampleEn
    : '';

  return (
    <div className="space-y-6">
      {/* Header & Priority Concept Selector */}
      <div className="rounded-[12px] border border-[#2E3332] bg-[#1C1F1F] p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBackToDashboard}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#A8B0AD] hover:text-[#F2F2F2]"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Dashboard</span>
          </button>

          {activeConcept && (
            <div className="flex items-center gap-2.5 text-sm text-[#A8B0AD]">
              <span>Status:</span>
              <MasteryStatus
                level={activeConcept.mastery}
                confidenceFlag={activeConcept.confidenceFlag}
              />
            </div>
          )}
        </div>

        <h2 className="mt-3 text-2xl font-bold text-[#F2F2F2]">
          Fix my weak spots
        </h2>
        <p className="mt-1 text-sm text-[#A8B0AD]">
          Ordered by priority (Misconceptions first, then Weak, then Guessed).
          Answer 2 new questions confidently to upgrade mastery to Strong.
        </p>

        {/* Concept Selector Buttons */}
        <div className="mt-4 flex flex-wrap gap-2">
          {orderedConcepts.map((c) => {
            const isSelected = activeConcept?.id === c.id;
            const statusTag =
              c.confidenceFlag === 'misconception'
                ? 'misconception'
                : c.confidenceFlag === 'lucky_guess'
                  ? 'guessed'
                  : c.mastery === 'unassessed'
                    ? 'new'
                    : c.mastery;

            return (
              <button
                key={c.id}
                type="button"
                onClick={() => onSelectConcept(c.id)}
                className={`inline-flex items-center gap-2 rounded-[10px] border px-3.5 py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                  isSelected
                    ? 'border-[#B57BFF] bg-[#7C3AED] text-[#F2F2F2]'
                    : 'border-[#2E3332] bg-[#121414] text-[#F2F2F2] hover:border-[#B57BFF]'
                }`}
              >
                <span className="max-w-[210px] truncate">{c.title}</span>
                <span
                  className={`text-xs font-semibold ${
                    isSelected
                      ? 'text-[#F2F2F2]/85'
                      : c.confidenceFlag === 'misconception' ||
                          c.mastery === 'weak'
                        ? 'text-[#FF6B81]'
                        : c.mastery === 'strong'
                          ? 'text-[#6FCF97]'
                          : 'text-[#A8B0AD]'
                  }`}
                >
                  {statusTag}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Gemini Loading: Pulsing Dots with Thinking... */}
      {isLoading && (
        <div className="flex flex-col items-center justify-center rounded-[12px] border border-[#2E3332] bg-[#1C1F1F] px-6 py-14 text-center">
          <ThinkingDots label="Thinking..." />
          <p className="mt-2.5 text-sm text-[#A8B0AD]">
            Preparing a simpler explanation and 2 brand-new questions for{' '}
            <span className="font-semibold text-[#F2F2F2]">
              {activeConcept?.title}
            </span>
          </p>
        </div>
      )}

      {/* Error State */}
      {!isLoading && errorMessage && activeConcept && (
        <div
          role="alert"
          className="rounded-[12px] border border-[#2E3332] border-l-4 border-l-[#B11235] bg-[#1C1F1F] p-5 text-sm text-[#FF6B81]"
        >
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-[#FF6B81]" />
            <div className="flex-1">
              <p className="font-semibold text-[#F2F2F2]">
                Could not generate practice drill
              </p>
              <p className="mt-1">{errorMessage}</p>
              <button
                type="button"
                onClick={() => onRegeneratePack(activeConcept.id)}
                className="mt-3 inline-flex items-center gap-1.5 rounded-[10px] bg-[#B11235] px-3.5 py-2 text-sm font-semibold text-[#F2F2F2] hover:bg-[#C81B41]"
              >
                <RefreshCw className="h-4 w-4" />
                <span>Try Again</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Simpler Explanation + Everyday Example + 2 NEW Questions */}
      {!isLoading && !errorMessage && pack && activeConcept && (
        <>
          <div className="rounded-[12px] border border-[#2E3332] bg-[#1C1F1F] p-6 md:p-7">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-medium text-[#A8B0AD]">
                  Simpler breakdown ·{' '}
                  {language === 'hinglish' ? 'Hinglish' : 'English'}
                </p>
                <h3 className="mt-1 text-xl font-bold text-[#F2F2F2]">
                  {activeConcept.title}
                </h3>
              </div>
              <MasteryStatus
                level={activeConcept.mastery}
                confidenceFlag={activeConcept.confidenceFlag}
              />
            </div>

            <p className="mt-3.5 text-base leading-relaxed text-[#F2F2F2]">
              {simpleExplanation}
            </p>

            {/* Everyday Example */}
            <div className="mt-5 rounded-[12px] border border-[#B57BFF]/35 bg-[#121414] p-4">
              <div className="mb-1.5 flex items-center gap-2 text-sm font-semibold text-[#C9A0FF]">
                <Lightbulb className="h-4 w-4" />
                <span>
                  {language === 'hinglish'
                    ? 'Asaan real-life example'
                    : 'Everyday example'}
                </span>
              </div>
              <p className="text-base leading-relaxed text-[#F2F2F2]">
                {everydayExample}
              </p>
            </div>
          </div>

          {/* 2 Brand-New Remediation MCQs */}
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 px-1">
              <p className="text-sm font-medium text-[#A8B0AD]">
                New practice check · Confident right answers move mastery to{' '}
                <span className="font-semibold text-[#6FCF97]">Strong</span>{' '}
                (guesses won&apos;t count as Strong)
              </p>
              <button
                type="button"
                onClick={() => onRegeneratePack(activeConcept.id)}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#C9A0FF] hover:underline whitespace-nowrap shrink-0"
              >
                <RefreshCw className="h-4 w-4" />
                <span>Generate 2 fresh questions</span>
              </button>
            </div>

            {pack.questions.map((question, idx) => (
              <QuestionCard
                key={question.id}
                question={question}
                conceptTitle={activeConcept.title}
                questionLabel={`New Check ${idx + 1} of ${pack.questions.length}`}
                answer={
                  answers[question.id] !== undefined
                    ? answers[question.id]
                    : null
                }
                animateFeedback={freshFeedbackId === question.id}
                language={language}
                sourceMode={sourceMode}
                onSubmitAnswer={(optIdx, confidence) =>
                  onAnswer(question, optIdx, confidence)
                }
                onFeedbackAnimationEnd={onFeedbackAnimationEnd}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
