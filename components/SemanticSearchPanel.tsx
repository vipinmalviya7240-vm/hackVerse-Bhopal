'use client';

import { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AudioLines,
  Image as ImageIcon,
  MessageSquare,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { Concept } from '@/lib/types';
import ThinkingDots from './ThinkingDots';

interface SemanticSearchPanelProps {
  sourceTitle: string;
  concepts: Concept[];
  notesText: string;
  onAskBuddyAboutConcept?: (concept: Concept) => void;
}

interface CustomMediaCard {
  id: string;
  title: string;
  snippet: string;
  badge: string;
  kind: 'text' | 'media';
  text?: string;
  mimeType?: string;
  dataBase64?: string;
}

interface RankedMatch {
  id: string;
  title: string;
  snippet: string;
  badge: string;
  kind: 'text' | 'media';
  score: number;
  matchBand: 'strong' | 'moderate' | 'weak';
}

const DEFAULT_STUDY_LIBRARY: CustomMediaCard[] = [
  {
    id: 'lib_proc_thread',
    title: 'Processes vs. Threads',
    snippet:
      'Processes have isolated address spaces; threads inside one process share heap and code while keeping separate stacks and registers.',
    badge: 'OS Core',
    kind: 'text',
    text: 'Processes have isolated memory address spaces, whereas threads within the same process share code, heap, and open files while maintaining independent stacks and CPU registers.',
  },
  {
    id: 'lib_ctx_switch',
    title: 'Context Switching Overhead',
    snippet:
      'Saving and restoring CPU state in the PCB takes pure kernel overhead and can flush TLB/cache entries.',
    badge: 'OS Core',
    kind: 'text',
    text: 'Context switching saves registers and program counter into the Process Control Block and loads the next process state, incurring direct CPU latency and indirect cache/TLB miss overhead.',
  },
  {
    id: 'lib_coffman',
    title: "Coffman's Four Deadlock Conditions",
    snippet:
      'Mutual exclusion, hold-and-wait, no preemption, and circular wait must all hold simultaneously for deadlock.',
    badge: 'Deadlocks',
    kind: 'text',
    text: 'Deadlock occurs only when all four Coffman conditions hold simultaneously: mutual exclusion, hold and wait, no preemption, and circular wait.',
  },
  {
    id: 'lib_banker',
    title: "Banker's Algorithm & Safe State",
    snippet:
      'Checks whether a safe execution sequence exists before granting resources; an unsafe state does not guarantee deadlock has occurred.',
    badge: 'Deadlocks',
    kind: 'text',
    text: "The Banker's Algorithm tests if granting a resource request preserves a safe state with a valid completion sequence; an unsafe state only means deadlock avoidance is no longer guaranteed.",
  },
  {
    id: 'lib_starvation',
    title: 'Starvation vs. Deadlock & Aging',
    snippet:
      'Starvation keeps a ready process waiting indefinitely under priority scheduling; aging gradually raises priority over time.',
    badge: 'Scheduling',
    kind: 'text',
    text: 'Starvation happens when low-priority processes wait indefinitely while higher-priority tasks run; aging fixes starvation by incrementally boosting a waiting process priority.',
  },
];

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result ?? '');
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Failed to read file.'));
    reader.readAsDataURL(file);
  });
}

export default function SemanticSearchPanel({
  sourceTitle,
  concepts,
  notesText,
  onAskBuddyAboutConcept,
}: SemanticSearchPanelProps) {
  const [queryMode, setQueryMode] = useState<'text' | 'media'>('text');
  const [queryText, setQueryText] = useState('');
  const [queryMedia, setQueryMedia] = useState<{
    name: string;
    mimeType: string;
    dataBase64: string;
  } | null>(null);

  const [customCards, setCustomCards] = useState<CustomMediaCard[]>([]);
  const [newCardTitle, setNewCardTitle] = useState('');
  const [newCardText, setNewCardText] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [matches, setMatches] = useState<RankedMatch[]>([]);
  const [embeddingDims, setEmbeddingDims] = useState<number | null>(null);

  const queryMediaInputRef = useRef<HTMLInputElement | null>(null);
  const libraryMediaInputRef = useRef<HTMLInputElement | null>(null);
  const cardSeqRef = useRef(0);

  // Build unified searchable corpus from active WeakSpot concepts + notes chunks + custom cards
  const indexedItems = useMemo<CustomMediaCard[]>(() => {
    const base: CustomMediaCard[] = [];

    if (concepts.length > 0) {
      for (const c of concepts) {
        base.push({
          id: c.id,
          title: c.title,
          snippet: c.shortExplanation,
          badge:
            c.confidenceFlag === 'misconception'
              ? 'Misconception'
              : c.mastery === 'weak'
                ? 'Weak Spot'
                : c.mastery === 'strong'
                  ? 'Strong'
                  : 'Concept',
          kind: 'text',
          text: `${c.title}. ${c.shortExplanation}${
            c.lastWrongSummary ? ` Past mistake: ${c.lastWrongSummary}` : ''
          }`,
        });
      }

      if (notesText.trim().length > 160) {
        const paragraphs = notesText
          .split(/\n{2,}/)
          .map((p) => p.trim())
          .filter((p) => p.length > 60)
          .slice(0, 6);
        paragraphs.forEach((p, idx) => {
          base.push({
            id: `note_chunk_${idx}`,
            title: `${sourceTitle || 'Notes'} — Section ${idx + 1}`,
            snippet: p.slice(0, 180) + (p.length > 180 ? '...' : ''),
            badge: 'Notes Excerpt',
            kind: 'text',
            text: p,
          });
        });
      }
    } else {
      base.push(...DEFAULT_STUDY_LIBRARY);
    }

    return [...customCards, ...base];
  }, [concepts, notesText, sourceTitle, customCards]);

  async function handleQueryMediaPicked(file: File | null) {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setErrorMsg('Media query file must be 5 MB or smaller.');
      return;
    }
    try {
      const dataBase64 = await fileToBase64(file);
      setQueryMedia({
        name: file.name,
        mimeType: file.type || 'image/png',
        dataBase64,
      });
      setQueryMode('media');
      setErrorMsg(null);
    } catch {
      setErrorMsg('Could not read the selected image or audio file.');
    }
  }

  async function handleAddMediaToLibrary(file: File | null) {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setErrorMsg('Library image/audio item must be 5 MB or smaller.');
      return;
    }
    try {
      const dataBase64 = await fileToBase64(file);
      cardSeqRef.current += 1;
      const isAudio = file.type.startsWith('audio/');
      setCustomCards((prev) => [
        {
          id: `custom_media_${cardSeqRef.current}`,
          title: file.name,
          snippet: isAudio
            ? 'Uploaded audio clip indexed with multimodal embeddings'
            : 'Uploaded diagram/image indexed with multimodal embeddings',
          badge: isAudio ? 'Audio Card' : 'Image Card',
          kind: 'media',
          mimeType: file.type || 'image/png',
          dataBase64,
        },
        ...prev,
      ]);
      setErrorMsg(null);
    } catch {
      setErrorMsg('Could not add that media item.');
    }
  }

  function handleAddTextCard() {
    const title = newCardTitle.trim();
    const body = newCardText.trim();
    if (!title || !body) return;
    cardSeqRef.current += 1;
    setCustomCards((prev) => [
      {
        id: `custom_text_${cardSeqRef.current}`,
        title,
        snippet: body.slice(0, 180) + (body.length > 180 ? '...' : ''),
        badge: 'Custom Note',
        kind: 'text',
        text: `${title}. ${body}`,
      },
      ...prev,
    ]);
    setNewCardTitle('');
    setNewCardText('');
  }

  async function handleRunSearch(e?: React.FormEvent) {
    if (e) e.preventDefault();
    if (isSearching) return;

    if (queryMode === 'text' && !queryText.trim()) {
      setErrorMsg('Enter a concept, symptom, or question to search semantically.');
      return;
    }
    if (queryMode === 'media' && !queryMedia) {
      setErrorMsg('Select an image or audio clip to match against your library.');
      return;
    }

    setIsSearching(true);
    setErrorMsg(null);

    try {
      const queryPayload =
        queryMode === 'media' && queryMedia
          ? {
              kind: 'media',
              mimeType: queryMedia.mimeType,
              dataBase64: queryMedia.dataBase64,
            }
          : {
              kind: 'text',
              text: queryText.trim(),
            };

      const res = await fetch('/api/weakspot/semantic-search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: queryPayload,
          items: indexedItems,
        }),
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
            : `Semantic search failed (HTTP ${res.status}). Please try again.`
        );
        return;
      }

      setMatches((data.matches as RankedMatch[]) ?? []);
      setEmbeddingDims(
        typeof data.dimensions === 'number' ? data.dimensions : null
      );
    } catch {
      setErrorMsg('Network error while computing semantic embeddings.');
    } finally {
      setIsSearching(false);
    }
  }

  return (
    <div className="mx-auto max-w-[1000px] px-6 py-8 space-y-6">
      {/* Search Bar & Mode Switcher */}
      <section className="rounded-[12px] border border-[#2E3332] bg-[#1C1F1F] p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#C9A0FF]">
              <Sparkles className="h-4 w-4" />
              <span>Multimodal Embeddings · Gemini Embedding 2</span>
            </div>
            <h1 className="text-2xl font-bold text-[#F2F2F2]">
              Smart Semantic Search & Match
            </h1>
            <p className="text-sm leading-relaxed text-[#A8B0AD]">
              Match concepts by meaning — not exact keywords. Search across{' '}
              <span className="font-semibold text-[#F2F2F2]">
                {indexedItems.length} indexed study items
              </span>{' '}
              using a text description, a whiteboard image, or an audio clip.
            </p>
          </div>

          <div className="inline-flex rounded-[10px] border border-[#2E3332] bg-[#121414] p-1">
            <button
              type="button"
              onClick={() => setQueryMode('text')}
              className={`rounded-[8px] px-3 py-1.5 text-xs font-semibold transition-colors ${
                queryMode === 'text'
                  ? 'bg-[#7C3AED] text-[#F2F2F2]'
                  : 'text-[#A8B0AD] hover:text-[#F2F2F2]'
              }`}
            >
              Text Query
            </button>
            <button
              type="button"
              onClick={() => setQueryMode('media')}
              className={`rounded-[8px] px-3 py-1.5 text-xs font-semibold transition-colors ${
                queryMode === 'media'
                  ? 'bg-[#7C3AED] text-[#F2F2F2]'
                  : 'text-[#A8B0AD] hover:text-[#F2F2F2]'
              }`}
            >
              Image / Audio Query
            </button>
          </div>
        </div>

        <form onSubmit={handleRunSearch} className="mt-5 flex flex-col gap-3 sm:flex-row">
          {queryMode === 'text' ? (
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#A8B0AD]" />
              <input
                type="text"
                value={queryText}
                onChange={(e) => setQueryText(e.target.value)}
                placeholder='Describe an idea in your own words (e.g., "processes stuck waiting forever in a loop")'
                className="w-full rounded-[12px] border border-[#2E3332] bg-[#121414] py-3 pl-10 pr-4 text-sm text-[#F2F2F2] placeholder-[#A8B0AD] focus:border-[#B57BFF] focus:outline-none"
              />
            </div>
          ) : (
            <div className="flex flex-1 items-center justify-between gap-3 rounded-[12px] border border-[#2E3332] bg-[#121414] px-4 py-2.5">
              <input
                ref={queryMediaInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,audio/mpeg,audio/wav,audio/ogg,audio/webm"
                className="hidden"
                onChange={(e) =>
                  handleQueryMediaPicked(e.target.files?.[0] ?? null)
                }
              />
              <span className="truncate text-sm text-[#F2F2F2]">
                {queryMedia
                  ? `${queryMedia.name} (${queryMedia.mimeType})`
                  : 'Choose a diagram image or audio clip to match...'}
              </span>
              <button
                type="button"
                onClick={() => queryMediaInputRef.current?.click()}
                className="rounded-[8px] border border-[#B57BFF]/50 bg-[#1C1F1F] px-3 py-1.5 text-xs font-semibold text-[#C9A0FF] hover:border-[#B57BFF] shrink-0"
              >
                Pick File
              </button>
            </div>
          )}

          <button
            type="submit"
            disabled={isSearching}
            className="ws-lift inline-flex items-center justify-center gap-2 rounded-[12px] bg-[#1F6F43] px-5 py-3 text-sm font-semibold text-[#F2F2F2] transition-colors hover:bg-[#268551] disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            {isSearching ? (
              <ThinkingDots label="Matching" />
            ) : (
              <>
                <Search className="h-4 w-4" />
                <span>Find Matches</span>
              </>
            )}
          </button>
        </form>

        {/* Quick Example Chips */}
        {queryMode === 'text' && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="text-xs text-[#A8B0AD]">Try:</span>
            {[
              'Why does switching tasks slow down the CPU?',
              'How do we stop low-priority jobs from waiting forever?',
              'Difference between unsafe state and actual deadlock',
            ].map((sample) => (
              <button
                key={sample}
                type="button"
                onClick={() => setQueryText(sample)}
                className="rounded-[8px] border border-[#2E3332] bg-[#121414] px-2.5 py-1 text-xs text-[#A8B0AD] transition-colors hover:border-[#B57BFF]/60 hover:text-[#F2F2F2]"
              >
                {sample}
              </button>
            ))}
          </div>
        )}

        {errorMsg && (
          <div className="mt-4 flex items-start gap-2.5 rounded-[12px] border border-[#B11235] bg-[#B11235]/15 px-4 py-3 text-sm text-[#FF6B81]">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}
      </section>

      {/* Ranked Similarity Results */}
      {matches.length > 0 && (
        <section className="rounded-[12px] border border-[#2E3332] bg-[#1C1F1F] p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-[#2E3332]">
            <h2 className="text-base font-bold text-[#F2F2F2]">
              Ranked Semantic Matches
            </h2>
            {embeddingDims && (
              <span className="text-xs text-[#A8B0AD] tabular-nums">
                Cosine similarity · {embeddingDims}-dim embeddings
              </span>
            )}
          </div>

          <div className="mt-4 space-y-3">
            {matches.map((m, idx) => {
              const pct = Math.max(0, Math.min(100, Math.round(m.score * 100)));
              const barColor =
                m.matchBand === 'strong'
                  ? 'bg-[#1F6F43]'
                  : m.matchBand === 'moderate'
                    ? 'bg-[#7C3AED]'
                    : 'bg-[#5A6260]';
              const scoreTextColor =
                m.matchBand === 'strong'
                  ? 'text-[#6FCF97]'
                  : m.matchBand === 'moderate'
                    ? 'text-[#C9A0FF]'
                    : 'text-[#A8B0AD]';
              const linkedConcept = concepts.find((c) => c.id === m.id);

              return (
                <article
                  key={m.id}
                  className="rounded-[12px] border border-[#2E3332] bg-[#121414] p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-bold text-[#A8B0AD] tabular-nums">
                          #{idx + 1}
                        </span>
                        <h3 className="text-sm font-bold text-[#F2F2F2]">
                          {m.title}
                        </h3>
                        <span className="rounded-[6px] border border-[#2E3332] bg-[#1C1F1F] px-2 py-0.5 text-[11px] font-semibold text-[#C9A0FF]">
                          {m.badge}
                        </span>
                      </div>
                      <p className="mt-1.5 text-sm leading-relaxed text-[#A8B0AD]">
                        {m.snippet}
                      </p>
                    </div>

                    <div className="flex flex-col items-end gap-2 shrink-0">
                      <span
                        className={`text-lg font-bold tabular-nums ${scoreTextColor}`}
                      >
                        {pct}%
                      </span>
                      {linkedConcept && onAskBuddyAboutConcept && (
                        <button
                          type="button"
                          onClick={() => onAskBuddyAboutConcept(linkedConcept)}
                          className="inline-flex items-center gap-1 rounded-[8px] border border-[#B57BFF]/40 px-2.5 py-1 text-xs font-semibold text-[#C9A0FF] hover:bg-[#B57BFF]/10"
                        >
                          <MessageSquare className="h-3.5 w-3.5" />
                          <span>Ask Buddy</span>
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[#242827]">
                    <div
                      style={{ width: `${pct}%` }}
                      className={`h-full rounded-full transition-[width] duration-500 ${barColor}`}
                    />
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* Expand Search Corpus with Custom Text / Image / Audio Cards */}
      <section className="rounded-[12px] border border-[#2E3332] bg-[#1C1F1F] p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[#F2F2F2]">
              Add Custom Study Cards (Text, Image, or Audio)
            </h2>
            <p className="mt-0.5 text-xs text-[#A8B0AD]">
              Drop extra notes, diagrams, or audio clips here to include them in semantic matching.
            </p>
          </div>

          <div>
            <input
              ref={libraryMediaInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,audio/mpeg,audio/wav,audio/ogg,audio/webm"
              className="hidden"
              onChange={(e) =>
                handleAddMediaToLibrary(e.target.files?.[0] ?? null)
              }
            />
            <button
              type="button"
              onClick={() => libraryMediaInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#B57BFF]/50 bg-[#121414] px-3.5 py-2 text-xs font-semibold text-[#C9A0FF] hover:border-[#B57BFF]"
            >
              <ImageIcon className="h-3.5 w-3.5" />
              <AudioLines className="h-3.5 w-3.5" />
              <span>Add Image / Audio Card</span>
            </button>
          </div>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <input
            type="text"
            value={newCardTitle}
            onChange={(e) => setNewCardTitle(e.target.value)}
            placeholder="Card title (e.g., Virtual Memory Thrashing)"
            className="rounded-[10px] border border-[#2E3332] bg-[#121414] px-3 py-2 text-sm text-[#F2F2F2] placeholder-[#A8B0AD] focus:border-[#B57BFF] focus:outline-none"
          />
          <input
            type="text"
            value={newCardText}
            onChange={(e) => setNewCardText(e.target.value)}
            placeholder="Short explanation or note text..."
            className="rounded-[10px] border border-[#2E3332] bg-[#121414] px-3 py-2 text-sm text-[#F2F2F2] placeholder-[#A8B0AD] focus:border-[#B57BFF] focus:outline-none"
          />
          <button
            type="button"
            disabled={!newCardTitle.trim() || !newCardText.trim()}
            onClick={handleAddTextCard}
            className="inline-flex items-center justify-center gap-1.5 rounded-[10px] border border-[#2E3332] bg-[#121414] px-4 py-2 text-sm font-semibold text-[#F2F2F2] transition-colors hover:border-[#6FCF97] hover:text-[#6FCF97] disabled:opacity-45"
          >
            <Plus className="h-4 w-4" />
            <span>Add Text Card</span>
          </button>
        </div>

        {customCards.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-2">
            {customCards.map((c) => (
              <div
                key={c.id}
                className="inline-flex items-center gap-2 rounded-[8px] border border-[#2E3332] bg-[#121414] px-3 py-1.5 text-xs text-[#F2F2F2]"
              >
                <span className="font-semibold text-[#C9A0FF]">{c.badge}:</span>
                <span className="max-w-[180px] truncate">{c.title}</span>
                <button
                  type="button"
                  aria-label={`Remove ${c.title}`}
                  onClick={() =>
                    setCustomCards((prev) => prev.filter((item) => item.id !== c.id))
                  }
                  className="text-[#A8B0AD] hover:text-[#FF6B81]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
