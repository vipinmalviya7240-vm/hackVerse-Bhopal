'use client';

import { useState } from 'react';
import { Globe, MapPin, Sparkles } from 'lucide-react';
import type { Concept, LanguageMode } from '@/lib/types';
import SemanticSearchPanel from './SemanticSearchPanel';
import GroundedResearchPanel from './GroundedResearchPanel';

interface SearchHubProps {
  sourceTitle: string;
  concepts: Concept[];
  notesText: string;
  language: LanguageMode;
  onAskBuddyAboutConcept?: (concept: Concept) => void;
}

type SearchHubMode = 'semantic' | 'web' | 'maps';

export default function SearchHub({
  sourceTitle,
  concepts,
  notesText,
  language,
  onAskBuddyAboutConcept,
}: SearchHubProps) {
  const [subMode, setSubMode] = useState<SearchHubMode>('semantic');

  return (
    <div className="mx-auto max-w-[1000px] px-6 pt-6 pb-8 space-y-6">
      {/* Compact 3-Mode Research & Match Switcher */}
      <div
        role="tablist"
        aria-label="Search and grounding modes"
        className="inline-flex flex-wrap items-center gap-1.5 rounded-[12px] border border-[#2E3332] bg-[#1C1F1F] p-1.5"
      >
        <button
          type="button"
          role="tab"
          aria-selected={subMode === 'semantic'}
          onClick={() => setSubMode('semantic')}
          className={`inline-flex items-center gap-2 rounded-[9px] px-3.5 py-2 text-xs font-semibold transition-colors ${
            subMode === 'semantic'
              ? 'bg-[#7C3AED] text-[#F2F2F2]'
              : 'text-[#A8B0AD] hover:text-[#F2F2F2]'
          }`}
        >
          <Sparkles className="h-3.5 w-3.5" />
          <span>Smart Match (Embeddings)</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={subMode === 'web'}
          onClick={() => setSubMode('web')}
          className={`inline-flex items-center gap-2 rounded-[9px] px-3.5 py-2 text-xs font-semibold transition-colors ${
            subMode === 'web'
              ? 'bg-[#7C3AED] text-[#F2F2F2]'
              : 'text-[#A8B0AD] hover:text-[#F2F2F2]'
          }`}
        >
          <Globe className="h-3.5 w-3.5" />
          <span>Google Search</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={subMode === 'maps'}
          onClick={() => setSubMode('maps')}
          className={`inline-flex items-center gap-2 rounded-[9px] px-3.5 py-2 text-xs font-semibold transition-colors ${
            subMode === 'maps'
              ? 'bg-[#7C3AED] text-[#F2F2F2]'
              : 'text-[#A8B0AD] hover:text-[#F2F2F2]'
          }`}
        >
          <MapPin className="h-3.5 w-3.5" />
          <span>Study Spots (Maps)</span>
        </button>
      </div>

      {subMode === 'semantic' ? (
        <div className="[&>div]:px-0 [&>div]:py-0">
          <SemanticSearchPanel
            sourceTitle={sourceTitle}
            concepts={concepts}
            notesText={notesText}
            onAskBuddyAboutConcept={onAskBuddyAboutConcept}
          />
        </div>
      ) : (
        <GroundedResearchPanel
          mode={subMode}
          sourceTitle={sourceTitle}
          concepts={concepts}
          language={language}
        />
      )}
    </div>
  );
}
