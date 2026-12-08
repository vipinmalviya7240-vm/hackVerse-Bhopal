'use client';

import { useEffect, useRef, useState } from 'react';
import Markdown from 'react-markdown';
import {
  AlertCircle,
  MessageSquare,
  RefreshCw,
  Send,
  User,
} from 'lucide-react';
import type { ChatMessage, Concept, LanguageMode } from '@/lib/types';
import ThinkingDots from './ThinkingDots';

interface AskBuddyPanelProps {
  messages: ChatMessage[];
  weakestConcept: Concept | null;
  language: LanguageMode;
  isSending: boolean;
  errorMessage: string | null;
  onSendMessage: (text: string) => void;
  onRetryLastMessage?: () => void;
}

export default function AskBuddyPanel({
  messages,
  weakestConcept,
  language,
  isSending,
  errorMessage,
  onSendMessage,
  onRetryLastMessage,
}: AskBuddyPanelProps) {
  const [draft, setDraft] = useState('');
  const scrollEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, isSending]);

  function submitDraft() {
    const trimmed = draft.trim();
    if (!trimmed || isSending) return;
    setDraft('');
    onSendMessage(trimmed);
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      submitDraft();
    }
  }

  const quickPrompts =
    language === 'hinglish'
      ? [
          weakestConcept
            ? `${weakestConcept.title} ko simple steps mein samjhao`
            : 'Sabse tough concept simple mein samjhao',
          'Current question par ek hint do (answer mat batana)',
        ]
      : [
          weakestConcept
            ? `Walk me through ${weakestConcept.title} in small steps`
            : 'Explain the trickiest concept step by step',
          'Give me a hint on my unattempted question',
        ];

  return (
    <section
      aria-label="Ask Buddy study tutor"
      className="flex flex-col rounded-[12px] border border-[#2E3332] bg-[#1C1F1F] overflow-hidden"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2E3332] px-6 py-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <MessageSquare className="h-5 w-5 text-[#C9A0FF] shrink-0" />
            <h2 className="text-lg font-bold text-[#F2F2F2]">Ask Buddy</h2>
          </div>
          <p className="mt-0.5 text-sm text-[#A8B0AD]">
            {weakestConcept
              ? `Focus: ${weakestConcept.title}`
              : 'Context-aware Gemini tutor'}{' '}
            · Chat never alters mastery scores
          </p>
        </div>
      </div>

      {/* Messages Feed: Clearly Distinct User vs Buddy Messages */}
      <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5 min-h-[380px] max-h-[580px]">
        {messages.map((msg) => {
          const isStudent = msg.role === 'student';
          return (
            <div
              key={msg.id}
              className={`flex flex-col ${
                isStudent ? 'items-end' : 'items-start'
              }`}
            >
              <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#A8B0AD]">
                {isStudent ? (
                  <>
                    <span>You</span>
                    <User className="h-3.5 w-3.5 text-[#C9A0FF]" />
                  </>
                ) : (
                  <>
                    <MessageSquare className="h-3.5 w-3.5 text-[#C9A0FF]" />
                    <span>Ask Buddy</span>
                  </>
                )}
              </div>

              <div
                className={`max-w-[88%] rounded-[12px] px-5 py-3.5 text-base leading-relaxed ${
                  isStudent
                    ? 'bg-[#7C3AED] text-[#F2F2F2]'
                    : 'border border-[#2E3332] border-l-4 border-l-[#B57BFF] bg-[#121414] text-[#F2F2F2]'
                }`}
              >
                {isStudent ? (
                  <p className="whitespace-pre-wrap">{msg.content}</p>
                ) : (
                  <div className="prose prose-invert max-w-none prose-p:my-1.5 prose-ul:my-1.5 prose-li:my-1 prose-strong:text-[#F2F2F2] text-[#F2F2F2]">
                    <Markdown>{msg.content}</Markdown>
                  </div>
                )}
              </div>
            </div>
          );
        })}

        {isSending && (
          <div className="inline-flex rounded-[12px] border border-[#B57BFF]/35 bg-[#121414] px-4 py-2.5">
            <ThinkingDots label="Thinking..." />
          </div>
        )}

        {errorMessage && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-[#2E3332] border-l-4 border-l-[#B11235] bg-[#121414] px-4 py-3 text-sm text-[#FF6B81]"
          >
            <div className="flex items-start gap-2.5 min-w-0 flex-1">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#FF6B81]" />
              <span>{errorMessage}</span>
            </div>
            {onRetryLastMessage && !isSending && (
              <button
                type="button"
                onClick={onRetryLastMessage}
                className="ws-lift inline-flex items-center gap-1.5 rounded-[10px] border border-[#B57BFF]/45 bg-[#1C1F1F] px-3 py-1.5 text-xs font-semibold text-[#C9A0FF] hover:border-[#B57BFF] hover:bg-[#B57BFF]/10 whitespace-nowrap shrink-0"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Retry</span>
              </button>
            )}
          </div>
        )}

        <div ref={scrollEndRef} />
      </div>

      {/* Quick Starters */}
      {messages.length <= 2 && !isSending && (
        <div className="flex flex-wrap gap-2 border-t border-[#2E3332] bg-[#121414] px-6 py-3">
          {quickPrompts.map((promptText, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => onSendMessage(promptText)}
              className="ws-lift rounded-[10px] border border-[#2E3332] bg-[#1C1F1F] px-3.5 py-2 text-left text-sm text-[#F2F2F2] hover:border-[#B57BFF] hover:text-[#C9A0FF]"
            >
              {promptText}
            </button>
          ))}
        </div>
      )}

      {/* Composer */}
      <div className="border-t border-[#2E3332] bg-[#1C1F1F] p-4">
        <div className="flex items-end gap-3">
          <textarea
            rows={2}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={isSending}
            placeholder={
              language === 'hinglish'
                ? 'Koi doubt ya hint poochho (Enter to send)...'
                : 'Ask a doubt or request a hint (Enter to send)...'
            }
            className="flex-1 resize-none rounded-[12px] border border-[#2E3332] bg-[#121414] px-4 py-3 text-base text-[#F2F2F2] placeholder:text-[#A8B0AD]/60 focus:border-[#B57BFF] focus:outline-none"
          />
          <button
            type="button"
            disabled={isSending || !draft.trim()}
            onClick={submitDraft}
            aria-label="Send message to Ask Buddy"
            className="ws-lift inline-flex h-12 px-5 shrink-0 items-center justify-center gap-2 rounded-[12px] bg-[#7C3AED] text-sm font-semibold text-[#F2F2F2] hover:bg-[#8B5CF6] disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B57BFF]"
          >
            <Send className="h-4 w-4" />
            <span>Send</span>
          </button>
        </div>
      </div>
    </section>
  );
}
