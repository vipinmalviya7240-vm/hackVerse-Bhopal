'use client';

import { useState } from 'react';
import Markdown from 'react-markdown';
import {
  AlertCircle,
  ExternalLink,
  Globe,
  LocateFixed,
  MapPin,
  Search,
  X,
} from 'lucide-react';
import type { Concept, LanguageMode } from '@/lib/types';
import ThinkingDots from './ThinkingDots';

interface GroundedWebSource {
  title: string;
  uri: string;
}

interface ReviewSnippetLink {
  title: string;
  uri: string;
  snippet?: string;
}

interface GroundedPlace {
  title: string;
  uri: string;
  placeId?: string;
  reviewSnippets: ReviewSnippetLink[];
}

interface GroundedResearchPanelProps {
  mode: 'web' | 'maps';
  sourceTitle: string;
  concepts: Concept[];
  language: LanguageMode;
}

export default function GroundedResearchPanel({
  mode,
  sourceTitle,
  concepts,
  language,
}: GroundedResearchPanelProps) {
  // Web Search Grounding state
  const [webQuery, setWebQuery] = useState('');
  const [webLoading, setWebLoading] = useState(false);
  const [webError, setWebError] = useState<string | null>(null);
  const [webResult, setWebResult] = useState<{
    answer: string;
    sources: GroundedWebSource[];
    searchQueries: string[];
    fallbackNotice?: string;
  } | null>(null);

  // Google Maps Grounding state
  const [mapsQuery, setMapsQuery] = useState('');
  const [locationLabel, setLocationLabel] = useState('');
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [mapsLoading, setMapsLoading] = useState(false);
  const [mapsError, setMapsError] = useState<string | null>(null);
  const [mapsResult, setMapsResult] = useState<{
    answer: string;
    places: GroundedPlace[];
    fallbackNotice?: string;
  } | null>(null);

  const weakConcept = concepts.find((c) => c.mastery === 'weak') ?? concepts[0];

  const webSuggestions = weakConcept
    ? [
        `Real-world examples and recent exam traps for ${weakConcept.title}`,
        `Latest industry practices related to ${sourceTitle || weakConcept.title}`,
        `Clear comparison summary of ${weakConcept.title}`,
      ]
    : [
        'Latest Linux CFS and EEVDF CPU scheduler updates',
        'Real-world deadlock bugs in production databases',
        'Best evidence-based active recall study techniques',
      ];

  const mapsSuggestions = [
    'Quiet public libraries with Wi-Fi and study desks nearby',
    'Late-night study cafes with power outlets nearby',
    'Science and technology museums worth visiting',
    'University bookstores and academic study lounges',
  ];

  async function handleRunWebSearch(e?: React.FormEvent) {
    if (e) e.preventDefault();
    const clean = webQuery.trim();
    if (!clean || webLoading) return;

    setWebLoading(true);
    setWebError(null);

    try {
      const res = await fetch('/api/weakspot/search-grounding', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: clean,
          studyTitle: sourceTitle,
          language,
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
        setWebError(
          typeof data?.error === 'string'
            ? data.error
            : `Web search failed (HTTP ${res.status}). Please try again.`
        );
        return;
      }

      setWebResult({
        answer: String(data.answer ?? ''),
        sources: Array.isArray(data.sources)
          ? (data.sources as GroundedWebSource[])
          : [],
        searchQueries: Array.isArray(data.searchQueries)
          ? (data.searchQueries as string[])
          : [],
        fallbackNotice:
          typeof data.fallbackNotice === 'string'
            ? data.fallbackNotice
            : undefined,
      });
    } catch {
      setWebError('Network error while contacting Google Search grounding.');
    } finally {
      setWebLoading(false);
    }
  }

  function handleRequestGeolocation() {
    if (!navigator.geolocation) {
      setMapsError('Browser geolocation is unavailable. Type a city or area instead.');
      return;
    }
    setLocating(true);
    setMapsError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({
          lat: Number(pos.coords.latitude.toFixed(5)),
          lng: Number(pos.coords.longitude.toFixed(5)),
        });
        setLocating(false);
      },
      () => {
        setMapsError(
          'Could not read your device location. You can still type a city or neighborhood below.'
        );
        setLocating(false);
      },
      { enableHighAccuracy: false, timeout: 8000 }
    );
  }

  async function handleRunMapsSearch(e?: React.FormEvent) {
    if (e) e.preventDefault();
    const clean = mapsQuery.trim();
    if (!clean || mapsLoading) return;

    setMapsLoading(true);
    setMapsError(null);

    try {
      const res = await fetch('/api/weakspot/maps-grounding', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: clean,
          locationLabel: locationLabel.trim(),
          ...(coords ? { latitude: coords.lat, longitude: coords.lng } : {}),
          language,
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
        setMapsError(
          typeof data?.error === 'string'
            ? data.error
            : `Maps search failed (HTTP ${res.status}). Please try again.`
        );
        return;
      }

      setMapsResult({
        answer: String(data.answer ?? ''),
        places: Array.isArray(data.places)
          ? (data.places as GroundedPlace[])
          : [],
        fallbackNotice:
          typeof data.fallbackNotice === 'string'
            ? data.fallbackNotice
            : undefined,
      });
    } catch {
      setMapsError('Network error while contacting Google Maps grounding.');
    } finally {
      setMapsLoading(false);
    }
  }

  if (mode === 'web') {
    return (
      <div className="space-y-6">
        <section className="rounded-[12px] border border-[#2E3332] bg-[#1C1F1F] p-6">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#C9A0FF]">
              <Globe className="h-4 w-4" />
              <span>Live Google Search Grounding</span>
            </div>
            <h1 className="text-2xl font-bold text-[#F2F2F2]">
              Fact-Check &amp; Research with Google Search
            </h1>
            <p className="text-sm leading-relaxed text-[#A8B0AD]">
              Look up up-to-date references, verify textbook definitions, and explore real-world examples grounded in live Google Search sources.
            </p>
          </div>

          <form
            onSubmit={handleRunWebSearch}
            className="mt-5 flex flex-col gap-3 sm:flex-row"
          >
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#A8B0AD]" />
              <input
                type="text"
                value={webQuery}
                onChange={(e) => setWebQuery(e.target.value)}
                placeholder="Ask a question to verify with live Google Search..."
                className="w-full rounded-[12px] border border-[#2E3332] bg-[#121414] py-3 pl-10 pr-4 text-sm text-[#F2F2F2] placeholder-[#A8B0AD] focus:border-[#B57BFF] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={!webQuery.trim() || webLoading}
              className="ws-lift inline-flex items-center justify-center gap-2 rounded-[12px] bg-[#1F6F43] px-5 py-3 text-sm font-semibold text-[#F2F2F2] transition-colors hover:bg-[#268551] disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              {webLoading ? (
                <ThinkingDots label="Searching" />
              ) : (
                <>
                  <Globe className="h-4 w-4" />
                  <span>Search Web</span>
                </>
              )}
            </button>
          </form>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="text-xs text-[#A8B0AD]">Try:</span>
            {webSuggestions.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setWebQuery(s)}
                className="rounded-[8px] border border-[#2E3332] bg-[#121414] px-2.5 py-1 text-xs text-[#A8B0AD] transition-colors hover:border-[#B57BFF]/60 hover:text-[#F2F2F2]"
              >
                {s}
              </button>
            ))}
          </div>

          {webError && (
            <div className="mt-4 flex items-start gap-2.5 rounded-[12px] border border-[#B11235] bg-[#B11235]/15 px-4 py-3 text-sm text-[#FF6B81]">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{webError}</span>
            </div>
          )}
        </section>

        {webResult && (
          <section className="rounded-[12px] border border-[#2E3332] bg-[#1C1F1F] p-6 space-y-5">
            {webResult.fallbackNotice && (
              <div className="rounded-[10px] border border-[#B57BFF]/40 bg-[#121414] px-3.5 py-2.5 text-xs text-[#C9A0FF]">
                {webResult.fallbackNotice}
              </div>
            )}
            <div className="text-sm leading-relaxed text-[#F2F2F2] space-y-3 [&_h1]:text-lg [&_h1]:font-bold [&_h2]:text-base [&_h2]:font-bold [&_h2]:text-[#C9A0FF] [&_h3]:text-sm [&_h3]:font-bold [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:space-y-1.5 [&_ol]:list-decimal [&_ol]:pl-5 [&_ol]:space-y-1.5 [&_strong]:text-[#F2F2F2] [&_a]:text-[#C9A0FF] [&_a]:underline">
              <Markdown>{webResult.answer}</Markdown>
            </div>

            {webResult.sources.length > 0 && (
              <div className="border-t border-[#2E3332] pt-4">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[#6FCF97] mb-3">
                  Verified Google Search Sources ({webResult.sources.length})
                </h2>
                <div className="grid gap-2 sm:grid-cols-2">
                  {webResult.sources.map((src) => (
                    <a
                      key={src.uri}
                      href={src.uri}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between gap-3 rounded-[10px] border border-[#2E3332] bg-[#121414] px-3.5 py-2.5 text-sm text-[#F2F2F2] transition-colors hover:border-[#B57BFF] hover:text-[#C9A0FF]"
                    >
                      <span className="truncate font-medium">{src.title}</span>
                      <ExternalLink className="h-3.5 w-3.5 shrink-0 text-[#A8B0AD]" />
                    </a>
                  ))}
                </div>
              </div>
            )}

            {webResult.searchQueries.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 border-t border-[#2E3332] pt-3">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#A8B0AD]">
                  Queries:
                </span>
                {webResult.searchQueries.map((q) => (
                  <span
                    key={q}
                    className="rounded-[6px] border border-[#2E3332] bg-[#121414] px-2 py-0.5 text-xs text-[#A8B0AD]"
                  >
                    {q}
                  </span>
                ))}
              </div>
            )}
          </section>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <section className="rounded-[12px] border border-[#2E3332] bg-[#1C1F1F] p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#C9A0FF]">
              <MapPin className="h-4 w-4" />
              <span>Live Google Maps Grounding</span>
            </div>
            <h1 className="text-2xl font-bold text-[#F2F2F2]">
              Find Study Spots, Libraries &amp; Real-World Places
            </h1>
            <p className="text-sm leading-relaxed text-[#A8B0AD]">
              Discover up-to-date libraries, quiet cafes, university labs, bookstores, or geographic sites tied to your subject — with verified Google Maps place links.
            </p>
          </div>

          <div className="flex items-center gap-2">
            {coords ? (
              <div className="inline-flex items-center gap-2 rounded-[10px] border border-[#6FCF97]/50 bg-[#121414] px-3 py-2 text-xs font-semibold text-[#6FCF97]">
                <LocateFixed className="h-3.5 w-3.5" />
                <span className="tabular-nums">
                  {coords.lat}, {coords.lng}
                </span>
                <button
                  type="button"
                  onClick={() => setCoords(null)}
                  aria-label="Clear coordinates"
                  className="text-[#A8B0AD] hover:text-[#F2F2F2]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={locating}
                onClick={handleRequestGeolocation}
                className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#B57BFF]/50 bg-[#121414] px-3.5 py-2 text-xs font-semibold text-[#C9A0FF] transition-colors hover:border-[#B57BFF] disabled:opacity-50"
              >
                <LocateFixed className="h-3.5 w-3.5" />
                <span>{locating ? 'Locating...' : 'Use My Location'}</span>
              </button>
            )}
          </div>
        </div>

        <form onSubmit={handleRunMapsSearch} className="mt-5 space-y-3">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="relative sm:col-span-2">
              <MapPin className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#A8B0AD]" />
              <input
                type="text"
                value={mapsQuery}
                onChange={(e) => setMapsQuery(e.target.value)}
                placeholder='What are you looking for? (e.g., "Quiet libraries with Wi-Fi" or "Computer history museums")'
                className="w-full rounded-[12px] border border-[#2E3332] bg-[#121414] py-3 pl-10 pr-4 text-sm text-[#F2F2F2] placeholder-[#A8B0AD] focus:border-[#B57BFF] focus:outline-none"
              />
            </div>

            <input
              type="text"
              value={locationLabel}
              onChange={(e) => setLocationLabel(e.target.value)}
              placeholder="City or area (optional, e.g., Bengaluru)"
              className="rounded-[12px] border border-[#2E3332] bg-[#121414] px-3.5 py-3 text-sm text-[#F2F2F2] placeholder-[#A8B0AD] focus:border-[#B57BFF] focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-[#A8B0AD]">Try:</span>
              {mapsSuggestions.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setMapsQuery(s)}
                  className="rounded-[8px] border border-[#2E3332] bg-[#121414] px-2.5 py-1 text-xs text-[#A8B0AD] transition-colors hover:border-[#B57BFF]/60 hover:text-[#F2F2F2]"
                >
                  {s}
                </button>
              ))}
            </div>

            <button
              type="submit"
              disabled={!mapsQuery.trim() || mapsLoading}
              className="ws-lift inline-flex items-center justify-center gap-2 rounded-[12px] bg-[#1F6F43] px-5 py-2.5 text-sm font-semibold text-[#F2F2F2] transition-colors hover:bg-[#268551] disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              {mapsLoading ? (
                <ThinkingDots label="Finding places" />
              ) : (
                <>
                  <MapPin className="h-4 w-4" />
                  <span>Find on Maps</span>
                </>
              )}
            </button>
          </div>
        </form>

        {mapsError && (
          <div className="mt-4 flex items-start gap-2.5 rounded-[12px] border border-[#B11235] bg-[#B11235]/15 px-4 py-3 text-sm text-[#FF6B81]">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{mapsError}</span>
          </div>
        )}
      </section>

      {mapsResult && (
        <section className="rounded-[12px] border border-[#2E3332] bg-[#1C1F1F] p-6 space-y-5">
          {mapsResult.fallbackNotice && (
            <div className="rounded-[10px] border border-[#B57BFF]/40 bg-[#121414] px-3.5 py-2.5 text-xs text-[#C9A0FF]">
              {mapsResult.fallbackNotice}
            </div>
          )}
          <div className="text-sm leading-relaxed text-[#F2F2F2] space-y-3 [&_h1]:text-lg [&_h1]:font-bold [&_h2]:text-base [&_h2]:font-bold [&_h2]:text-[#C9A0FF] [&_h3]:text-sm [&_h3]:font-bold [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:space-y-1.5 [&_ol]:list-decimal [&_ol]:pl-5 [&_ol]:space-y-1.5 [&_strong]:text-[#F2F2F2] [&_a]:text-[#C9A0FF] [&_a]:underline">
            <Markdown>{mapsResult.answer}</Markdown>
          </div>

          {/* Mandatory Google Maps place & review links extracted from groundingChunks */}
          {mapsResult.places.length > 0 && (
            <div className="border-t border-[#2E3332] pt-4">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[#6FCF97] mb-3">
                Google Maps Places &amp; Reviews ({mapsResult.places.length})
              </h2>
              <div className="grid gap-3 sm:grid-cols-2">
                {mapsResult.places.map((place) => (
                  <div
                    key={place.uri}
                    className="rounded-[10px] border border-[#2E3332] bg-[#121414] p-3.5 space-y-2"
                  >
                    <a
                      href={place.uri}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between gap-2 text-sm font-semibold text-[#F2F2F2] hover:text-[#C9A0FF]"
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <MapPin className="h-4 w-4 shrink-0 text-[#6FCF97]" />
                        <span className="truncate">{place.title}</span>
                      </span>
                      <ExternalLink className="h-3.5 w-3.5 shrink-0 text-[#A8B0AD]" />
                    </a>

                    {place.reviewSnippets.length > 0 && (
                      <div className="space-y-1.5 border-t border-[#2E3332] pt-2">
                        {place.reviewSnippets.map((rev) => (
                          <a
                            key={rev.uri}
                            href={rev.uri}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="block rounded-[8px] bg-[#1C1F1F] px-2.5 py-1.5 text-xs text-[#A8B0AD] hover:text-[#C9A0FF]"
                          >
                            <span className="font-medium text-[#C9A0FF]">
                              {rev.title}
                            </span>
                            {rev.snippet ? ` — ${rev.snippet}` : ''}
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
