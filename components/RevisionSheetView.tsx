'use client';

import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Download,
  FileText,
  RefreshCw,
} from 'lucide-react';
import {
  buildRevisionFileName,
  buildRevisionSheetMarkdown,
} from '@/lib/revision-markdown';
import type {
  Concept,
  LanguageMode,
  RevisionSheetData,
} from '@/lib/types';
import ThinkingDots from './ThinkingDots';

interface RevisionSheetViewProps {
  title: string;
  concepts: Concept[];
  language: LanguageMode;
  revisionSheet: RevisionSheetData | null;
  isLoading: boolean;
  errorMessage: string | null;
  noWeakNotice: string | null;
  onGenerate: () => void;
  onGoToDashboard: () => void;
}

export default function RevisionSheetView({
  title,
  concepts,
  language,
  revisionSheet,
  isLoading,
  errorMessage,
  noWeakNotice,
  onGenerate,
  onGoToDashboard,
}: RevisionSheetViewProps) {
  const weakCount = concepts.filter(
    (c) => c.mastery === 'weak' || c.confidenceFlag === 'misconception'
  ).length;
  const misconceptionCount = concepts.filter(
    (c) => c.confidenceFlag === 'misconception'
  ).length;

  function handleDownloadMarkdown() {
    if (!revisionSheet) return;
    const markdown = buildRevisionSheetMarkdown(revisionSheet, language);
    const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = buildRevisionFileName(revisionSheet.title);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      {/* Action Header Card */}
      <div className="rounded-[12px] border border-[#2E3332] bg-[#1C1F1F] p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="max-w-2xl">
            <h2 className="text-xl font-bold text-[#F2F2F2]">
              Last-Night Revision Sheet
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-[#A8B0AD]">
              Generates a focused one-page sheet covering only your weak
              concepts and misconceptions: short explanation, one example, and
              one common mistake—ready to download as Markdown.
            </p>
            <p className="mt-2 text-sm font-medium text-[#F2F2F2] tabular-nums">
              Current focus for {title}:{' '}
              <span className={weakCount > 0 ? 'text-[#FF6B81]' : 'text-[#6FCF97]'}>
                {weakCount} weak {weakCount === 1 ? 'concept' : 'concepts'}
                {misconceptionCount > 0
                  ? ` (${misconceptionCount} misconception${
                      misconceptionCount === 1 ? '' : 's'
                    })`
                  : ''}
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              disabled={isLoading}
              onClick={onGenerate}
              className="ws-lift inline-flex items-center gap-2 rounded-[12px] bg-[#1F6F43] px-5 py-3 text-sm font-semibold text-[#F2F2F2] hover:bg-[#268551] disabled:opacity-50 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6FCF97]"
            >
              {isLoading ? (
                <ThinkingDots label="Thinking..." />
              ) : (
                <>
                  <FileText className="h-4 w-4" />
                  <span>
                    {revisionSheet
                      ? 'Regenerate Revision Sheet'
                      : 'Create Last-Night Revision Sheet'}
                  </span>
                </>
              )}
            </button>

            {revisionSheet && (
              <button
                type="button"
                onClick={handleDownloadMarkdown}
                className="ws-lift inline-flex items-center gap-2 rounded-[12px] border border-[#B57BFF]/45 bg-[#121414] px-4 py-3 text-sm font-semibold text-[#C9A0FF] hover:border-[#B57BFF] hover:bg-[#B57BFF]/10 whitespace-nowrap shrink-0"
              >
                <Download className="h-4 w-4" />
                <span>Download .md</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Gemini Loading: Pulsing Dots with Thinking... */}
      {isLoading && (
        <div className="flex flex-col items-center justify-center rounded-[12px] border border-[#2E3332] bg-[#1C1F1F] px-6 py-14 text-center">
          <ThinkingDots label="Thinking..." />
          <p className="mt-2.5 text-sm text-[#A8B0AD]">
            Building your one-page revision sheet in{' '}
            {language === 'hinglish' ? 'Hinglish' : 'English'}
          </p>
        </div>
      )}

      {/* No Weak Concepts Notice */}
      {!isLoading && (noWeakNotice || (weakCount === 0 && !revisionSheet)) && (
        <div
          role="status"
          className="rounded-[12px] border border-[#2E3332] border-l-4 border-l-[#1F6F43] bg-[#1C1F1F] p-6"
        >
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#6FCF97]" />
            <div>
              <h3 className="text-base font-bold text-[#6FCF97]">
                No weak concepts right now
              </h3>
              <p className="mt-1 text-sm leading-relaxed text-[#A8B0AD]">
                {noWeakNotice ||
                  'You have no weak concepts or misconceptions to revise yet. Take the Quiz or review your Dashboard—any concept you miss will appear here for a one-page cram sheet.'}
              </p>
              <button
                type="button"
                onClick={onGoToDashboard}
                className="ws-lift mt-4 inline-flex items-center gap-2 rounded-[12px] border border-[#B57BFF]/45 bg-[#121414] px-4 py-2 text-sm font-semibold text-[#C9A0FF] hover:border-[#B57BFF] hover:bg-[#B57BFF]/10"
              >
                <span>Back to Dashboard</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Error State */}
      {!isLoading && errorMessage && (
        <div
          role="alert"
          className="rounded-[12px] border border-[#2E3332] border-l-4 border-l-[#B11235] bg-[#1C1F1F] p-5 text-sm text-[#FF6B81]"
        >
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-[#FF6B81]" />
            <div className="flex-1">
              <p className="font-semibold text-[#F2F2F2]">
                Could not generate revision sheet
              </p>
              <p className="mt-1">{errorMessage}</p>
              <button
                type="button"
                onClick={onGenerate}
                className="mt-3 inline-flex items-center gap-1.5 rounded-[10px] bg-[#B11235] px-3.5 py-2 text-sm font-semibold text-[#F2F2F2] hover:bg-[#C81B41]"
              >
                <RefreshCw className="h-4 w-4" />
                <span>Try Again</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Rendered One-Page Sheet */}
      {!isLoading && revisionSheet && (
        <div className="rounded-[12px] border border-[#2E3332] bg-[#1C1F1F]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2E3332] px-6 py-4">
            <div>
              <p className="text-sm text-[#A8B0AD]">
                One-page exam sheet · {revisionSheet.items.length}{' '}
                {revisionSheet.items.length === 1 ? 'concept' : 'concepts'} ·{' '}
                {language === 'hinglish' ? 'Hinglish' : 'English'}
              </p>
              <h3 className="mt-0.5 text-lg font-bold text-[#F2F2F2]">
                {revisionSheet.title}
              </h3>
            </div>
            <button
              type="button"
              onClick={handleDownloadMarkdown}
              className="inline-flex items-center gap-2 rounded-[12px] bg-[#1F6F43] px-4 py-2 text-sm font-semibold text-[#F2F2F2] hover:bg-[#268551] whitespace-nowrap shrink-0"
            >
              <Download className="h-4 w-4" />
              <span>Download Markdown (.md)</span>
            </button>
          </div>

          <div className="divide-y divide-[#2E3332] px-6 py-2">
            {revisionSheet.items.map((item, idx) => {
              const isHinglish = language === 'hinglish';
              const explanation = isHinglish
                ? item.shortExplanationHinglish
                : item.shortExplanationEn;
              const example = isHinglish ? item.exampleHinglish : item.exampleEn;
              const mistake = isHinglish
                ? item.commonMistakeHinglish
                : item.commonMistakeEn;

              return (
                <div key={item.conceptId} className="py-5">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="text-sm font-semibold text-[#C9A0FF] tabular-nums">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <h4 className="text-lg font-bold text-[#F2F2F2]">
                      {item.title}
                    </h4>
                    {item.isMisconception ? (
                      <span className="inline-flex items-center gap-1.5 rounded-[8px] bg-[#B11235] px-2.5 py-0.5 text-xs font-semibold text-[#F2F2F2]">
                        <AlertTriangle className="h-3.5 w-3.5" />
                        <span>Misconception</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#FF6B81]">
                        <AlertCircle className="h-3.5 w-3.5" />
                        <span>Weak</span>
                      </span>
                    )}
                  </div>

                  <dl className="mt-3 space-y-2.5 text-base leading-relaxed text-[#F2F2F2]">
                    <div>
                      <dt className="inline font-semibold text-[#A8B0AD]">
                        Short explanation:{' '}
                      </dt>
                      <dd className="inline">{explanation}</dd>
                    </div>
                    <div>
                      <dt className="inline font-semibold text-[#6FCF97]">
                        Example:{' '}
                      </dt>
                      <dd className="inline">{example}</dd>
                    </div>
                    <div>
                      <dt className="inline font-semibold text-[#FF6B81]">
                        Common mistake:{' '}
                      </dt>
                      <dd className="inline">{mistake}</dd>
                    </div>
                  </dl>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
