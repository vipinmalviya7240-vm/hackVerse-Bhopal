import { NextResponse } from 'next/server';
import { getGeminiClient, mapGeminiError } from '@/lib/gemini';

export const runtime = 'nodejs';

const EMBEDDING_MODEL = 'gemini-embedding-2';
const MAX_ITEMS = 32;
const MAX_MEDIA_BASE64_CHARS = 8 * 1024 * 1024; // ~6 MB decoded

const ALLOWED_MEDIA_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/ogg',
  'audio/webm',
]);

interface SemanticQueryInput {
  kind: 'text' | 'media';
  text?: string;
  mimeType?: string;
  dataBase64?: string;
}

interface SemanticCandidateInput {
  id: string;
  title: string;
  snippet: string;
  badge?: string;
  kind: 'text' | 'media';
  text?: string;
  mimeType?: string;
  dataBase64?: string;
}

function cosineSimilarity(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  if (len === 0) return 0;
  let dot = 0;
  let magA = 0;
  let magB = 0;
  for (let i = 0; i < len; i++) {
    dot += a[i] * b[i];
    magA += a[i] * a[i];
    magB += b[i] * b[i];
  }
  if (magA === 0 || magB === 0) return 0;
  return dot / (Math.sqrt(magA) * Math.sqrt(magB));
}

function buildEmbedContent(input: SemanticQueryInput) {
  if (input.kind === 'media') {
    const mime = String(input.mimeType ?? '').toLowerCase();
    const data = String(input.dataBase64 ?? '').trim();
    if (!ALLOWED_MEDIA_MIMES.has(mime)) {
      throw new Error(
        `Unsupported media type "${mime}". Use PNG, JPEG, WebP images or MP3, WAV, OGG, WebM audio.`
      );
    }
    if (!data || data.length > MAX_MEDIA_BASE64_CHARS) {
      throw new Error('Media attachment is empty or exceeds the 6 MB limit.');
    }
    return { inlineData: { data, mimeType: mime } };
  }

  const text = String(input.text ?? '').trim().slice(0, 4000);
  if (!text) {
    throw new Error('Text content cannot be empty.');
  }
  return text;
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      query?: SemanticQueryInput;
      items?: SemanticCandidateInput[];
    };

    if (!body?.query) {
      return NextResponse.json(
        { error: 'Please provide a text, image, or audio query to search.' },
        { status: 400 }
      );
    }

    const rawItems = Array.isArray(body.items) ? body.items.slice(0, MAX_ITEMS) : [];
    if (rawItems.length === 0) {
      return NextResponse.json(
        { error: 'No study items are available to match against.' },
        { status: 400 }
      );
    }

    let queryPart: string | { inlineData: { data: string; mimeType: string } };
    const candidateParts: Array<{
      item: SemanticCandidateInput;
      part: string | { inlineData: { data: string; mimeType: string } };
    }> = [];

    try {
      queryPart = buildEmbedContent(body.query);
      for (const item of rawItems) {
        candidateParts.push({
          item,
          part: buildEmbedContent(item),
        });
      }
    } catch (validationErr) {
      return NextResponse.json(
        {
          error:
            validationErr instanceof Error
              ? validationErr.message
              : 'Invalid semantic search input.',
        },
        { status: 400 }
      );
    }

    const ai = getGeminiClient();

    // Embed query and candidates in parallel with gemini-embedding-2
    const [queryRes, ...candidateResults] = await Promise.all([
      ai.models.embedContent({
        model: EMBEDDING_MODEL,
        contents: [queryPart],
      }),
      ...candidateParts.map(({ part }) =>
        ai.models.embedContent({
          model: EMBEDDING_MODEL,
          contents: [part],
        })
      ),
    ]);

    const queryVector = queryRes.embeddings?.[0]?.values ?? [];
    if (queryVector.length === 0) {
      return NextResponse.json(
        { error: 'Could not compute an embedding for your query.' },
        { status: 502 }
      );
    }

    const scored = candidateParts
      .map(({ item }, idx) => {
        const vec = candidateResults[idx]?.embeddings?.[0]?.values ?? [];
        const rawScore = cosineSimilarity(queryVector, vec);
        const clampedScore = Math.max(-1, Math.min(1, rawScore));
        const matchBand =
          clampedScore >= 0.72
            ? 'strong'
            : clampedScore >= 0.52
              ? 'moderate'
              : 'weak';

        return {
          id: item.id,
          title: item.title,
          snippet: item.snippet,
          badge: item.badge ?? (item.kind === 'media' ? 'Media' : 'Concept'),
          kind: item.kind,
          score: Number(clampedScore.toFixed(4)),
          matchBand,
        };
      })
      .sort((a, b) => b.score - a.score);

    return NextResponse.json({
      model: EMBEDDING_MODEL,
      dimensions: queryVector.length,
      matches: scored,
    });
  } catch (error) {
    const mapped = mapGeminiError(error);
    return NextResponse.json(
      { error: mapped.message, code: mapped.code },
      { status: mapped.status }
    );
  }
}
