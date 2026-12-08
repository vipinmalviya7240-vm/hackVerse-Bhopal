'use client';

import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Mic,
  MicOff,
  PhoneOff,
  Send,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { buildWsUrl, PcmAudioPlayer, PcmMicStreamer } from '@/lib/audio-pcm';
import type { Concept, LanguageMode } from '@/lib/types';

interface LiveVoicePanelProps {
  sourceTitle: string;
  concepts: Concept[];
  language: LanguageMode;
}

interface VoiceTurn {
  id: string;
  speaker: 'you' | 'buddy';
  text: string;
}

const VOICE_OPTIONS = [
  { id: 'Zephyr', label: 'Zephyr', hint: 'Bright & clear' },
  { id: 'Puck', label: 'Puck', hint: 'Upbeat & friendly' },
  { id: 'Kore', label: 'Kore', hint: 'Calm & structured' },
  { id: 'Charon', label: 'Charon', hint: 'Deep & steady' },
  { id: 'Fenrir', label: 'Fenrir', hint: 'Energetic & bold' },
] as const;

export default function LiveVoicePanel({
  sourceTitle,
  concepts,
  language,
}: LiveVoicePanelProps) {
  const [selectedVoice, setSelectedVoice] = useState<string>('Zephyr');
  const [status, setStatus] = useState<'idle' | 'connecting' | 'live'>('idle');
  const [isMicMuted, setIsMicMuted] = useState(false);
  const [isSpeakerMuted, setIsSpeakerMuted] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [turns, setTurns] = useState<VoiceTurn[]>([]);
  const [liveInputDraft, setLiveInputDraft] = useState('');
  const [liveOutputDraft, setLiveOutputDraft] = useState('');
  const [textFollowUp, setTextFollowUp] = useState('');

  const wsRef = useRef<WebSocket | null>(null);
  const micRef = useRef<PcmMicStreamer | null>(null);
  const playerRef = useRef<PcmAudioPlayer | null>(null);
  const isMicMutedRef = useRef(false);
  const isSpeakerMutedRef = useRef(false);
  const turnSeqRef = useRef(0);
  const inputDraftRef = useRef('');
  const outputDraftRef = useRef('');
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    isMicMutedRef.current = isMicMuted;
  }, [isMicMuted]);

  useEffect(() => {
    isSpeakerMutedRef.current = isSpeakerMuted;
  }, [isSpeakerMuted]);

  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [turns, liveInputDraft, liveOutputDraft]);

  function flushDrafts() {
    const inText = inputDraftRef.current.trim();
    const outText = outputDraftRef.current.trim();
    if (inText || outText) {
      setTurns((prev) => {
        const next = [...prev];
        if (inText) {
          turnSeqRef.current += 1;
          next.push({ id: `turn_${turnSeqRef.current}`, speaker: 'you', text: inText });
        }
        if (outText) {
          turnSeqRef.current += 1;
          next.push({ id: `turn_${turnSeqRef.current}`, speaker: 'buddy', text: outText });
        }
        return next;
      });
    }
    inputDraftRef.current = '';
    outputDraftRef.current = '';
    setLiveInputDraft('');
    setLiveOutputDraft('');
  }

  function stopSession() {
    if (micRef.current) {
      micRef.current.stop();
      micRef.current = null;
    }
    if (wsRef.current) {
      try {
        if (wsRef.current.readyState === WebSocket.OPEN) {
          wsRef.current.send(JSON.stringify({ type: 'stop' }));
        }
        wsRef.current.close();
      } catch {
        // Ignore teardown error
      }
      wsRef.current = null;
    }
    if (playerRef.current) {
      playerRef.current.interrupt();
    }
    flushDrafts();
    setMicLevel(0);
    setStatus('idle');
  }

  useEffect(() => {
    return () => {
      if (micRef.current) {
        micRef.current.stop();
        micRef.current = null;
      }
      if (wsRef.current) {
        try {
          wsRef.current.close();
        } catch {
          // Ignore
        }
        wsRef.current = null;
      }
      if (playerRef.current) {
        playerRef.current.dispose();
        playerRef.current = null;
      }
    };
  }, []);

  function buildContextString(): string {
    if (!sourceTitle && concepts.length === 0) return '';
    const weakList = concepts
      .filter((c) => c.mastery === 'weak')
      .map((c) => `${c.title} (${c.confidenceFlag === 'misconception' ? 'Misconception' : 'Weak'})`);
    const lines = [
      sourceTitle ? `Study Topic: ${sourceTitle}` : '',
      concepts.length > 0
        ? `Concepts: ${concepts.map((c) => `${c.title} [${c.mastery}]`).join(', ')}`
        : '',
      weakList.length > 0 ? `Priority Weak Spots: ${weakList.join('; ')}` : '',
    ];
    return lines.filter(Boolean).join('\n');
  }

  async function startSession() {
    setErrorMsg(null);
    setStatus('connecting');

    try {
      if (!playerRef.current) {
        playerRef.current = new PcmAudioPlayer();
      }

      const ws = new WebSocket(buildWsUrl('/ws/live-voice'));
      wsRef.current = ws;

      ws.onopen = () => {
        ws.send(
          JSON.stringify({
            type: 'start',
            voiceName: selectedVoice,
            language,
            studyContext: buildContextString(),
          })
        );
      };

      ws.onmessage = async (event) => {
        let msg: Record<string, unknown>;
        try {
          msg = JSON.parse(String(event.data)) as Record<string, unknown>;
        } catch {
          return;
        }

        if (msg.type === 'ready') {
          try {
            const mic = new PcmMicStreamer();
            micRef.current = mic;
            await mic.start((b64, level) => {
              if (isMicMutedRef.current) {
                setMicLevel(0);
                return;
              }
              setMicLevel(level);
              if (ws.readyState === WebSocket.OPEN) {
                ws.send(JSON.stringify({ type: 'audio', data: b64 }));
              }
            });
            if (wsRef.current !== ws || ws.readyState !== WebSocket.OPEN) {
              mic.stop();
              if (micRef.current === mic) micRef.current = null;
              return;
            }
            setStatus('live');
          } catch (micErr) {
            setErrorMsg(
              micErr instanceof Error
                ? micErr.message
                : 'Microphone permission was denied.'
            );
            stopSession();
          }
          return;
        }

        if (msg.type === 'audio' && typeof msg.data === 'string') {
          if (!isSpeakerMutedRef.current) {
            playerRef.current?.playBase64Pcm24k(msg.data);
          }
          return;
        }

        if (msg.type === 'interrupted') {
          playerRef.current?.interrupt();
          return;
        }

        if (msg.type === 'input_transcript' && typeof msg.text === 'string') {
          inputDraftRef.current += msg.text;
          setLiveInputDraft(inputDraftRef.current);
          return;
        }

        if (msg.type === 'output_transcript' && typeof msg.text === 'string') {
          outputDraftRef.current += msg.text;
          setLiveOutputDraft(outputDraftRef.current);
          return;
        }

        if (msg.type === 'turn_complete') {
          flushDrafts();
          return;
        }

        if (msg.type === 'error') {
          setErrorMsg(
            typeof msg.message === 'string'
              ? msg.message
              : 'Live Voice session hit an error.'
          );
          stopSession();
          return;
        }

        if (msg.type === 'closed') {
          stopSession();
        }
      };

      ws.onerror = () => {
        setErrorMsg('Could not establish a real-time WebSocket connection.');
        stopSession();
      };

      ws.onclose = () => {
        if (micRef.current) {
          micRef.current.stop();
          micRef.current = null;
        }
        setMicLevel(0);
        setStatus('idle');
      };
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to start Live Voice Tutor.'
      );
      stopSession();
    }
  }

  function handleSendTypedPrompt(e: React.FormEvent) {
    e.preventDefault();
    const clean = textFollowUp.trim();
    if (!clean || status !== 'live' || !wsRef.current) return;
    if (wsRef.current.readyState !== WebSocket.OPEN) return;

    turnSeqRef.current += 1;
    setTurns((prev) => [
      ...prev,
      { id: `turn_${turnSeqRef.current}`, speaker: 'you', text: clean },
    ]);
    wsRef.current.send(JSON.stringify({ type: 'text', text: clean }));
    setTextFollowUp('');
  }

  const weakConcepts = concepts.filter((c) => c.mastery === 'weak');
  const meterBars = [0.25, 0.5, 0.85, 1.0, 0.85, 0.5, 0.25];

  return (
    <div className="mx-auto max-w-[960px] px-6 py-8 space-y-6">
      {/* Header Card */}
      <section className="rounded-[12px] border border-[#2E3332] bg-[#1C1F1F] p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#C9A0FF]">
              <Mic className="h-4 w-4" />
              <span>Real-Time Spoken Tutor · Gemini Live</span>
            </div>
            <h1 className="text-2xl font-bold text-[#F2F2F2]">
              Voice Study Conversation
            </h1>
            <p className="text-sm leading-relaxed text-[#A8B0AD]">
              Talk through tough concepts hands-free. Interrupt naturally mid-sentence whenever you want a simpler example or a hint.
              {sourceTitle
                ? ` Currently grounded in "${sourceTitle}" (${weakConcepts.length} weak concept${weakConcepts.length === 1 ? '' : 's'}).`
                : ' Load notes on the Study tab anytime to ground voice tutoring in your material.'}
            </p>
          </div>

          <div className="flex items-center gap-2">
            {status === 'idle' ? (
              <button
                type="button"
                onClick={startSession}
                className="ws-lift inline-flex items-center gap-2 rounded-[12px] bg-[#1F6F43] px-5 py-3 text-sm font-semibold text-[#F2F2F2] transition-colors hover:bg-[#268551]"
              >
                <Mic className="h-4 w-4" />
                <span>Start Voice Call</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={stopSession}
                className="ws-lift inline-flex items-center gap-2 rounded-[12px] bg-[#B11235] px-5 py-3 text-sm font-semibold text-[#F2F2F2] transition-colors hover:bg-[#c81940]"
              >
                <PhoneOff className="h-4 w-4" />
                <span>{status === 'connecting' ? 'Cancel' : 'End Call'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Voice Picker & Audio Controls */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-[#2E3332] pt-5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#A8B0AD] mr-1">
              Voice
            </span>
            {VOICE_OPTIONS.map((v) => (
              <button
                key={v.id}
                type="button"
                disabled={status !== 'idle'}
                onClick={() => setSelectedVoice(v.id)}
                className={`rounded-[10px] border px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-60 ${
                  selectedVoice === v.id
                    ? 'border-[#B57BFF] bg-[#7C3AED]/20 text-[#C9A0FF]'
                    : 'border-[#2E3332] bg-[#121414] text-[#A8B0AD] hover:text-[#F2F2F2]'
                }`}
                title={v.hint}
              >
                {v.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={status !== 'live'}
              onClick={() => setIsMicMuted((m) => !m)}
              className={`inline-flex items-center gap-1.5 rounded-[10px] border px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-45 ${
                isMicMuted
                  ? 'border-[#B11235] bg-[#B11235]/20 text-[#FF6B81]'
                  : 'border-[#2E3332] bg-[#121414] text-[#F2F2F2] hover:border-[#B57BFF]'
              }`}
            >
              {isMicMuted ? (
                <>
                  <MicOff className="h-3.5 w-3.5" />
                  <span>Mic Muted</span>
                </>
              ) : (
                <>
                  <Mic className="h-3.5 w-3.5 text-[#6FCF97]" />
                  <span>Mic On</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                const next = !isSpeakerMuted;
                setIsSpeakerMuted(next);
                if (next) playerRef.current?.interrupt();
              }}
              className={`inline-flex items-center gap-1.5 rounded-[10px] border px-3 py-1.5 text-xs font-semibold transition-colors ${
                isSpeakerMuted
                  ? 'border-[#B11235] bg-[#B11235]/20 text-[#FF6B81]'
                  : 'border-[#2E3332] bg-[#121414] text-[#F2F2F2] hover:border-[#B57BFF]'
              }`}
            >
              {isSpeakerMuted ? (
                <>
                  <VolumeX className="h-3.5 w-3.5" />
                  <span>Audio Muted</span>
                </>
              ) : (
                <>
                  <Volume2 className="h-3.5 w-3.5 text-[#C9A0FF]" />
                  <span>Speaker On</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Reactive Audio Input Bar */}
        <div className="mt-5 flex items-center justify-between gap-4 rounded-[12px] border border-[#2E3332] bg-[#121414] px-4 py-3">
          <div className="text-sm font-medium text-[#F2F2F2]">
            {status === 'idle' && 'Ready when you are — click Start Voice Call to talk.'}
            {status === 'connecting' && 'Connecting microphone and Gemini Live voice stream...'}
            {status === 'live' &&
              (isMicMuted
                ? 'Connected (Microphone muted)'
                : 'Listening live — speak naturally or interrupt anytime.')}
          </div>
          <div
            className="flex h-7 items-end gap-1"
            aria-label="Microphone level"
          >
            {meterBars.map((weight, idx) => {
              const h =
                status === 'live' && !isMicMuted
                  ? Math.max(4, Math.round(4 + micLevel * weight * 24))
                  : 4;
              return (
                <span
                  key={idx}
                  style={{ height: `${h}px` }}
                  className={`w-1.5 rounded-full transition-[height] duration-75 ${
                    status === 'live' && !isMicMuted
                      ? 'bg-[#B57BFF]'
                      : 'bg-[#2E3332]'
                  }`}
                />
              );
            })}
          </div>
        </div>

        {errorMsg && (
          <div className="mt-4 flex items-start gap-2.5 rounded-[12px] border border-[#B11235] bg-[#B11235]/15 px-4 py-3 text-sm text-[#FF6B81]">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}
      </section>

      {/* Live Transcript */}
      <section className="rounded-[12px] border border-[#2E3332] bg-[#1C1F1F] p-6">
        <div className="flex items-center justify-between gap-2 pb-4 border-b border-[#2E3332]">
          <h2 className="text-base font-bold text-[#F2F2F2]">
            Live Conversation Transcript
          </h2>
          {turns.length > 0 && (
            <button
              type="button"
              onClick={() => setTurns([])}
              className="text-xs font-medium text-[#A8B0AD] hover:text-[#F2F2F2]"
            >
              Clear transcript
            </button>
          )}
        </div>

        <div className="mt-4 max-h-[360px] space-y-3 overflow-y-auto pr-1">
          {turns.length === 0 && !liveInputDraft && !liveOutputDraft ? (
            <div className="rounded-[12px] border border-dashed border-[#2E3332] bg-[#121414] px-5 py-10 text-center text-sm text-[#A8B0AD]">
              Your spoken questions and Buddy&apos;s spoken answers will appear here in real time.
            </div>
          ) : (
            <>
              {turns.map((t) => (
                <div
                  key={t.id}
                  className={`flex ${
                    t.speaker === 'you' ? 'justify-end' : 'justify-start'
                  }`}
                >
                  <div
                    className={`max-w-[82%] rounded-[12px] px-4 py-3 text-sm leading-relaxed ${
                      t.speaker === 'you'
                        ? 'bg-[#7C3AED] text-[#F2F2F2]'
                        : 'border border-[#2E3332] bg-[#121414] text-[#F2F2F2]'
                    }`}
                  >
                    <div className="mb-1 text-[11px] font-semibold uppercase tracking-wider opacity-75">
                      {t.speaker === 'you' ? 'You' : `Voice Buddy (${selectedVoice})`}
                    </div>
                    <p>{t.text}</p>
                  </div>
                </div>
              ))}

              {liveInputDraft && (
                <div className="flex justify-end">
                  <div className="max-w-[82%] rounded-[12px] bg-[#7C3AED]/70 px-4 py-3 text-sm text-[#F2F2F2]">
                    <div className="mb-1 text-[11px] font-semibold uppercase tracking-wider opacity-75">
                      You (speaking)
                    </div>
                    <p>{liveInputDraft}</p>
                  </div>
                </div>
              )}

              {liveOutputDraft && (
                <div className="flex justify-start">
                  <div className="max-w-[82%] rounded-[12px] border border-[#B57BFF]/50 bg-[#121414] px-4 py-3 text-sm text-[#F2F2F2]">
                    <div className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-[#C9A0FF]">
                      Voice Buddy (speaking)
                    </div>
                    <p>{liveOutputDraft}</p>
                  </div>
                </div>
              )}
              <div ref={transcriptEndRef} />
            </>
          )}
        </div>

        {/* Optional typed nudge during live voice session */}
        <form
          onSubmit={handleSendTypedPrompt}
          className="mt-4 flex items-center gap-2 border-t border-[#2E3332] pt-4"
        >
          <input
            type="text"
            value={textFollowUp}
            onChange={(e) => setTextFollowUp(e.target.value)}
            disabled={status !== 'live'}
            placeholder={
              status === 'live'
                ? 'Or type a formula / term to ask Voice Buddy aloud...'
                : 'Start a voice call to send live spoken or typed prompts'
            }
            className="flex-1 rounded-[10px] border border-[#2E3332] bg-[#121414] px-3.5 py-2.5 text-sm text-[#F2F2F2] placeholder-[#A8B0AD] focus:border-[#B57BFF] focus:outline-none disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={status !== 'live' || !textFollowUp.trim()}
            className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#7C3AED] px-4 py-2.5 text-sm font-semibold text-[#F2F2F2] transition-colors hover:bg-[#6D28D9] disabled:opacity-45"
          >
            <Send className="h-4 w-4" />
            <span>Send</span>
          </button>
        </form>
      </section>
    </div>
  );
}
