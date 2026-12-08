'use client';

interface ThinkingDotsProps {
  label?: string;
}

export default function ThinkingDots({ label = 'Thinking...' }: ThinkingDotsProps) {
  return (
    <span
      role="status"
      aria-live="polite"
      className="inline-flex items-center gap-2.5 text-sm font-medium text-[#F2F2F2]"
    >
      <span className="inline-flex items-center gap-1" aria-hidden="true">
        <span className="ws-thinking-dot" />
        <span className="ws-thinking-dot ws-thinking-dot-2" />
        <span className="ws-thinking-dot ws-thinking-dot-3" />
      </span>
      <span>{label}</span>
    </span>
  );
}
