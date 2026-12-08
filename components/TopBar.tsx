'use client';

import type { StudyStage } from '@/lib/types';

interface TopBarProps {
  activeStage: StudyStage;
  hasSession: boolean;
  weakCount: number;
  onSelectStage: (stage: StudyStage) => void;
  onPrimaryAction: () => void;
}

const CORE_TABS: Array<{ id: StudyStage; label: string }> = [
  { id: 'input', label: 'Study' },
  { id: 'diagnostic', label: 'Quiz' },
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'buddy', label: 'Ask Buddy' },
  { id: 'revision', label: 'Revision' },
];

const LAB_TABS: Array<{ id: StudyStage; label: string }> = [
  { id: 'docs', label: 'Docs' },
  { id: 'search', label: 'Search' },
  { id: 'voice', label: 'Voice' },
  { id: 'translate', label: 'Translate' },
  { id: 'arena', label: '3D Arena' },
];

export default function TopBar({
  activeStage,
  hasSession,
  weakCount,
  onSelectStage,
  onPrimaryAction,
}: TopBarProps) {
  function renderTabButton(tab: { id: StudyStage; label: string }) {
    const isActive =
      activeStage === tab.id ||
      (tab.id === 'dashboard' && activeStage === 'remediation');

    return (
      <button
        key={tab.id}
        type="button"
        onClick={() => onSelectStage(tab.id)}
        className={`relative px-3.5 py-3 text-sm font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B57BFF] rounded-t-[10px] ${
          isActive
            ? 'text-[#C9A0FF] font-semibold'
            : 'text-[#A8B0AD] hover:text-[#F2F2F2]'
        }`}
      >
        <span>
          {tab.label}
          {tab.id === 'revision' && hasSession && weakCount > 0
            ? ` (${weakCount})`
            : ''}
        </span>
        {isActive && (
          <span
            aria-hidden="true"
            className="absolute inset-x-0 bottom-0 h-[3px] rounded-t-full bg-[#B57BFF]"
          />
        )}
      </button>
    );
  }

  return (
    <header className="sticky top-0 z-30 border-b border-[#2E3332] bg-[#121414]">
      <div className="mx-auto max-w-[1280px] px-6 pt-5 pb-0">
        {/* Top Row: WeakSpot + One-Line Tagline + Primary Action */}
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4">
          <div className="min-w-0">
            <button
              type="button"
              onClick={() => onSelectStage(hasSession ? 'dashboard' : 'input')}
              className="text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B57BFF] rounded-md"
            >
              <span className="flex items-center gap-2 text-2xl font-bold tracking-tight text-[#F2F2F2]">
                <span>WeakSpot</span>
                <span
                  aria-hidden="true"
                  className="inline-block h-2.5 w-2.5 rounded-full bg-[#B57BFF]"
                />
              </span>
              <span className="block text-sm text-[#A8B0AD]">
                Find conceptual gaps, fix misconceptions, and lock in mastery.
              </span>
            </button>
          </div>

          <button
            type="button"
            onClick={onPrimaryAction}
            className="ws-lift rounded-[12px] bg-[#1F6F43] px-4 py-2.5 text-sm font-semibold text-[#F2F2F2] transition-colors hover:bg-[#268551] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B57BFF] focus-visible:ring-offset-2 focus-visible:ring-offset-[#121414]"
          >
            {hasSession ? 'New Session' : 'Load Demo Notes'}
          </button>
        </div>

        {/* Cockpit Navigation */}
        <nav
          aria-label="WeakSpot navigation"
          className="flex items-center gap-1 overflow-x-auto"
        >
          {CORE_TABS.map(renderTabButton)}
          <span
            aria-hidden="true"
            className="mx-2 h-4 w-px shrink-0 bg-[#2E3332]"
          />
          {LAB_TABS.map(renderTabButton)}
        </nav>
      </div>
    </header>
  );
}
