'use client';

import { useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  MessageSquare,
  MinusCircle,
  PenLine,
  Target,
} from 'lucide-react';
import { countByMastery, sortConceptsForRetesting } from '@/lib/mastery';
import type {
  Concept,
  InputMode,
  LanguageMode,
  MasteryLevel,
  TeachBackFeedback,
} from '@/lib/types';
import MasteryStatus from './MasteryStatus';
import TeachBackPanel from './TeachBackPanel';

interface MasteryDashboardProps {
  title: string;
  summary: string;
  concepts: Concept[];
  sourceMode: InputMode;
  language: LanguageMode;
  highlightedUpgradeIds: string[];
  teachBackFeedback: Record<string, TeachBackFeedback>;
  teachBackLoadingId: string | null;
  teachBackErrors: Record<string, string | null>;
  onSubmitTeachBack: (concept: Concept, explanation: string) => void;
  onStartRemediation: (conceptId?: string) => void;
  onAskBuddyAboutConcept: (concept: Concept) => void;
  onReturnToDiagnostic: () => void;
}

function getMasteryBarProps(level: MasteryLevel): {
  pct: number;
  barClass: string;
  label: string;
} {
  switch (level) {
    case 'strong':
      return { pct: 100, barClass: 'bg-[#1F6F43]', label: '100% Strong' };
    case 'okay':
      return { pct: 60, barClass: 'bg-[#A8B0AD]', label: '60% Okay' };
    case 'weak':
      return { pct: 25, barClass: 'bg-[#B11235]', label: '25% Weak' };
    default:
      return { pct: 0, barClass: 'bg-[#2E3332]', label: '0% Not tested' };
  }
}

export default function MasteryDashboard({
  title,
  summary,
  concepts,
  sourceMode,
  language,
  highlightedUpgradeIds,
  teachBackFeedback,
  teachBackLoadingId,
  teachBackErrors,
  onSubmitTeachBack,
  onStartRemediation,
  onAskBuddyAboutConcept,
  onReturnToDiagnostic,
}: MasteryDashboardProps) {
  const [openTeachBackId, setOpenTeachBackId] = useState<string | null>(null);
  const counts = countByMastery(concepts);
  const total = Math.max(concepts.length, 1);
  const strongPct = Math.round((counts.strong / total) * 100);
  const okayPct = Math.round((counts.okay / total) * 100);
  const weakPct = Math.round((counts.weak / total) * 100);

  const prioritizedConcepts = sortConceptsForRetesting(concepts);
  const nextTarget = prioritizedConcepts.find(
    (c) =>
      c.mastery === 'weak' ||
      c.confidenceFlag === 'lucky_guess' ||
      c.mastery === 'okay'
  );
  const upgradeSet = new Set(highlightedUpgradeIds);

  return (
    <div className="space-y-6">
      {/* Top Mastery Counts: Strong / Okay / Weak with Smooth 600ms Fill Bars */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="ws-lift rounded-[12px] border border-[#2E3332] bg-[#1C1F1F] p-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#6FCF97]">
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              <span>Strong</span>
            </div>
            <span className="text-xs font-semibold text-[#A8B0AD] tabular-nums">
              {strongPct}%
            </span>
          </div>
          <p className="mt-2 text-3xl font-bold text-[#F2F2F2] tabular-nums">
            {counts.strong}
          </p>
          <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[#2E3332]">
            <div
              className="ws-bar-fill h-full rounded-full bg-[#1F6F43]"
              style={{ width: `${strongPct}%` }}
            />
          </div>
          <p className="mt-2 text-sm text-[#A8B0AD]">Confident &amp; verified</p>
        </div>

        <div className="ws-lift rounded-[12px] border border-[#2E3332] bg-[#1C1F1F] p-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#A8B0AD]">
              <MinusCircle className="h-4 w-4" aria-hidden="true" />
              <span>Okay</span>
            </div>
            <span className="text-xs font-semibold text-[#A8B0AD] tabular-nums">
              {okayPct}%
            </span>
          </div>
          <p className="mt-2 text-3xl font-bold text-[#F2F2F2] tabular-nums">
            {counts.okay}
          </p>
          <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[#2E3332]">
            <div
              className="ws-bar-fill h-full rounded-full bg-[#A8B0AD]"
              style={{ width: `${okayPct}%` }}
            />
          </div>
          <p className="mt-2 text-sm text-[#A8B0AD]">
            {counts.luckyGuesses > 0
              ? `${counts.luckyGuesses} guessed · not Strong`
              : 'Verified once'}
          </p>
        </div>

        <div className="ws-lift rounded-[12px] border border-[#2E3332] bg-[#1C1F1F] p-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#FF6B81]">
              <AlertCircle className="h-4 w-4" aria-hidden="true" />
              <span>Weak</span>
            </div>
            <span className="text-xs font-semibold text-[#A8B0AD] tabular-nums">
              {weakPct}%
            </span>
          </div>
          <p className="mt-2 text-3xl font-bold text-[#F2F2F2] tabular-nums">
            {counts.weak}
          </p>
          <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[#2E3332]">
            <div
              className="ws-bar-fill h-full rounded-full bg-[#B11235]"
              style={{ width: `${weakPct}%` }}
            />
          </div>
          <p className="mt-2 text-sm text-[#A8B0AD]">
            {counts.misconceptions > 0
              ? `${counts.misconceptions} high-priority misconception${
                  counts.misconceptions === 1 ? '' : 's'
                }`
              : 'Needs re-teaching'}
          </p>
        </div>
      </div>

      {/* Session Header + One Prominent "Fix my weak spots" Button */}
      <div className="rounded-[12px] border border-[#2E3332] bg-[#1C1F1F] p-6">
        <div className="flex flex-wrap items-center justify-between gap-5">
          <div className="max-w-2xl">
            <h2 className="text-xl font-bold text-[#F2F2F2]">{title}</h2>
            <p className="mt-1.5 text-sm leading-relaxed text-[#A8B0AD]">
              {summary}
            </p>
          </div>

          {nextTarget ? (
            <button
              type="button"
              onClick={() => onStartRemediation(nextTarget.id)}
              className="ws-lift inline-flex items-center gap-2.5 rounded-[12px] bg-[#1F6F43] px-6 py-3.5 text-base font-semibold text-[#F2F2F2] hover:bg-[#268551] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6FCF97] focus-visible:ring-offset-2 focus-visible:ring-offset-[#1C1F1F]"
            >
              <Target className="h-5 w-5" />
              <span>Fix my weak spots</span>
              <ArrowRight className="h-5 w-5" />
            </button>
          ) : counts.unassessed > 0 ? (
            <button
              type="button"
              onClick={onReturnToDiagnostic}
              className="ws-lift inline-flex items-center gap-2.5 rounded-[12px] bg-[#1F6F43] px-6 py-3.5 text-base font-semibold text-[#F2F2F2] hover:bg-[#268551] whitespace-nowrap shrink-0"
            >
              <span>Finish Diagnostic Quiz</span>
              <ArrowRight className="h-5 w-5" />
            </button>
          ) : null}
        </div>
      </div>

      {/* Concept Cards — Misconceptions First, with Smooth Mastery Bars & One-Time Weak → Strong Badge */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <h3 className="text-base font-bold text-[#F2F2F2]">
            Concepts (Misconceptions first)
          </h3>
          <span className="text-sm text-[#A8B0AD]">
            Priority: Misconceptions → Weak → Guessed → Okay → Strong
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4">
          {prioritizedConcepts.map((concept, idx) => {
            const isMisconception = concept.confidenceFlag === 'misconception';
            const isWeak = concept.mastery === 'weak';
            const isStrong = concept.mastery === 'strong';
            const isJustUpgraded = upgradeSet.has(concept.id) && isStrong;
            const bar = getMasteryBarProps(concept.mastery);

            const accentBorder = isMisconception || isWeak
              ? 'border-l-4 border-l-[#B11235]'
              : isStrong
                ? 'border-l-4 border-l-[#1F6F43]'
                : '';

            const isTeachBackOpen =
              (isMisconception || isWeak) && openTeachBackId === concept.id;

            return (
              <div
                key={concept.id}
                className={`ws-lift rounded-[12px] border border-[#2E3332] bg-[#1C1F1F] p-5 ${accentBorder} ${
                  isJustUpgraded ? 'ws-upgrade-card' : ''
                }`}
              >
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="text-sm font-semibold text-[#A8B0AD] tabular-nums">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <h4 className="text-base font-bold text-[#F2F2F2]">
                        {concept.title}
                      </h4>
                      <MasteryStatus
                        level={concept.mastery}
                        confidenceFlag={concept.confidenceFlag}
                      />
                      {isJustUpgraded && (
                        <span className="inline-flex items-center gap-1 rounded-[8px] bg-[#1F6F43] px-2.5 py-0.5 text-xs font-bold text-[#F2F2F2]">
                          <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Weak → Strong</span>
                        </span>
                      )}
                      {concept.attempts > 0 && (
                        <span className="text-sm text-[#A8B0AD] tabular-nums">
                          {concept.correctCount}/{concept.attempts} right
                        </span>
                      )}
                    </div>

                    <p className="mt-2 text-sm leading-relaxed text-[#A8B0AD]">
                      {concept.shortExplanation}
                    </p>

                    {/* Per-concept smooth 600ms mastery bar */}
                    <div
                      role="progressbar"
                      aria-valuenow={bar.pct}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-label={`${concept.title}: ${bar.label}`}
                      className="mt-3 h-1.5 w-full max-w-md overflow-hidden rounded-full bg-[#2E3332]"
                    >
                      <div
                        className={`ws-bar-fill h-full rounded-full ${bar.barClass}`}
                        style={{ width: `${bar.pct}%` }}
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    {(isMisconception || isWeak) && (
                      <button
                        type="button"
                        aria-expanded={isTeachBackOpen}
                        onClick={() =>
                          setOpenTeachBackId((prev) =>
                            prev === concept.id ? null : concept.id
                          )
                        }
                        className={`ws-lift inline-flex items-center gap-1.5 rounded-[12px] border px-3.5 py-2.5 text-sm font-semibold whitespace-nowrap shrink-0 ${
                          isTeachBackOpen
                            ? 'border-[#B57BFF] bg-[#7C3AED] text-[#F2F2F2]'
                            : 'border-[#B57BFF]/45 bg-[#121414] text-[#C9A0FF] hover:border-[#B57BFF] hover:bg-[#B57BFF]/10'
                        }`}
                      >
                        <PenLine className="h-4 w-4" aria-hidden="true" />
                        <span>Teach it back</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onAskBuddyAboutConcept(concept)}
                      className="ws-lift inline-flex items-center gap-1.5 rounded-[12px] border border-[#B57BFF]/40 bg-[#121414] px-3.5 py-2.5 text-sm font-medium text-[#C9A0FF] hover:border-[#B57BFF] hover:bg-[#B57BFF]/10 whitespace-nowrap shrink-0"
                    >
                      <MessageSquare className="h-4 w-4" />
                      <span>Ask Buddy</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onStartRemediation(concept.id)}
                      className={`ws-lift inline-flex items-center gap-1.5 rounded-[12px] px-4 py-2.5 text-sm font-semibold whitespace-nowrap shrink-0 ${
                        isMisconception || isWeak
                          ? 'bg-[#B11235] text-[#F2F2F2] hover:bg-[#C81B41]'
                          : 'border border-[#2E3332] bg-[#121414] text-[#F2F2F2] hover:border-[#1F6F43] hover:bg-[#1F6F43]'
                      }`}
                    >
                      {isMisconception && (
                        <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                      )}
                      <span>
                        {isMisconception
                          ? 'Fix misconception'
                          : isWeak
                            ? 'Fix weak spot'
                            : isStrong
                              ? 'Practice again'
                              : 'Re-test'}
                      </span>
                    </button>
                  </div>
                </div>

                {isTeachBackOpen && (
                  <TeachBackPanel
                    concept={concept}
                    sourceMode={sourceMode}
                    language={language}
                    feedback={teachBackFeedback[concept.id] ?? null}
                    isLoading={teachBackLoadingId === concept.id}
                    errorMessage={teachBackErrors[concept.id] ?? null}
                    onSubmit={onSubmitTeachBack}
                    onClose={() => setOpenTeachBackId(null)}
                  />
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
