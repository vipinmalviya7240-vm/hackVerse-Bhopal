'use client';

import { useState } from 'react';
import {
  AlertCircle,
  BookMarked,
  Check,
  HelpCircle,
  Info,
  MinusCircle,
  Send,
  X,
} from 'lucide-react';
import {
  MAX_TEACH_BACK_CHARS,
  MIN_TEACH_BACK_CHARS,
  MIN_TEACH_BACK_WORDS,
  type Concept,
  type InputMode,
  type LanguageMode,
  type TeachBackFeedback,
} from '@/lib/types';
import ThinkingDots from './ThinkingDots';

interface TeachBackPanelProps {
  concept: Concept;
  sourceMode: InputMode;
  language: LanguageMode;
  feedback: TeachBackFeedback | null;
  isLoading: boolean;
  errorMessage: string | null;
  onSubmit: (concept: Concept, explanation: string) => void;
  onClose: () => void;
}

export default function TeachBackPanel({
  concept,
  sourceMode,
  language,
  feedback,
  isLoading,
  errorMessage,
  onSubmit,
  onClose,
}: TeachBackPanelProps) {
  const [draft, setDraft] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  const displayedError = localError || errorMessage;
  const hasNotes = sourceMode === 'notes' || sourceMode === 'pdf';
  const charCount = draft.length;
  const isOverLimit = charCount > MAX_TEACH_BACK_CHARS;

  function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLocalError(null);

    const cleaned = draft.trim();
    if (!cleaned) {
      setLocalError(
        language === 'hinglish'
          ? 'Pehle apna explanation likho (2–4 sentences, English ya Hinglish mein).'
          : 'Please write your explanation first (2–4 sentences in English or Hinglish).'
      );
      return;
    }

    const wordCount = cleaned.split(/\s+/).filter(Boolean).length;
    if (cleaned.length < MIN_TEACH_BACK_CHARS || wordCount < MIN_TEACH_BACK_WORDS) {
      setLocalError(
        language === 'hinglish'
          ? 'Answer thoda zyada chhota hai — samajh check karne ke liye 2–4 sentences mein explain karo.'
          : 'Your answer is too short to assess understanding — write 2–4 sentences in your own words.'
      );
      return;
    }

    if (cleaned.length > MAX_TEACH_BACK_CHARS) {
      setLocalError(
        `Please keep your explanation under ${MAX_TEACH_BACK_CHARS.toLocaleString()} characters.`
      );
      return;
    }

    onSubmit(concept, cleaned);
  }

  return (
    <div className="ws-quiz-enter mt-4 rounded-[12px] border border-[#B57BFF]/45 bg-[#121414] p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-[#C9A0FF]">
            Teach It Back · {concept.title}
          </p>
          <p className="mt-1 text-sm text-[#A8B0AD]">
            {language === 'hinglish'
              ? 'Is concept ko apne words mein 2–4 sentences mein samjhao (English ya Hinglish). Grammar/spelling nahi, sirf understanding check hogi.'
              : 'Explain this concept in 2–4 sentences (English or Hinglish). We judge understanding, not grammar or spelling.'}
          </p>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close Teach It Back"
          className="rounded-[8px] border border-[#2E3332] bg-[#1C1F1F] p-1.5 text-[#A8B0AD] hover:border-[#B57BFF] hover:text-[#F2F2F2]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <form onSubmit={handleFormSubmit} className="mt-4 space-y-3">
        <label htmlFor={`teach-back-${concept.id}`} className="sr-only">
          Your 2–4 sentence explanation of {concept.title}
        </label>
        <textarea
          id={`teach-back-${concept.id}`}
          rows={4}
          value={draft}
          disabled={isLoading}
          onChange={(e) => {
            setLocalError(null);
            setDraft(e.target.value);
          }}
          placeholder={
            language === 'hinglish'
              ? `Example: "${concept.title} ka matlab yeh hota hai ki..." (2–4 sentences)`
              : `Explain "${concept.title}" as if teaching a classmate in 2–4 sentences...`
          }
          className="w-full rounded-[12px] border border-[#2E3332] bg-[#1C1F1F] px-4 py-3 text-base leading-relaxed text-[#F2F2F2] placeholder:text-[#A8B0AD]/60 focus:border-[#B57BFF] focus:outline-none focus:ring-2 focus:ring-[#B57BFF]/30 disabled:opacity-60"
        />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#A8B0AD]">
            <span>Feedback only · Does not change mastery status</span>
            <span aria-hidden="true">·</span>
            <span className={`tabular-nums ${isOverLimit ? 'text-[#FF6B81] font-semibold' : ''}`}>
              {charCount}/{MAX_TEACH_BACK_CHARS}
            </span>
          </div>

          <button
            type="submit"
            disabled={isLoading || isOverLimit}
            className="ws-lift inline-flex items-center gap-2 rounded-[12px] bg-[#7C3AED] px-4 py-2.5 text-sm font-semibold text-[#F2F2F2] hover:bg-[#8B5CF6] disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B57BFF]"
          >
            {isLoading ? (
              <ThinkingDots label="Thinking..." />
            ) : (
              <>
                <Send className="h-4 w-4" />
                <span>{feedback ? 'Check Again' : 'Get Feedback'}</span>
              </>
            )}
          </button>
        </div>
      </form>

      {/* Validation / API Error */}
      {displayedError && (
        <div
          role="alert"
          className="mt-4 flex items-start gap-2.5 rounded-[12px] border border-[#2E3332] border-l-4 border-l-[#B11235] bg-[#1C1F1F] px-4 py-3 text-sm text-[#FF6B81]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#FF6B81]" />
          <span>{displayedError}</span>
        </div>
      )}

      {/* Structured Assessment Result */}
      {!isLoading && feedback && (
        <div
          className={`ws-quiz-enter mt-4 space-y-4 rounded-[12px] border border-[#2E3332] border-l-4 bg-[#1C1F1F] p-5 ${
            feedback.isGoodExplanation
              ? 'border-l-[#1F6F43]'
              : 'border-l-[#B57BFF]'
          }`}
        >
          {/* Verdict + Grounding Label */}
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p
                className={`text-sm font-bold ${
                  feedback.isGoodExplanation ? 'text-[#6FCF97]' : 'text-[#C9A0FF]'
                }`}
              >
                {feedback.isGoodExplanation
                  ? '✓ Solid explanation'
                  : 'Teach It Back feedback'}
              </p>
              <p className="mt-1 text-base leading-relaxed text-[#F2F2F2]">
                {feedback.overallNote}
              </p>
            </div>

            <span className="inline-flex items-center gap-1.5 rounded-[8px] border border-[#2E3332] bg-[#121414] px-2.5 py-1 text-xs font-medium text-[#A8B0AD] shrink-0">
              {feedback.comparedAgainst === 'notes' ? (
                <>
                  <BookMarked className="h-3.5 w-3.5 text-[#6FCF97]" />
                  <span>Compared with your notes</span>
                </>
              ) : (
                <>
                  <Info className="h-3.5 w-3.5 text-[#C9A0FF]" />
                  <span>
                    {hasNotes
                      ? 'Not in notes · General knowledge'
                      : 'Topic-only · General knowledge'}
                  </span>
                </>
              )}
            </span>
          </div>

          {/* 3-part breakdown: Correct / Missing / Wrong */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {/* What was correct */}
            <div className="rounded-[10px] border border-[#2E3332] bg-[#121414] p-3.5">
              <div className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[#6FCF97]">
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                <span>What was correct</span>
              </div>
              {feedback.whatWasCorrect.length > 0 ? (
                <ul className="space-y-1.5 text-sm leading-relaxed text-[#F2F2F2]">
                  {feedback.whatWasCorrect.map((item, idx) => (
                    <li key={idx}>• {item}</li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-[#A8B0AD]">
                  Nothing clearly accurate captured yet—try explaining the core idea in 2–4 sentences.
                </p>
              )}
            </div>

            {/* What was missing */}
            <div className="rounded-[10px] border border-[#2E3332] bg-[#121414] p-3.5">
              <div className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[#A8B0AD]">
                <MinusCircle className="h-3.5 w-3.5" aria-hidden="true" />
                <span>What was missing</span>
              </div>
              {feedback.whatWasMissing.length > 0 ? (
                <ul className="space-y-1.5 text-sm leading-relaxed text-[#F2F2F2]">
                  {feedback.whatWasMissing.map((item, idx) => (
                    <li key={idx}>• {item}</li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-[#6FCF97]">
                  Nothing essential missing!
                </p>
              )}
            </div>

            {/* What was wrong */}
            <div className="rounded-[10px] border border-[#2E3332] bg-[#121414] p-3.5">
              <div className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[#FF6B81]">
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                <span>What was wrong</span>
              </div>
              {feedback.whatWasWrong.length > 0 ? (
                <ul className="space-y-1.5 text-sm leading-relaxed text-[#F2F2F2]">
                  {feedback.whatWasWrong.map((item, idx) => (
                    <li key={idx}>• {item}</li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-[#6FCF97]">
                  No factual mistakes found.
                </p>
              )}
            </div>
          </div>

          {/* One Follow-Up Question */}
          <div className="rounded-[10px] border border-[#B57BFF]/35 bg-[#121414] px-4 py-3">
            <div className="mb-1 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[#C9A0FF]">
              <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Follow-up check question</span>
            </div>
            <p className="text-sm leading-relaxed text-[#F2F2F2]">
              {feedback.followUpQuestion}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
