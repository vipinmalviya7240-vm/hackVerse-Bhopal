import { NextResponse } from 'next/server';
import {
  generateContentWithFallback,
  getGeminiClient,
  mapGeminiError,
} from '@/lib/gemini';

export const runtime = 'nodejs';

const GROUNDING_MODEL = 'gemini-4-hydrogen';

interface GroundedWebSource {
  title: string;
  uri: string;
}

function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function isQuotaOrTransientError(error: unknown): boolean {
  const msg = (
    error instanceof Error ? `${error.name} ${error.message}` : String(error ?? '')
  ).toUpperCase();
  return (
    msg.includes('429') ||
    msg.includes('503') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('QUOTA') ||
    msg.includes('UNAVAILABLE') ||
    msg.includes('HIGH DEMAND') ||
    msg.includes('TIMEOUT') ||
    msg.includes('ABORT')
  );
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      query?: string;
      studyTitle?: string;
      language?: string;
    };

    const query = String(body?.query ?? '').trim().slice(0, 800);
    const studyTitle = String(body?.studyTitle ?? '').trim().slice(0, 200);
    const language = body?.language === 'hinglish' ? 'hinglish' : 'english';

    if (!query) {
      return NextResponse.json(
        { error: 'Please enter a question or topic to search on Google.' },
        { status: 400 }
      );
    }

    const ai = getGeminiClient();

    const langLine =
      language === 'hinglish'
        ? 'Respond in clear, natural Hinglish (Roman script Hindi + English technical terms).'
        : 'Respond in clear, concise English.';

    const systemInstruction = [
      'You are WeakSpot Web Research Assistant. Use Google Search to provide accurate, up-to-date, study-ready explanations and fact checks.',
      langLine,
      'Format the response in clean Markdown with short sections or bullet points so a student can scan it quickly.',
      studyTitle ? `Active study topic for context: "${studyTitle}".` : '',
    ]
      .filter(Boolean)
      .join('\n');

    try {
      const response = await ai.models.generateContent({
        model: GROUNDING_MODEL,
        contents: query,
        config: {
          tools: [{ googleSearch: {} }],
          systemInstruction,
          abortSignal: AbortSignal.timeout(18_000),
        },
      });

      const answer = (response.text ?? '').trim();
      const metadata = response.candidates?.[0]?.groundingMetadata;
      const rawChunks = metadata?.groundingChunks ?? [];

      const seen = new Set<string>();
      const sources: GroundedWebSource[] = [];

      for (const chunk of rawChunks) {
        const uri = chunk?.web?.uri?.trim();
        if (!uri || !isSafeHttpUrl(uri) || seen.has(uri)) continue;
        seen.add(uri);
        sources.push({
          title: (chunk?.web?.title ?? uri).trim(),
          uri,
        });
      }

      const searchQueries = Array.isArray(metadata?.webSearchQueries)
        ? metadata.webSearchQueries.map((q) => String(q).trim()).filter(Boolean)
        : [];

      return NextResponse.json({
        model: GROUNDING_MODEL,
        grounded: true,
        answer:
          answer ||
          'No grounded answer was returned. Try rephrasing your query with more detail.',
        sources,
        searchQueries,
      });
    } catch (groundingErr) {
      if (!isQuotaOrTransientError(groundingErr)) {
        throw groundingErr;
      }

      // Graceful fallback when live Google Search tool quota is capped on the API key
      const fallbackResponse = await generateContentWithFallback({
        contents: query,
        systemInstruction: [
          'You are WeakSpot Research Assistant. Answer the student query clearly and accurately using concise Markdown bullet points and study examples.',
          langLine,
          'Be transparent if the query asks for real-time live events beyond static knowledge.',
          studyTitle ? `Active study topic for context: "${studyTitle}".` : '',
        ]
          .filter(Boolean)
          .join('\n'),
      });

      const directSearchUrl = `https://www.google.com/search?q=${encodeURIComponent(
        query
      )}`;

      return NextResponse.json({
        model: 'gemini-3.1-flash-lite',
        grounded: false,
        fallbackNotice:
          'Live Google Search grounding quota is currently limited on this API key. Showing Gemini study reference plus a direct Google Search link.',
        answer:
          (fallbackResponse.text ?? '').trim() ||
          'Could not generate a response for that query.',
        sources: [
          {
            title: `Search Google for "${query.slice(0, 70)}"`,
            uri: directSearchUrl,
          },
        ],
        searchQueries: [query],
      });
    }
  } catch (error) {
    const mapped = mapGeminiError(error);
    return NextResponse.json(
      { error: mapped.message, code: mapped.code },
      { status: mapped.status }
    );
  }
}
