import http from 'node:http';
import { URL } from 'node:url';
import next from 'next';
import { loadEnvConfig } from '@next/env';
import { WebSocketServer, type WebSocket } from 'ws';
import { GoogleGenAI, Modality, type LiveServerMessage } from '@google/genai';

loadEnvConfig(process.cwd());

const dev = process.env.NODE_ENV !== 'production';
const hostname = '0.0.0.0';
const port = Number(process.env.PORT) || 3000;

const app = next({ dev, hostname, port });
const handle = app.getRequestHandler();

const PRESET_VOICES = new Set(['Zephyr', 'Puck', 'Charon', 'Kore', 'Fenrir']);
const ALLOWED_LANG_CODE_RE = /^[a-z]{2,3}(?:-[A-Z]{2})?$/;

function createLiveClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function safeSend(ws: WebSocket, payload: Record<string, unknown>) {
  if (ws.readyState === 1) {
    ws.send(JSON.stringify(payload));
  }
}

interface LiveSessionHandle {
  sendRealtimeInput: (params: {
    audio?: { data: string; mimeType: string };
    audioStreamEnd?: boolean;
  }) => void;
  sendClientContent: (params: {
    turns: Array<{ role: string; parts: Array<{ text: string }> }>;
    turnComplete: boolean;
  }) => void;
  close: () => void;
}

function forwardGeminiMessage(ws: WebSocket, msg: LiveServerMessage) {
  const sc = msg.serverContent;
  if (!sc) return;

  if (sc.interrupted) {
    safeSend(ws, { type: 'interrupted' });
  }

  if (sc.inputTranscription?.text) {
    safeSend(ws, {
      type: 'input_transcript',
      text: sc.inputTranscription.text,
      finished: Boolean(sc.inputTranscription.finished),
    });
  }

  if (sc.outputTranscription?.text) {
    safeSend(ws, {
      type: 'output_transcript',
      text: sc.outputTranscription.text,
      finished: Boolean(sc.outputTranscription.finished),
    });
  }

  if (sc.modelTurn?.parts) {
    for (const part of sc.modelTurn.parts) {
      if (part.inlineData?.data) {
        safeSend(ws, {
          type: 'audio',
          data: part.inlineData.data,
          mimeType: part.inlineData.mimeType ?? 'audio/pcm;rate=24000',
        });
      }
      if (part.text) {
        safeSend(ws, {
          type: 'text',
          text: part.text,
        });
      }
    }
  }

  if (sc.turnComplete) {
    safeSend(ws, { type: 'turn_complete' });
  }
}

function handleLiveVoiceSocket(ws: WebSocket) {
  let liveSession: LiveSessionHandle | null = null;
  let isClosed = false;

  const cleanup = () => {
    isClosed = true;
    if (liveSession) {
      try {
        liveSession.close();
      } catch {
        // Ignore close errors during teardown
      }
      liveSession = null;
    }
  };

  ws.on('close', cleanup);
  ws.on('error', cleanup);

  ws.on('message', async (raw) => {
    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(String(raw)) as Record<string, unknown>;
    } catch {
      return;
    }

    if (msg.type === 'start') {
      if (liveSession) {
        try {
          liveSession.close();
        } catch {
          // Ignore previous session close error
        }
        liveSession = null;
      }

      const ai = createLiveClient();
      if (!ai) {
        safeSend(ws, {
          type: 'error',
          message:
            'GEMINI_API_KEY is not configured on the server. Add your key in Settings > Secrets.',
        });
        return;
      }

      const requestedVoice =
        typeof msg.voiceName === 'string' && PRESET_VOICES.has(msg.voiceName)
          ? msg.voiceName
          : 'Zephyr';
      const language =
        msg.language === 'hinglish' ? 'Hinglish (natural Hindi + English mix)' : 'clear English';
      const contextSummary =
        typeof msg.studyContext === 'string'
          ? msg.studyContext.slice(0, 3500)
          : '';

      const systemInstruction = [
        `You are WeakSpot Voice Buddy, a warm, concise, real-time spoken study tutor speaking in ${language}.`,
        'Keep spoken responses focused, encouraging, and conversational (2 to 4 sentences per turn unless the student asks for a deeper breakdown).',
        'Guide the student step-by-step through concepts, check understanding, and give hints before revealing answers to unattempted quiz questions.',
        contextSummary
          ? `\nACTIVE STUDY SESSION CONTEXT:\n${contextSummary}`
          : '\nNo specific notes are loaded yet; help the student study any topic they bring up.',
      ].join('\n');

      try {
        const session = await ai.live.connect({
          model: 'gemini-4-live',
          config: {
            responseModalities: [Modality.AUDIO],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName: requestedVoice },
              },
            },
            inputAudioTranscription: {},
            outputAudioTranscription: {},
            systemInstruction,
          },
          callbacks: {
            onopen: () => {
              // Wait until ai.live.connect() resolves and assigns liveSession before signaling ready
            },
            onmessage: (serverMsg) => {
              if (!isClosed) {
                forwardGeminiMessage(ws, serverMsg);
              }
            },
            onerror: (err) => {
              if (!isClosed) {
                const errMsg =
                  err && typeof err === 'object' && 'message' in err
                    ? String((err as { message?: unknown }).message)
                    : 'Live voice session encountered an error.';
                safeSend(ws, { type: 'error', message: errMsg });
              }
            },
            onclose: (ev) => {
              if (!isClosed) {
                safeSend(ws, {
                  type: 'closed',
                  reason:
                    ev && typeof ev === 'object' && 'reason' in ev
                      ? String((ev as { reason?: unknown }).reason ?? '')
                      : '',
                });
              }
              liveSession = null;
            },
          },
        });

        if (isClosed) {
          session.close();
          return;
        }
        liveSession = session as unknown as LiveSessionHandle;
        safeSend(ws, { type: 'ready', voiceName: requestedVoice });
      } catch (err) {
        const errText =
          err instanceof Error ? err.message : 'Could not connect to Gemini Live Voice.';
        safeSend(ws, { type: 'error', message: errText });
      }
      return;
    }

    if (msg.type === 'audio' && typeof msg.data === 'string' && liveSession) {
      try {
        liveSession.sendRealtimeInput({
          audio: {
            data: msg.data,
            mimeType: 'audio/pcm;rate=16000',
          },
        });
      } catch {
        // Ignore transient write after close
      }
      return;
    }

    if (msg.type === 'audio_end' && liveSession) {
      try {
        liveSession.sendRealtimeInput({ audioStreamEnd: true });
      } catch {
        // Ignore
      }
      return;
    }

    if (msg.type === 'text' && typeof msg.text === 'string' && liveSession) {
      const cleanText = msg.text.trim().slice(0, 1200);
      if (!cleanText) return;
      try {
        liveSession.sendClientContent({
          turns: [{ role: 'user', parts: [{ text: cleanText }] }],
          turnComplete: true,
        });
      } catch {
        // Ignore
      }
      return;
    }

    if (msg.type === 'stop') {
      if (liveSession) {
        try {
          liveSession.close();
        } catch {
          // Ignore
        }
        liveSession = null;
      }
      safeSend(ws, { type: 'closed', reason: 'Stopped by user' });
    }
  });
}

function handleLiveTranslateSocket(ws: WebSocket) {
  let liveSession: LiveSessionHandle | null = null;
  let isClosed = false;

  const cleanup = () => {
    isClosed = true;
    if (liveSession) {
      try {
        liveSession.close();
      } catch {
        // Ignore close errors
      }
      liveSession = null;
    }
  };

  ws.on('close', cleanup);
  ws.on('error', cleanup);

  ws.on('message', async (raw) => {
    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(String(raw)) as Record<string, unknown>;
    } catch {
      return;
    }

    if (msg.type === 'start') {
      if (liveSession) {
        try {
          liveSession.close();
        } catch {
          // Ignore
        }
        liveSession = null;
      }

      const ai = createLiveClient();
      if (!ai) {
        safeSend(ws, {
          type: 'error',
          message:
            'GEMINI_API_KEY is not configured on the server. Add your key in Settings > Secrets.',
        });
        return;
      }

      const rawTarget =
        typeof msg.targetLanguageCode === 'string'
          ? msg.targetLanguageCode.trim()
          : 'hi';
      const targetLanguageCode = ALLOWED_LANG_CODE_RE.test(rawTarget)
        ? rawTarget
        : 'hi';
      const echoTargetLanguage = Boolean(msg.echoTargetLanguage);
      const voiceMode =
        typeof msg.voiceName === 'string' && PRESET_VOICES.has(msg.voiceName)
          ? msg.voiceName
          : null;

      try {
        // Dedicated interpreter pipeline: NO tools, NO thinkingConfig, audio-only input
        const config: Record<string, unknown> = {
          responseModalities: [Modality.AUDIO],
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          translationConfig: {
            targetLanguageCode,
            echoTargetLanguage,
          },
        };

        if (voiceMode) {
          config.speechConfig = {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: voiceMode },
            },
          };
        }

        const session = await ai.live.connect({
          model: 'gemini-4-live-translate',
          config: config as Parameters<GoogleGenAI['live']['connect']>[0]['config'],
          callbacks: {
            onopen: () => {
              // Wait until ai.live.connect() resolves and assigns liveSession before signaling ready
            },
            onmessage: (serverMsg) => {
              if (!isClosed) {
                forwardGeminiMessage(ws, serverMsg);
              }
            },
            onerror: (err) => {
              if (!isClosed) {
                const errMsg =
                  err && typeof err === 'object' && 'message' in err
                    ? String((err as { message?: unknown }).message)
                    : 'Live translation session encountered an error.';
                safeSend(ws, { type: 'error', message: errMsg });
              }
            },
            onclose: (ev) => {
              if (!isClosed) {
                safeSend(ws, {
                  type: 'closed',
                  reason:
                    ev && typeof ev === 'object' && 'reason' in ev
                      ? String((ev as { reason?: unknown }).reason ?? '')
                      : '',
                });
              }
              liveSession = null;
            },
          },
        });

        if (isClosed) {
          session.close();
          return;
        }
        liveSession = session as unknown as LiveSessionHandle;
        safeSend(ws, {
          type: 'ready',
          targetLanguageCode,
          voiceName: voiceMode ?? 'mirror',
        });
      } catch (err) {
        const errText =
          err instanceof Error
            ? err.message
            : 'Could not connect to Gemini Live Translate.';
        safeSend(ws, { type: 'error', message: errText });
      }
      return;
    }

    if (msg.type === 'audio' && typeof msg.data === 'string' && liveSession) {
      try {
        liveSession.sendRealtimeInput({
          audio: {
            data: msg.data,
            mimeType: 'audio/pcm;rate=16000',
          },
        });
      } catch {
        // Ignore transient errors after disconnect
      }
      return;
    }

    if (msg.type === 'audio_end' && liveSession) {
      try {
        liveSession.sendRealtimeInput({ audioStreamEnd: true });
      } catch {
        // Ignore
      }
      return;
    }

    if (msg.type === 'stop') {
      if (liveSession) {
        try {
          liveSession.close();
        } catch {
          // Ignore
        }
        liveSession = null;
      }
      safeSend(ws, { type: 'closed', reason: 'Stopped by user' });
    }
  });
}

app.prepare().then(() => {
  const upgradeHandler = app.getUpgradeHandler();
  const server = http.createServer((req, res) => {
    handle(req, res);
  });

  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (request, socket, head) => {
    const pathname = new URL(
      request.url || '/',
      `http://${request.headers.host || 'localhost'}`
    ).pathname;

    if (pathname === '/ws/live-voice') {
      wss.handleUpgrade(request, socket, head, (ws) => {
        handleLiveVoiceSocket(ws);
      });
      return;
    }

    if (pathname === '/ws/live-translate') {
      wss.handleUpgrade(request, socket, head, (ws) => {
        handleLiveTranslateSocket(ws);
      });
      return;
    }

    void upgradeHandler(request, socket, head);
  });

  server.listen(port, hostname, () => {
    console.log(`> WeakSpot server ready on http://${hostname}:${port}`);
  });
});
