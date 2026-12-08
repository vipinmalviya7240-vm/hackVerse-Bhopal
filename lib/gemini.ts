import {
  GoogleGenAI,
  ThinkingLevel,
  type ContentListUnion,
  type GenerateContentResponse,
  type Schema,
} from '@google/genai';

const DEFAULT_MODEL = 'gemini-4-hydrogen';
const FALLBACK_MODEL = 'gemini-3.1-flash-lite';
const PRIMARY_TIMEOUT_MS = 7_500;
const FALLBACK_TIMEOUT_MS = 25_000;
const PRIMARY_COOLDOWN_MS = 300_000;

let primaryCooldownUntil = 0;

const VALID_GEMINI_MODEL_RE = /^(?:models\/)?(gemini-[a-z0-9.-]+)$/i;
const DEPRECATED_MODEL_RE = /^gemini-(?:1\.5-|2\.0-|pro$)/i;

export function getGeminiModel(): string {
  const configured = process.env.GEMINI_MODEL?.trim();
  if (!configured) {
    return DEFAULT_MODEL;
  }

  const match = configured.match(VALID_GEMINI_MODEL_RE);
  if (!match) {
    return DEFAULT_MODEL;
  }

  const normalized = match[1].toLowerCase();
  if (DEPRECATED_MODEL_RE.test(normalized)) {
    return DEFAULT_MODEL;
  }

  return normalized;
}

export function getThinkingConfigForModel(model: string) {
  if (/^gemini-4-/i.test(model)) {
    return { thinkingLevel: ThinkingLevel.LOW };
  }
  return undefined;
}

export function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new GeminiConfigError(
      'GEMINI_API_KEY is not configured on the server. Please add your Gemini API key in Settings > Secrets.'
    );
  }

  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export class GeminiConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'GeminiConfigError';
  }
}

export class SchemaValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SchemaValidationError';
  }
}

export interface MappedApiError {
  status: number;
  code: string;
  message: string;
}

function isFallbackEligibleError(error: unknown): boolean {
  const msg = (
    error instanceof Error ? `${error.name} ${error.message}` : String(error ?? '')
  ).toUpperCase();
  return (
    msg.includes('503') ||
    msg.includes('500') ||
    msg.includes('429') ||
    msg.includes('UNAVAILABLE') ||
    msg.includes('HIGH DEMAND') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('INTERNAL') ||
    msg.includes('TIMEOUT') ||
    msg.includes('ABORT') ||
    msg.includes('ECONNRESET') ||
    msg.includes('ETIMEDOUT') ||
    msg.includes('FETCH FAILED')
  );
}

interface FallbackGenerateParams {
  contents: ContentListUnion;
  systemInstruction?: string;
  responseMimeType?: string;
  responseSchema?: Schema;
  primaryTimeoutMs?: number;
}

/**
 * Calls the primary Gemini model with a strict timeout; if it hits a 503 high-demand
 * spike or times out, seamlessly falls back to gemini-3.1-flash-lite and briefly cools
 * down primary retries so subsequent requests stay fast.
 */
export async function generateContentWithFallback(
  params: FallbackGenerateParams
): Promise<GenerateContentResponse> {
  const ai = getGeminiClient();
  const primaryModel = getGeminiModel();
  const primaryThinking = getThinkingConfigForModel(primaryModel);

  const buildFallbackCall = () =>
    ai.models.generateContent({
      model: FALLBACK_MODEL,
      contents: params.contents,
      config: {
        ...(params.systemInstruction
          ? { systemInstruction: params.systemInstruction }
          : {}),
        ...(params.responseMimeType
          ? { responseMimeType: params.responseMimeType }
          : {}),
        ...(params.responseSchema
          ? { responseSchema: params.responseSchema }
          : {}),
        abortSignal: AbortSignal.timeout(FALLBACK_TIMEOUT_MS),
      },
    });

  // Skip overloaded primary during brief cooldown window so Ask Buddy stays snappy
  if (primaryModel !== FALLBACK_MODEL && Date.now() < primaryCooldownUntil) {
    return await buildFallbackCall();
  }

  try {
    return await ai.models.generateContent({
      model: primaryModel,
      contents: params.contents,
      config: {
        ...(params.systemInstruction
          ? { systemInstruction: params.systemInstruction }
          : {}),
        ...(params.responseMimeType
          ? { responseMimeType: params.responseMimeType }
          : {}),
        ...(params.responseSchema
          ? { responseSchema: params.responseSchema }
          : {}),
        ...(primaryThinking ? { thinkingConfig: primaryThinking } : {}),
        abortSignal: AbortSignal.timeout(
          params.primaryTimeoutMs ?? PRIMARY_TIMEOUT_MS
        ),
      },
    });
  } catch (primaryErr) {
    if (
      primaryModel === FALLBACK_MODEL ||
      !isFallbackEligibleError(primaryErr)
    ) {
      throw primaryErr;
    }

    primaryCooldownUntil = Date.now() + PRIMARY_COOLDOWN_MS;
    return await buildFallbackCall();
  }
}

export function mapGeminiError(error: unknown): MappedApiError {
  if (error instanceof GeminiConfigError) {
    return { status: 500, code: 'MISSING_API_KEY', message: error.message };
  }

  if (error instanceof SchemaValidationError) {
    return {
      status: 502,
      code: 'INVALID_AI_OUTPUT',
      message:
        'Gemini returned an unexpected format even after retrying. Please try again.',
    };
  }

  const rawMsg =
    error instanceof Error ? `${error.name}: ${error.message}` : String(error ?? 'Unknown error');
  console.error('[WeakSpot Gemini Error]', rawMsg);
  const upper = rawMsg.toUpperCase();

  if (
    upper.includes('429') ||
    upper.includes('RESOURCE_EXHAUSTED') ||
    upper.includes('RATE LIMIT') ||
    upper.includes('QUOTA')
  ) {
    return {
      status: 429,
      code: 'RATE_LIMIT',
      message:
        'Gemini API rate limit reached. Please wait 15–30 seconds and try again.',
    };
  }

  if (
    upper.includes('403') ||
    upper.includes('401') ||
    upper.includes('PERMISSION_DENIED') ||
    upper.includes('API_KEY_INVALID') ||
    upper.includes('API KEY NOT VALID')
  ) {
    return {
      status: 403,
      code: 'AUTH_ERROR',
      message:
        'Gemini API key was rejected or lacks permission. Please verify your key in Settings > Secrets.',
    };
  }

  if (upper.includes('404') || upper.includes('NOT_FOUND')) {
    return {
      status: 404,
      code: 'MODEL_NOT_FOUND',
      message: `The configured Gemini model ("${getGeminiModel()}") was not found. Please check your configuration.`,
    };
  }

  if (
    upper.includes('503') ||
    upper.includes('UNAVAILABLE') ||
    upper.includes('HIGH DEMAND') ||
    upper.includes('TIMEOUT') ||
    upper.includes('ABORT')
  ) {
    return {
      status: 503,
      code: 'SERVICE_UNAVAILABLE',
      message:
        'Gemini is temporarily experiencing high demand. Please try again in a few seconds.',
    };
  }

  return {
    status: 502,
    code: 'GEMINI_API_ERROR',
    message:
      'Could not complete the Gemini request right now. Please try again in a moment.',
  };
}

interface StructuredJsonOptions<T> {
  prompt: string;
  systemInstruction: string;
  responseSchema: Schema;
  validate: (parsed: unknown) => T;
}

/**
 * Calls Gemini with structured JSON responseSchema, validates the output,
 * and retries once with corrective instructions if parsing or validation fails.
 */
export async function generateValidatedJson<T>(
  options: StructuredJsonOptions<T>
): Promise<T> {
  let lastValidationIssue = '';

  for (let attempt = 0; attempt < 2; attempt++) {
    const promptWithRetryNote =
      attempt === 0
        ? options.prompt
        : `${options.prompt}\n\nIMPORTANT CORRECTION FROM PREVIOUS ATTEMPT: Your previous JSON failed validation (${lastValidationIssue}). Fix this strictly and return valid JSON matching the exact schema.`;

    const response = await generateContentWithFallback({
      contents: promptWithRetryNote,
      systemInstruction: options.systemInstruction,
      responseMimeType: 'application/json',
      responseSchema: options.responseSchema,
    });

    const rawText = (response.text ?? '').trim();
    if (!rawText) {
      lastValidationIssue = 'Empty response text';
      continue;
    }

    try {
      const parsed: unknown = JSON.parse(rawText);
      return options.validate(parsed);
    } catch (err) {
      lastValidationIssue =
        err instanceof Error ? err.message : 'Invalid JSON structure';
    }
  }

  throw new SchemaValidationError(lastValidationIssue);
}
