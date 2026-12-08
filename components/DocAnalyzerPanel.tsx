'use client';

import { useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  FileSpreadsheet,
  FileText,
  Presentation,
  Search,
  Table2,
  Upload,
} from 'lucide-react';
import type { LanguageMode } from '@/lib/types';
import ThinkingDots from './ThinkingDots';

interface StructuredRow {
  category: string;
  label: string;
  value: string;
}

interface DocAnalysisResult {
  fileName: string;
  mimeType: string;
  documentTitle: string;
  summary: string;
  keyPoints: string[];
  structuredData: StructuredRow[];
  answerToQuestion: string;
  studyNotesExtract: string;
}

interface DocAnalyzerPanelProps {
  language: LanguageMode;
  onImportNotesToStudy: (title: string, extractedNotes: string) => void;
}

const ACCEPTED_EXTS = '.pdf,.docx,.xlsx,.pptx';

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function renderFileIcon(name: string) {
  const lower = name.toLowerCase();
  if (lower.endsWith('.xlsx')) {
    return <FileSpreadsheet className="h-5 w-5 text-[#C9A0FF]" />;
  }
  if (lower.endsWith('.pptx')) {
    return <Presentation className="h-5 w-5 text-[#C9A0FF]" />;
  }
  return <FileText className="h-5 w-5 text-[#C9A0FF]" />;
}

export default function DocAnalyzerPanel({
  language,
  onImportNotesToStudy,
}: DocAnalyzerPanelProps) {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [question, setQuestion] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<DocAnalysisResult | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  function handleFilePicked(file: File | null) {
    if (!file) return;
    setSelectedFile(file);
    setErrorMsg(null);
  }

  async function handleAnalyze(e?: React.FormEvent) {
    if (e) e.preventDefault();
    if (!selectedFile || isLoading) return;

    setIsLoading(true);
    setErrorMsg(null);

    try {
      const formData = new FormData();
      formData.append('file', selectedFile);
      formData.append('question', question.trim());
      formData.append('language', language);

      const res = await fetch('/api/weakspot/analyze-doc', {
        method: 'POST',
        body: formData,
      });

      const raw = await res.text();
      let data: Record<string, unknown> | null = null;
      try {
        data = raw ? (JSON.parse(raw) as Record<string, unknown>) : null;
      } catch {
        data = null;
      }

      if (!res.ok || !data) {
        setErrorMsg(
          typeof data?.error === 'string'
            ? data.error
            : `Document analysis failed (HTTP ${res.status}). Please try again.`
        );
        return;
      }

      setResult(data as unknown as DocAnalysisResult);
    } catch {
      setErrorMsg(
        'Network error while analyzing the document. Please check your connection and try again.'
      );
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-[1000px] px-6 py-8 space-y-6">
      {/* Upload & Question Card */}
      <section className="rounded-[12px] border border-[#2E3332] bg-[#1C1F1F] p-6">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#C9A0FF]">
            <FileText className="h-4 w-4" />
            <span>Multi-Format Document Intelligence</span>
          </div>
          <h1 className="text-2xl font-bold text-[#F2F2F2]">
            Analyze Docs, Slides & Spreadsheets
          </h1>
          <p className="text-sm leading-relaxed text-[#A8B0AD]">
            Upload <span className="text-[#F2F2F2] font-medium">.pdf</span>,{' '}
            <span className="text-[#F2F2F2] font-medium">.docx</span>,{' '}
            <span className="text-[#F2F2F2] font-medium">.xlsx</span>, or{' '}
            <span className="text-[#F2F2F2] font-medium">.pptx</span> files to extract summaries, structured facts, and grounded Q&A — or send the extracted notes straight into a WeakSpot diagnostic quiz.
          </p>
        </div>

        <form onSubmit={handleAnalyze} className="mt-6 space-y-4">
          <input
            ref={fileInputRef}
            type="file"
            accept={ACCEPTED_EXTS}
            className="hidden"
            onChange={(e) => handleFilePicked(e.target.files?.[0] ?? null)}
          />

          <div
            role="button"
            tabIndex={0}
            onClick={() => fileInputRef.current?.click()}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              handleFilePicked(e.dataTransfer.files?.[0] ?? null);
            }}
            className="flex cursor-pointer flex-col items-center justify-center rounded-[12px] border border-dashed border-[#B57BFF]/45 bg-[#121414] px-6 py-8 text-center transition-colors hover:border-[#B57BFF] hover:bg-[#171A1A]"
          >
            <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-[10px] border border-[#2E3332] bg-[#1C1F1F]">
              {selectedFile ? (
                renderFileIcon(selectedFile.name)
              ) : (
                <Upload className="h-5 w-5 text-[#C9A0FF]" />
              )}
            </div>
            {selectedFile ? (
              <>
                <p className="text-sm font-semibold text-[#F2F2F2]">
                  {selectedFile.name}
                </p>
                <p className="mt-1 text-xs text-[#A8B0AD]">
                  {formatFileSize(selectedFile.size)} · Click or drop another file to replace
                </p>
              </>
            ) : (
              <>
                <p className="text-sm font-semibold text-[#F2F2F2]">
                  Drop a PDF, Word, Excel, or PowerPoint file here — or click to browse
                </p>
                <p className="mt-1 text-xs text-[#A8B0AD]">
                  Supports .pdf, .docx, .xlsx, .pptx up to 15 MB
                </p>
              </>
            )}
          </div>

          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#A8B0AD]" />
              <input
                type="text"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="Optional: Ask a specific question about this file (e.g., What are the key formulas or deadlines?)"
                className="w-full rounded-[12px] border border-[#2E3332] bg-[#121414] py-3 pl-10 pr-4 text-sm text-[#F2F2F2] placeholder-[#A8B0AD] focus:border-[#B57BFF] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={!selectedFile || isLoading}
              className="ws-lift inline-flex items-center justify-center gap-2 rounded-[12px] bg-[#1F6F43] px-5 py-3 text-sm font-semibold text-[#F2F2F2] transition-colors hover:bg-[#268551] disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              {isLoading ? (
                <ThinkingDots label="Analyzing" />
              ) : (
                <>
                  <span>Analyze File</span>
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </div>
        </form>

        {errorMsg && (
          <div className="mt-4 flex items-start gap-2.5 rounded-[12px] border border-[#B11235] bg-[#B11235]/15 px-4 py-3 text-sm text-[#FF6B81]">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}
      </section>

      {/* Structured Analysis Results */}
      {result && (
        <div className="space-y-5">
          {/* Summary + Import to Quiz CTA */}
          <section className="rounded-[12px] border border-[#2E3332] bg-[#1C1F1F] p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <span className="text-xs font-semibold uppercase tracking-wider text-[#6FCF97]">
                  Analyzed · {result.fileName}
                </span>
                <h2 className="mt-1 text-xl font-bold text-[#F2F2F2]">
                  {result.documentTitle}
                </h2>
              </div>

              {result.studyNotesExtract && (
                <button
                  type="button"
                  onClick={() =>
                    onImportNotesToStudy(
                      result.documentTitle,
                      result.studyNotesExtract
                    )
                  }
                  className="ws-lift inline-flex items-center gap-2 rounded-[12px] bg-[#7C3AED] px-4 py-2.5 text-sm font-semibold text-[#F2F2F2] transition-colors hover:bg-[#6D28D9] whitespace-nowrap shrink-0"
                >
                  <span>Send to WeakSpot Quiz</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              )}
            </div>

            <p className="mt-4 text-sm leading-relaxed text-[#F2F2F2]">
              {result.summary}
            </p>

            {/* Grounded Q&A Answer */}
            <div className="mt-5 rounded-[10px] border-l-4 border-[#B57BFF] bg-[#121414] p-4">
              <div className="text-xs font-semibold uppercase tracking-wider text-[#C9A0FF]">
                {question.trim()
                  ? `Answer to: "${question.trim()}"`
                  : 'High-Priority Exam Insights'}
              </div>
              <p className="mt-2 text-sm leading-relaxed text-[#F2F2F2]">
                {result.answerToQuestion}
              </p>
            </div>
          </section>

          {/* Key Takeaways */}
          {result.keyPoints.length > 0 && (
            <section className="rounded-[12px] border border-[#2E3332] bg-[#1C1F1F] p-6">
              <h3 className="text-base font-bold text-[#F2F2F2]">
                Key Points Extracted
              </h3>
              <ul className="mt-4 space-y-2.5">
                {result.keyPoints.map((pt, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-2.5 text-sm leading-relaxed text-[#F2F2F2]"
                  >
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#6FCF97]" />
                    <span>{pt}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Structured Data Table */}
          {result.structuredData.length > 0 && (
            <section className="rounded-[12px] border border-[#2E3332] bg-[#1C1F1F] p-6">
              <div className="flex items-center gap-2">
                <Table2 className="h-4 w-4 text-[#C9A0FF]" />
                <h3 className="text-base font-bold text-[#F2F2F2]">
                  Structured Data & Key Facts
                </h3>
              </div>

              <div className="mt-4 overflow-x-auto rounded-[10px] border border-[#2E3332]">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-[#2E3332] bg-[#121414] text-xs uppercase tracking-wider text-[#A8B0AD]">
                      <th className="px-4 py-3 font-semibold">Category</th>
                      <th className="px-4 py-3 font-semibold">Item</th>
                      <th className="px-4 py-3 font-semibold">Extracted Detail</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#2E3332]">
                    {result.structuredData.map((row, idx) => (
                      <tr key={idx} className="bg-[#1C1F1F] hover:bg-[#222626]">
                        <td className="px-4 py-3 font-semibold text-[#C9A0FF] whitespace-nowrap">
                          {row.category}
                        </td>
                        <td className="px-4 py-3 font-medium text-[#F2F2F2]">
                          {row.label}
                        </td>
                        <td className="px-4 py-3 text-[#A8B0AD]">{row.value}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
