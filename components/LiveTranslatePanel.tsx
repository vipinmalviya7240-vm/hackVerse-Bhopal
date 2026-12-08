'use client';

import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Globe,
  Mic,
  MicOff,
  PhoneOff,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { buildWsUrl, PcmAudioPlayer, PcmMicStreamer } from '@/lib/audio-pcm';

interface TranslationPair {
  id: string;
  sourceText: string;
  translatedText: string;
  targetLabel: string;
}

const TARGET_LANGUAGES = [
  { code: 'hi', label: 'Hindi (हिन्दी)' },
  { code: 'en', label: 'English' },
  { code: 'es', label: 'Spanish (Español)' },
  { code: 'fr', label: 'French (Français)' },
  { code: 'de', label: 'German (Deutsch)' },
  { code: 'ja', label: 'Japanese (日本語)' },
  { code: 'zh', label: 'Mandarin (中文)' },
  { code: 'ar', label: 'Arabic (العربية)' },
  { code: 'pt', label: 'Portuguese (Português)' },
  { code: 'ko', label: 'Korean (한국어)' },
] as const;

const INTERPRETER_VOICES = [
  { id: 'mirror', label: 'Mirror Speaker Voice' },
  { id: 'Zephyr', label: 'Zephyr (Preset)' },
  { id: 'Puck', label: 'Puck (Preset)' },
  { id: 'Kore', label: 'Kore (Preset)' },
] as const;

export default function LiveTranslatePanel() {
  const [targetCode, setTargetCode] = useState<string>('hi');
  const [voiceMode, setVoiceMode] = useState<string>('mirror');
  const [status, setStatus] = useState<'idle' | 'connecting' | 'live'>('idle');
  const [isMicMuted, setIsMicMuted] = useState(false);
  const [isSpeakerMuted, setIsSpeakerMuted] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [pairs, setPairs] = useState<TranslationPair[]>([]);
  const [liveSource, setLiveSource] = useState('');
  const [liveTarget, setLiveTarget] = useState('');

  const wsRef = useRef<WebSocket | null>(null);
  const micRef = useRef<PcmMicStreamer | null>(null);
  const playerRef = useRef<PcmAudioPlayer | null>(null);
  const isMicMutedRef = useRef(false);
  const isSpeakerMutedRef = useRef(false);
  const pairSeqRef = useRef(0);
  const sourceDraftRef = useRef('');
  const targetDraftRef = useRef('');
  const targetLabelRef = useRef('Hindi (हिन्दी)');

  const activeLangLabel =
    TARGET_LANGUAGES.find((l) => l.code === targetCode)?.label ?? targetCode;

  useEffect(() => {
    targetLabelRef.current = activeLangLabel;
  }, [activeLangLabel]);

  useEffect(() => {
    isMicMutedRef.current = isMicMuted;
  }, [isMicMuted]);

  useEffect(() => {
    isSpeakerMutedRef.current = isSpeakerMuted;
  }, [isSpeakerMuted]);

  function commitPair() {
    const src = sourceDraftRef.current.trim();
    const tgt = targetDraftRef.current.trim();
    if (src || tgt) {
      pairSeqRef.current += 1;
      setPairs((prev) => [
        {
          id: `tr_${pairSeqRef.current}`,
          sourceText: src || '(Spoken audio)',
          translatedText: tgt || '(Translated audio)',
          targetLabel: targetLabelRef.current,
        },
        ...prev,
      ]);
    }
    sourceDraftRef.current = '';
    targetDraftRef.current = '';
    setLiveSource('');
    setLiveTarget('');
  }

  function stopInterpreter() {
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
    commitPair();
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

  async function startInterpreter() {
    setErrorMsg(null);
    setStatus('connecting');

    try {
      if (!playerRef.current) {
        playerRef.current = new PcmAudioPlayer();
      }

      const ws = new WebSocket(buildWsUrl('/ws/live-translate'));
      wsRef.current = ws;

      ws.onopen = () => {
        ws.send(
          JSON.stringify({
            type: 'start',
            targetLanguageCode: targetCode,
            echoTargetLanguage: false,
            voiceName: voiceMode === 'mirror' ? null : voiceMode,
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
            stopInterpreter();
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
          sourceDraftRef.current += msg.text;
          setLiveSource(sourceDraftRef.current);
          return;
        }

        if (msg.type === 'output_transcript' && typeof msg.text === 'string') {
          targetDraftRef.current += msg.text;
          setLiveTarget(targetDraftRef.current);
          return;
        }

        if (msg.type === 'turn_complete') {
          commitPair();
          return;
        }

        if (msg.type === 'error') {
          setErrorMsg(
            typeof msg.message === 'string'
              ? msg.message
              : 'Live translation hit an error.'
          );
          stopInterpreter();
          return;
        }

        if (msg.type === 'closed') {
          stopInterpreter();
        }
      };

      ws.onerror = () => {
        setErrorMsg('Could not establish a real-time translation stream.');
        stopInterpreter();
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
        err instanceof Error ? err.message : 'Unable to start Live Translation.'
      );
      stopInterpreter();
    }
  }

  const meterBars = [0.3, 0.6, 1.0, 0.75, 1.0, 0.6, 0.3];

  return (
    <div className="mx-auto max-w-[960px] px-6 py-8 space-y-6">
      {/* Interpreter Control Deck */}
      <section className="rounded-[12px] border border-[#2E3332] bg-[#1C1F1F] p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#C9A0FF]">
              <Globe className="h-4 w-4" />
              <span>Real-Time Speech-to-Speech Interpreter</span>
            </div>
            <h1 className="text-2xl font-bold text-[#F2F2F2]">
              Live Lecture & Study Translator
            </h1>
            <p className="text-sm leading-relaxed text-[#A8B0AD]">
              Speak in any language and hear instant translated audio plus dual captions — ideal for multilingual lectures, terminology drills, and international study groups.
            </p>
          </div>

          {status === 'idle' ? (
            <button
              type="button"
              onClick={startInterpreter}
              className="ws-lift inline-flex items-center gap-2 rounded-[12px] bg-[#1F6F43] px-5 py-3 text-sm font-semibold text-[#F2F2F2] transition-colors hover:bg-[#268551]"
            >
              <Mic className="h-4 w-4" />
              <span>Start Live Translation</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={stopInterpreter}
              className="ws-lift inline-flex items-center gap-2 rounded-[12px] bg-[#B11235] px-5 py-3 text-sm font-semibold text-[#F2F2F2] transition-colors hover:bg-[#c81940]"
            >
              <PhoneOff className="h-4 w-4" />
              <span>{status === 'connecting' ? 'Cancel' : 'Stop Interpreter'}</span>
            </button>
          )}
        </div>

        {/* Language & Voice Config */}
        <div className="mt-6 grid gap-4 sm:grid-cols-2 border-t border-[#2E3332] pt-5">
          <div>
            <label
              htmlFor="translate-target-lang"
              className="block text-xs font-semibold uppercase tracking-wider text-[#A8B0AD] mb-2"
            >
              Translate Speech Into
            </label>
            <select
              id="translate-target-lang"
              value={targetCode}
              disabled={status !== 'idle'}
              onChange={(e) => setTargetCode(e.target.value)}
              className="w-full rounded-[10px] border border-[#2E3332] bg-[#121414] px-3.5 py-2.5 text-sm font-medium text-[#F2F2F2] focus:border-[#B57BFF] focus:outline-none disabled:opacity-60"
            >
              {TARGET_LANGUAGES.map((lang) => (
                <option key={lang.code} value={lang.code}>
                  {lang.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="translate-voice-mode"
              className="block text-xs font-semibold uppercase tracking-wider text-[#A8B0AD] mb-2"
            >
              Output Voice Style
            </label>
            <select
              id="translate-voice-mode"
              value={voiceMode}
              disabled={status !== 'idle'}
              onChange={(e) => setVoiceMode(e.target.value)}
              className="w-full rounded-[10px] border border-[#2E3332] bg-[#121414] px-3.5 py-2.5 text-sm font-medium text-[#F2F2F2] focus:border-[#B57BFF] focus:outline-none disabled:opacity-60"
            >
              {INTERPRETER_VOICES.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Live Audio Bar */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-4 rounded-[12px] border border-[#2E3332] bg-[#121414] px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="flex h-6 items-end gap-1" aria-label="Input level">
              {meterBars.map((w, idx) => {
                const h =
                  status === 'live' && !isMicMuted
                    ? Math.max(4, Math.round(4 + micLevel * w * 20))
                    : 4;
                return (
                  <span
                    key={idx}
                    style={{ height: `${h}px` }}
                    className={`w-1.5 rounded-full transition-[height] duration-75 ${
                      status === 'live' && !isMicMuted
                        ? 'bg-[#6FCF97]'
                        : 'bg-[#2E3332]'
                    }`}
                  />
                );
              })}
            </div>
            <span className="text-sm text-[#F2F2F2]">
              {status === 'idle' && `Target language: ${activeLangLabel}`}
              {status === 'connecting' && 'Opening live interpreter channel...'}
              {status === 'live' &&
                `Interpreting live into ${activeLangLabel} — speak normally.`}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={status !== 'live'}
              onClick={() => setIsMicMuted((m) => !m)}
              className={`inline-flex items-center gap-1.5 rounded-[10px] border px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-45 ${
                isMicMuted
                  ? 'border-[#B11235] bg-[#B11235]/20 text-[#FF6B81]'
                  : 'border-[#2E3332] bg-[#1C1F1F] text-[#F2F2F2]'
              }`}
            >
              {isMicMuted ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5 text-[#6FCF97]" />}
              <span>{isMicMuted ? 'Muted' : 'Mic On'}</span>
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
                  : 'border-[#2E3332] bg-[#1C1F1F] text-[#F2F2F2]'
              }`}
            >
              {isSpeakerMuted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5 text-[#C9A0FF]" />}
              <span>{isSpeakerMuted ? 'Audio Off' : 'Audio On'}</span>
            </button>
          </div>
        </div>

        {errorMsg && (
          <div className="mt-4 flex items-start gap-2.5 rounded-[12px] border border-[#B11235] bg-[#B11235]/15 px-4 py-3 text-sm text-[#FF6B81]">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}
      </section>

      {/* Dual Caption Live Feed */}
      <section className="grid gap-4 md:grid-cols-2">
        <div className="rounded-[12px] border border-[#2E3332] bg-[#1C1F1F] p-5">
          <div className="text-xs font-semibold uppercase tracking-wider text-[#A8B0AD]">
            Spoken Input (Auto-detected)
          </div>
          <p className="mt-3 min-h-[72px] text-base leading-relaxed text-[#F2F2F2]">
            {liveSource || (
              <span className="text-[#A8B0AD]">
                Start speaking to see live source transcription...
              </span>
            )}
          </p>
        </div>

        <div className="rounded-[12px] border border-[#B57BFF]/45 bg-[#1C1F1F] p-5">
          <div className="text-xs font-semibold uppercase tracking-wider text-[#C9A0FF]">
            Translated Output · {activeLangLabel}
          </div>
          <p className="mt-3 min-h-[72px] text-base leading-relaxed text-[#F2F2F2]">
            {liveTarget || (
              <span className="text-[#A8B0AD]">
                Translated speech and captions appear here instantaneously...
              </span>
            )}
          </p>
        </div>
      </section>

      {/* Recent Translation Log */}
      {pairs.length > 0 && (
        <section className="rounded-[12px] border border-[#2E3332] bg-[#1C1F1F] p-6">
          <div className="flex items-center justify-between pb-3 border-b border-[#2E3332]">
            <h2 className="text-base font-bold text-[#F2F2F2]">
              Recent Translations
            </h2>
            <button
              type="button"
              onClick={() => setPairs([])}
              className="text-xs font-medium text-[#A8B0AD] hover:text-[#F2F2F2]"
            >
              Clear history
            </button>
          </div>
          <div className="mt-4 space-y-3">
            {pairs.map((p) => (
              <div
                key={p.id}
                className="grid gap-3 rounded-[10px] border border-[#2E3332] bg-[#121414] p-4 md:grid-cols-2"
              >
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[#A8B0AD]">
                    Original
                  </div>
                  <p className="mt-1 text-sm text-[#F2F2F2]">{p.sourceText}</p>
                </div>
                <div className="md:border-l md:border-[#2E3332] md:pl-4">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[#C9A0FF]">
                    {p.targetLabel}
                  </div>
                  <p className="mt-1 text-sm text-[#F2F2F2]">{p.translatedText}</p>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
