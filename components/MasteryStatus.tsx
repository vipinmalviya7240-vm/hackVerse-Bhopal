'use client';

import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Circle,
  HelpCircle,
  MinusCircle,
} from 'lucide-react';
import type { ConfidenceFlag, MasteryLevel } from '@/lib/types';

interface MasteryStatusProps {
  level: MasteryLevel;
  confidenceFlag?: ConfidenceFlag;
}

const CONFIG: Record<
  MasteryLevel,
  { label: string; colorClass: string; Icon: typeof AlertCircle }
> = {
  weak: {
    label: 'Weak',
    colorClass: 'text-[#FF6B81]',
    Icon: AlertCircle,
  },
  okay: {
    label: 'Okay',
    colorClass: 'text-[#A8B0AD]',
    Icon: MinusCircle,
  },
  strong: {
    label: 'Strong',
    colorClass: 'text-[#6FCF97]',
    Icon: CheckCircle2,
  },
  unassessed: {
    label: 'Not tested',
    colorClass: 'text-[#A8B0AD]',
    Icon: Circle,
  },
};

export default function MasteryStatus({
  level,
  confidenceFlag,
}: MasteryStatusProps) {
  const { label, colorClass, Icon } = CONFIG[level];

  return (
    <span className="inline-flex flex-wrap items-center gap-2.5 whitespace-nowrap shrink-0">
      <span
        className={`inline-flex items-center gap-1.5 text-sm font-semibold ${colorClass}`}
      >
        <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>{label}</span>
      </span>

      {confidenceFlag === 'misconception' && (
        <span className="inline-flex items-center gap-1.5 rounded-[8px] bg-[#B11235] px-2.5 py-0.5 text-xs font-semibold text-[#F2F2F2]">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Misconception</span>
        </span>
      )}

      {confidenceFlag === 'lucky_guess' && (
        <span className="inline-flex items-center gap-1.5 rounded-[8px] border border-[#2E3332] bg-[#121414] px-2.5 py-0.5 text-xs font-medium text-[#A8B0AD]">
          <HelpCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Guessed · not Strong</span>
        </span>
      )}
    </span>
  );
}
