'use client';

import { useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  FileText,
  Loader2,
  Type as TypeIcon,
  Upload,
} from 'lucide-react';
import { DEMO_SAMPLE_NOTES, DEMO_SAMPLE_TITLE } from '@/lib/demo-sample';
import {
  MAX_NOTES_CHARS,
  MAX_PDF_BYTES,
  MAX_TOPIC_CHARS,
  type InputMode,
} from '@/lib/types';
import ThinkingDots from './ThinkingDots';

interface StudyInputSheetProps {
  mode: InputMode;
  notesText: string;
  topicText: string;
  pdfFileName: string | null;
  isAnalyzing: boolean;
  errorMessage: string | null;
  onModeChange: (mode: InputMode) => void;
  onNotesChange: (value: string) => void;
  onTopicChange: (value: string) => void;
  onPdfParsed: (fileName: string, text: string) => void;
  onLoadDemo: () => void;
  onClearError: () => void;
  onAnalyze: () => void;
}

export default function StudyInputSheet({
  mode,
  notesText,
  topicText,
  pdfFileName,
  isAnalyzing,
  errorMessage,
  onModeChange,
  onNotesChange,
  onTopicChange,
  onPdfParsed,
  onLoadDemo,
  onClearError,
  onAnalyze,
}: StudyInputSheetProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isParsingPdf, setIsParsingPdf] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const displayedError = localError || errorMessage;
  const charCount = mode === 'topic' ? topicText.length : notesText.length;
  const charLimit = mode === 'topic' ? MAX_TOPIC_CHARS : MAX_NOTES_CHARS;
  const isOverLimit = charCount > charLimit;

  async function handleFileSelect(file: File | null) {
    if (!file) return;
    setLocalError(null);
    onClearError();

    if (
      file.type !== 'application/pdf' &&
      !file.name.toLowerCase().endsWith('.pdf')
    ) {
      setLocalError(
        'Please select a valid .pdf file, or switch to Paste Notes.'
      );
      return;
    }

    if (file.size > MAX_PDF_BYTES) {
      const sizeMb = (file.size / (1024 * 1024)).toFixed(1);
      setLocalError(
        `This PDF is ${sizeMb} MB, which exceeds the 5 MB limit. Try a smaller chapter or paste the key notes.`
      );
      return;
    }

    setIsParsingPdf(true);
    try {
      const formData = new FormData();
      formData.append('file', file);

      const res = await fetch('/api/weakspot/parse-pdf', {
        method: 'POST',
        body: formData,
      });

      const raw = await res.text();
      let data: { error?: string; fileName?: string; text?: string } | null =
        null;
      try {
        data = raw ? JSON.parse(raw) : null;
      } catch {
        data = null;
      }

      if (!res.ok || !data?.text) {
        setLocalError(
          data?.error ||
            `Could not read text from this PDF (HTTP ${res.status}). Try a text-based PDF or paste your notes.`
        );
        return;
      }

      onPdfParsed(data.fileName || file.name, data.text);
    } catch {
      setLocalError(
        'Could not upload or read the PDF right now. Please try again or paste your notes.'
      );
    } finally {
      setIsParsingPdf(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLocalError(null);

    if (mode === 'topic') {
      if (!topicText.trim()) {
        setLocalError(
          'Please type a topic name (for example, "Operating System Deadlocks").'
        );
        return;
      }
      if (topicText.trim().length > MAX_TOPIC_CHARS) {
        setLocalError(
          `Topic prompt exceeds ${MAX_TOPIC_CHARS} characters. Switch to Paste Notes for longer material.`
        );
        return;
      }
    } else {
      if (!notesText.trim()) {
        setLocalError(
          mode === 'pdf'
            ? 'Upload a readable PDF first, or switch to Paste Notes.'
            : 'Paste your study notes first, or click "Load Demo Notes" to try an example.'
        );
        return;
      }
      if (notesText.trim().length > MAX_NOTES_CHARS) {
        setLocalError(
          `Your notes are ${notesText.trim().length.toLocaleString()} characters, exceeding the ${MAX_NOTES_CHARS.toLocaleString()}-character limit. Trim them slightly and retry.`
        );
        return;
      }
    }

    onAnalyze();
  }

  return (
    <section className="mx-auto max-w-[1280px] px-6 py-8 md:py-10">
      <div className="mb-8 max-w-2xl">
        <h1 className="text-3xl font-bold tracking-tight text-[#F2F2F2] sm:text-4xl">
          Load your study material
        </h1>
        <p className="mt-2.5 text-base leading-relaxed text-[#A8B0AD]">
          Paste lecture notes, upload a PDF, or type a topic. WeakSpot maps the
          core concepts, runs a confidence-checked diagnostic quiz, and targets
          your misconceptions first.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        {/* Left: Input Composer Card */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-7 rounded-[12px] border border-[#2E3332] bg-[#1C1F1F] p-6 md:p-7"
        >
          <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
            <div
              role="tablist"
              aria-label="Study material input mode"
              className="inline-flex items-center gap-1 rounded-[12px] border border-[#2E3332] bg-[#121414] p-1"
            >
              {(
                [
                  { id: 'notes', label: 'Paste Notes', icon: FileText },
                  { id: 'pdf', label: 'Upload PDF', icon: Upload },
                  { id: 'topic', label: 'Type Topic', icon: TypeIcon },
                ] as const
              ).map(({ id, label, icon: Icon }) => {
                const active = mode === id;
                return (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      setLocalError(null);
                      onClearError();
                      onModeChange(id);
                    }}
                    className={`inline-flex items-center gap-2 rounded-[9px] px-3.5 py-2 text-sm font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B57BFF] ${
                      active
                        ? 'bg-[#7C3AED] text-[#F2F2F2]'
                        : 'text-[#A8B0AD] hover:text-[#F2F2F2]'
                    }`}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>

            <span
              className={`text-sm tabular-nums ${
                isOverLimit ? 'text-[#FF6B81] font-semibold' : 'text-[#A8B0AD]'
              }`}
            >
              {charCount.toLocaleString()} / {charLimit.toLocaleString()} chars
            </span>
          </div>

          {/* Paste Notes */}
          {mode === 'notes' && (
            <div>
              <label
                htmlFor="study-notes-input"
                className="mb-2 block text-sm font-semibold text-[#F2F2F2]"
              >
                Study notes
              </label>
              <textarea
                id="study-notes-input"
                rows={11}
                value={notesText}
                onChange={(e) => {
                  setLocalError(null);
                  onClearError();
                  onNotesChange(e.target.value);
                }}
                placeholder="Paste your lecture notes, textbook summary, or revision sheet here..."
                className="w-full rounded-[12px] border border-[#2E3332] bg-[#121414] px-4 py-3.5 text-base leading-relaxed text-[#F2F2F2] placeholder:text-[#A8B0AD]/60 focus:border-[#B57BFF] focus:outline-none focus:ring-2 focus:ring-[#B57BFF]/35"
              />
            </div>
          )}

          {/* Upload PDF */}
          {mode === 'pdf' && (
            <div>
              <label className="mb-2 block text-sm font-semibold text-[#F2F2F2]">
                PDF study notes (max 5 MB, text-based)
              </label>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/pdf,.pdf"
                onChange={(e) => handleFileSelect(e.target.files?.[0] ?? null)}
                className="sr-only"
                id="pdf-upload-input"
              />
              <div
                onClick={() => !isParsingPdf && fileInputRef.current?.click()}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  if (!isParsingPdf) {
                    handleFileSelect(e.dataTransfer.files?.[0] ?? null);
                  }
                }}
                className="flex cursor-pointer flex-col items-center justify-center rounded-[12px] border border-dashed border-[#2E3332] bg-[#121414] px-6 py-10 text-center transition-colors hover:border-[#B57BFF]"
              >
                {isParsingPdf ? (
                  <>
                    <Loader2 className="mb-3 h-7 w-7 animate-spin text-[#C9A0FF]" />
                    <p className="text-base font-medium text-[#F2F2F2]">
                      Extracting readable text from PDF...
                    </p>
                  </>
                ) : (
                  <>
                    <Upload className="mb-3 h-7 w-7 text-[#C9A0FF]" />
                    <p className="text-base font-medium text-[#F2F2F2]">
                      {pdfFileName
                        ? `Loaded: ${pdfFileName}`
                        : 'Click to choose a PDF or drag and drop here'}
                    </p>
                    <p className="mt-1.5 text-sm text-[#A8B0AD]">
                      Text is extracted cleanly so WeakSpot can quote exact lines
                      in quiz feedback.
                    </p>
                  </>
                )}
              </div>

              {notesText && (
                <div className="mt-4">
                  <div className="mb-2 flex items-center justify-between text-sm text-[#A8B0AD]">
                    <span>Extracted text preview (editable)</span>
                    <button
                      type="button"
                      onClick={() => {
                        onNotesChange('');
                        setLocalError(null);
                      }}
                      className="font-medium text-[#C9A0FF] hover:underline"
                    >
                      Clear PDF
                    </button>
                  </div>
                  <textarea
                    rows={6}
                    value={notesText}
                    onChange={(e) => onNotesChange(e.target.value)}
                    className="w-full rounded-[12px] border border-[#2E3332] bg-[#121414] px-4 py-3 text-sm leading-relaxed text-[#F2F2F2] focus:border-[#B57BFF] focus:outline-none"
                  />
                </div>
              )}
            </div>
          )}

          {/* Type Topic */}
          {mode === 'topic' && (
            <div>
              <label
                htmlFor="topic-input"
                className="mb-2 block text-sm font-semibold text-[#F2F2F2]"
              >
                Topic name or exam syllabus item
              </label>
              <input
                id="topic-input"
                type="text"
                value={topicText}
                onChange={(e) => {
                  setLocalError(null);
                  onClearError();
                  onTopicChange(e.target.value);
                }}
                placeholder="e.g., Operating Systems: CPU Scheduling & Deadlocks"
                className="w-full rounded-[12px] border border-[#2E3332] bg-[#121414] px-4 py-3.5 text-base text-[#F2F2F2] placeholder:text-[#A8B0AD]/60 focus:border-[#B57BFF] focus:outline-none focus:ring-2 focus:ring-[#B57BFF]/35"
              />
              <p className="mt-2.5 text-sm leading-relaxed text-[#A8B0AD]">
                In Topic mode, WeakSpot generates 5–8 core concepts from general
                subject knowledge and labels answers accordingly.
              </p>
            </div>
          )}

          {/* Error Alert */}
          {displayedError && (
            <div
              role="alert"
              className="mt-5 flex items-start gap-3 rounded-[12px] border border-[#2E3332] border-l-4 border-l-[#B11235] bg-[#121414] px-4 py-3.5 text-sm text-[#FF6B81]"
            >
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-[#FF6B81]" />
              <span>{displayedError}</span>
            </div>
          )}

          {/* Submit Row */}
          <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-[#2E3332] pt-5">
            <span className="text-sm text-[#A8B0AD]">
              Session-only · No login or database
            </span>
            <button
              type="submit"
              disabled={isAnalyzing || isParsingPdf || isOverLimit}
              className="ws-lift inline-flex items-center gap-2 rounded-[12px] bg-[#1F6F43] px-5 py-3 text-base font-semibold text-[#F2F2F2] hover:bg-[#268551] disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6FCF97] focus-visible:ring-offset-2 focus-visible:ring-offset-[#1C1F1F]"
            >
              {isAnalyzing ? (
                <ThinkingDots label="Thinking..." />
              ) : (
                <>
                  <span>Analyze &amp; Start Quiz</span>
                  <ArrowRight className="h-5 w-5" />
                </>
              )}
            </button>
          </div>
        </form>

        {/* Right: Demo Sample & Cockpit Overview */}
        <div className="lg:col-span-5 space-y-6">
          <div className="ws-lift rounded-[12px] border border-[#2E3332] border-t-2 border-t-[#B57BFF] bg-[#1C1F1F] p-6">
            <div className="mb-2 flex items-center gap-2 text-sm font-medium text-[#C9A0FF]">
              <BookOpen className="h-4 w-4" />
              <span>Preloaded Demo Sample · Computer Science</span>
            </div>
            <h2 className="text-xl font-bold text-[#F2F2F2]">
              {DEMO_SAMPLE_TITLE}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#A8B0AD]">
              Ready-to-run lecture notes covering Processes vs. Threads, Context
              Switching, Preemptive Scheduling, Coffman&apos;s Four Deadlock
              Conditions, Starvation, and the Banker&apos;s Algorithm.
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#2E3332] pt-4">
              <span className="text-sm text-[#A8B0AD] tabular-nums">
                {DEMO_SAMPLE_NOTES.length.toLocaleString()} chars · 6 concepts
              </span>
              <button
                type="button"
                disabled={isAnalyzing}
                onClick={() => {
                  setLocalError(null);
                  onClearError();
                  onLoadDemo();
                }}
                className="ws-lift inline-flex items-center gap-2 rounded-[12px] border border-[#B57BFF]/45 bg-[#121414] px-4 py-2.5 text-sm font-semibold text-[#C9A0FF] hover:border-[#B57BFF] hover:bg-[#B57BFF]/10 whitespace-nowrap shrink-0"
              >
                <span>Load Demo Notes</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="rounded-[12px] border border-[#2E3332] bg-[#1C1F1F] p-6">
            <h3 className="text-lg font-bold text-[#F2F2F2]">
              Study cockpit workflow
            </h3>
            <ol className="mt-4 space-y-3.5 text-sm leading-relaxed text-[#A8B0AD]">
              <li className="flex gap-3">
                <span className="font-bold text-[#C9A0FF] tabular-nums">01</span>
                <span>
                  <strong className="font-semibold text-[#F2F2F2]">
                    Diagnose with confidence:
                  </strong>{' '}
                  Answer 1 MCQ per concept and pick Sure, Unsure, or Guessing to
                  surface hidden Misconceptions.
                </span>
              </li>
              <li className="flex gap-3">
                <span className="font-bold text-[#C9A0FF] tabular-nums">02</span>
                <span>
                  <strong className="font-semibold text-[#F2F2F2]">
                    Fix weak spots:
                  </strong>{' '}
                  Re-learn Misconceptions first with a simpler explanation, an
                  analogy, and 2 brand-new questions.
                </span>
              </li>
              <li className="flex gap-3">
                <span className="font-bold text-[#C9A0FF] tabular-nums">03</span>
                <span>
                  <strong className="font-semibold text-[#F2F2F2]">
                    Ask Buddy &amp; export revision:
                  </strong>{' '}
                  Get step-by-step tutoring in English or Hinglish, then
                  download your one-page Last-Night Revision Sheet.
                </span>
              </li>
            </ol>
          </div>
        </div>
      </div>
    </section>
  );
}
