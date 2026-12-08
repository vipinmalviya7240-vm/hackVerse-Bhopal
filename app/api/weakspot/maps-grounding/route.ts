import { NextResponse } from 'next/server';
import {
  generateContentWithFallback,
  getGeminiClient,
  mapGeminiError,
} from '@/lib/gemini';

export const runtime = 'nodejs';

const GROUNDING_MODEL = 'gemini-4-hydrogen';

interface ReviewSnippetLink {
  title: string;
  uri: string;
  snippet?: string;
}

interface GroundedPlace {
  title: string;
  uri: string;
  placeId?: string;
  reviewSnippets: ReviewSnippetLink[];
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
      locationLabel?: string;
      latitude?: number;
      longitude?: number;
      language?: string;
    };

    const rawQuery = String(body?.query ?? '').trim().slice(0, 600);
    const locationLabel = String(body?.locationLabel ?? '').trim().slice(0, 140);
    const language = body?.language === 'hinglish' ? 'hinglish' : 'english';

    if (!rawQuery) {
      return NextResponse.json(
        { error: 'Please describe the places or study spots you want to find.' },
        { status: 400 }
      );
    }

    const hasValidCoords =
      typeof body?.latitude === 'number' &&
      typeof body?.longitude === 'number' &&
      Number.isFinite(body.latitude) &&
      Number.isFinite(body.longitude) &&
      body.latitude >= -90 &&
      body.latitude <= 90 &&
      body.longitude >= -180 &&
      body.longitude <= 180;

    const fullPrompt = locationLabel
      ? `${rawQuery} (Location context: ${locationLabel})`
      : rawQuery;

    const ai = getGeminiClient();

    const langLine =
      language === 'hinglish'
        ? 'Write descriptions in natural Hinglish while keeping place names accurate.'
        : 'Write clear, helpful descriptions in concise English.';

    const systemInstruction = [
      'You are WeakSpot Local Study & Place Finder. Use Google Maps data to recommend accurate, up-to-date real-world places (quiet libraries, study cafes, bookstores, university labs, museums, or geographic landmarks).',
      langLine,
      'Format the response in clean Markdown with practical details (atmosphere, hours or highlights when known).',
    ].join('\n');

    try {
      // Note: DO NOT set responseMimeType or responseSchema when using googleMaps tool
      const response = await ai.models.generateContent({
        model: GROUNDING_MODEL,
        contents: fullPrompt,
        config: {
          tools: [{ googleMaps: {} }],
          ...(hasValidCoords
            ? {
                toolConfig: {
                  retrievalConfig: {
                    latLng: {
                      latitude: body.latitude as number,
                      longitude: body.longitude as number,
                    },
                  },
                },
              }
            : {}),
          systemInstruction,
          abortSignal: AbortSignal.timeout(18_000),
        },
      });

      const answer = (response.text ?? '').trim();
      const rawChunks =
        response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];

      const seenUris = new Set<string>();
      const places: GroundedPlace[] = [];

      for (const chunk of rawChunks) {
        const mapsChunk = chunk?.maps as
          | {
              uri?: string;
              title?: string;
              placeId?: string;
              placeAnswerSources?: {
                reviewSnippets?: Array<{
                  uri?: string;
                  title?: string;
                  text?: string;
                }>;
              };
            }
          | undefined;

        if (!mapsChunk) continue;
        const uri = mapsChunk.uri?.trim() ?? '';
        if (!uri || !isSafeHttpUrl(uri) || seenUris.has(uri)) continue;
        seenUris.add(uri);

        const rawReviews = mapsChunk.placeAnswerSources?.reviewSnippets ?? [];
        const reviewSnippets: ReviewSnippetLink[] = [];
        for (const rev of rawReviews) {
          const revUri = rev?.uri?.trim() ?? '';
          if (revUri && isSafeHttpUrl(revUri)) {
            reviewSnippets.push({
              title: (rev?.title ?? 'Google Maps Review').trim(),
              uri: revUri,
              snippet: rev?.text?.trim(),
            });
          }
        }

        places.push({
          title: (mapsChunk.title ?? 'View on Google Maps').trim(),
          uri,
          placeId: mapsChunk.placeId,
          reviewSnippets,
        });
      }

      return NextResponse.json({
        model: GROUNDING_MODEL,
        grounded: true,
        answer:
          answer ||
          'No place details were returned. Try specifying a city or sharing your location.',
        places,
      });
    } catch (groundingErr) {
      if (!isQuotaOrTransientError(groundingErr)) {
        throw groundingErr;
      }

      // Graceful fallback when live Google Maps tool quota is capped on the API key
      const mapsSearchTerm = locationLabel
        ? `${rawQuery} near ${locationLabel}`
        : rawQuery;
      const directMapsUrl = hasValidCoords
        ? `https://www.google.com/maps/search/${encodeURIComponent(
            rawQuery
          )}/@${body.latitude},${body.longitude},14z`
        : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
            mapsSearchTerm
          )}`;

      const fallbackResponse = await generateContentWithFallback({
        contents: hasValidCoords
          ? `${fullPrompt} (Approximate coordinates: ${body.latitude}, ${body.longitude})`
          : fullPrompt,
        systemInstruction: [
          'You are WeakSpot Study Place Guide. Suggest well-known, real places matching the query when a specific city/area is named, or give practical tips on what to search for in Google Maps without inventing fake addresses or unverified hours.',
          langLine,
          'Format cleanly in Markdown.',
        ].join('\n'),
      });

      return NextResponse.json({
        model: 'gemini-3.1-flash-lite',
        grounded: false,
        fallbackNotice:
          'Live Google Maps grounding quota is currently limited on this API key. Showing study spot suggestions plus a direct Google Maps link.',
        answer:
          (fallbackResponse.text ?? '').trim() ||
          'Use the Google Maps link below to explore matching study spots live.',
        places: [
          {
            title: `Open "${mapsSearchTerm.slice(0, 65)}" in Google Maps`,
            uri: directMapsUrl,
            reviewSnippets: [],
          },
        ],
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
