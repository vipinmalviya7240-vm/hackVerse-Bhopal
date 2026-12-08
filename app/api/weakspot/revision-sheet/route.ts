import { NextRequest, NextResponse } from 'next/server';
import { Type, type Schema } from '@google/genai';
import { generateValidatedJson, mapGeminiError } from '@/lib/gemini';
import type {
  InputMode,
  RevisionSheetData,
  RevisionSheetItem,
} from '@/lib/types';

interface WeakConceptInput {
  id: string;
  title: string;
  shortExplanation: string;
  isMisconception: boolean;
  lastWrongSummary?: string;
}

interface RevisionSheetRequestBody {
  sourceTitle: string;
  sourceMode: InputMode;
  notesText: string;
  weakConcepts: WeakConceptInput[];
}

interface RawRevisionResponse {
  items: Array<{
    conceptId: string;
    title: string;
    shortExplanationEn: string;
    shortExplanationHinglish: string;
    exampleEn: string;
    exampleHinglish: string;
    commonMistakeEn: string;
    commonMistakeHinglish: string;
  }>;
}

const revisionSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    items: {
      type: Type.ARRAY,
      description:
        'Exactly one concise revision entry per weak concept / misconception provided.',
      items: {
        type: Type.OBJECT,
        properties: {
          conceptId: {
            type: Type.STRING,
            description: 'Must match the provided concept id exactly.',
          },
          title: { type: Type.STRING },
          shortExplanationEn: {
            type: Type.STRING,
            description: 'Ultra-crisp 2-sentence English explanation for last-night exam revision.',
          },
          shortExplanationHinglish: {
            type: Type.STRING,
            description: 'Ultra-crisp 2-sentence natural Hinglish explanation (Romanized Hindi + English technical terms).',
          },
          exampleEn: {
            type: Type.STRING,
            description: 'One concrete, memorable example in English (1-2 sentences).',
          },
          exampleHinglish: {
            type: Type.STRING,
            description: 'One concrete, memorable example in natural Hinglish (1-2 sentences).',
          },
          commonMistakeEn: {
            type: Type.STRING,
            description: 'One specific exam trap or misconception students fall for, and how to avoid it (1-2 sentences in English).',
          },
          commonMistakeHinglish: {
            type: Type.STRING,
            description: 'One specific exam trap or misconception and how to avoid it (1-2 sentences in Hinglish).',
          },
        },
        required: [
          'conceptId',
          'title',
          'shortExplanationEn',
          'shortExplanationHinglish',
          'exampleEn',
          'exampleHinglish',
          'commonMistakeEn',
          'commonMistakeHinglish',
        ],
      },
    },
  },
  required: ['items'],
};

function validateRevisionOutput(
  parsed: unknown,
  weakConcepts: WeakConceptInput[],
  sourceTitle: string
): RevisionSheetData {
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Revision sheet output is not an object.');
  }

  const raw = parsed as Partial<RawRevisionResponse>;
  if (!Array.isArray(raw.items) || raw.items.length === 0) {
    throw new Error('Revision sheet returned no concept items.');
  }

  const byId = new Map(raw.items.map((item) => [String(item.conceptId).trim(), item]));
  const items: RevisionSheetItem[] = [];

  for (let i = 0; i < weakConcepts.length; i++) {
    const target = weakConcepts[i];
    const match = byId.get(target.id) ?? raw.items[i];
    if (!match) {
      throw new Error(`Missing revision entry for concept "${target.title}".`);
    }

    if (
      !match.shortExplanationEn?.trim() ||
      !match.shortExplanationHinglish?.trim() ||
      !match.exampleEn?.trim() ||
      !match.exampleHinglish?.trim() ||
      !match.commonMistakeEn?.trim() ||
      !match.commonMistakeHinglish?.trim()
    ) {
      throw new Error(`Incomplete revision fields for concept "${target.title}".`);
    }

    items.push({
      conceptId: target.id,
      title: target.title,
      isMisconception: target.isMisconception,
      shortExplanationEn: match.shortExplanationEn.trim(),
      shortExplanationHinglish: match.shortExplanationHinglish.trim(),
      exampleEn: match.exampleEn.trim(),
      exampleHinglish: match.exampleHinglish.trim(),
      commonMistakeEn: match.commonMistakeEn.trim(),
      commonMistakeHinglish: match.commonMistakeHinglish.trim(),
    });
  }

  return {
    title: sourceTitle,
    items,
  };
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as Partial<RevisionSheetRequestBody>;
    const weakConcepts = Array.isArray(body.weakConcepts)
      ? body.weakConcepts
      : [];

    if (weakConcepts.length === 0) {
      return NextResponse.json(
        {
          error:
            'There are no weak concepts or misconceptions right now—nothing to include on a last-night revision sheet.',
        },
        { status: 400 }
      );
    }

    const sourceTitle = body.sourceTitle?.trim() || 'Study Session';
    const hasNotes = body.sourceMode === 'notes' || body.sourceMode === 'pdf';
    const notesSlice = (body.notesText ?? '').slice(0, 12000);

    const conceptLines = weakConcepts
      .map(
        (c) =>
          `- id="${c.id}" | title="${c.title}" | priority=${
            c.isMisconception ? 'MISCONCEPTION (Wrong + Sure)' : 'WEAK'
          } | summary="${c.shortExplanation}"${
            c.lastWrongSummary ? ` | student mistake: "${c.lastWrongSummary}"` : ''
          }`
      )
      .join('\n');

    const systemInstruction = `You are WeakSpot creating a crisp ONE-PAGE "Last-Night Revision Sheet" for exam prep.
Cover ONLY the weak concepts and misconceptions listed by the user—keep every entry tight, high-signal, and scannable so the entire sheet fits cleanly on one study page.
For EVERY concept in the list, return:
- shortExplanationEn & shortExplanationHinglish (2 crisp sentences max)
- exampleEn & exampleHinglish (1 concrete, easy-to-remember example)
- commonMistakeEn & commonMistakeHinglish (1 specific trap/misconception—tailored to the student's mistake when provided—and how not to fall for it).`;

    const prompt = `Study Topic: ${sourceTitle}

Weak Concepts & Misconceptions to cover (preserve exact conceptId):
${conceptLines}
${hasNotes && notesSlice ? `\n--- STUDENT NOTES ---\n${notesSlice}\n--- END NOTES ---` : ''}`;

    const sheet = await generateValidatedJson({
      prompt,
      systemInstruction,
      responseSchema: revisionSchema,
      validate: (parsed) =>
        validateRevisionOutput(parsed, weakConcepts, sourceTitle),
    });

    return NextResponse.json(sheet);
  } catch (error) {
    const mapped = mapGeminiError(error);
    return NextResponse.json(
      { error: mapped.message, code: mapped.code },
      { status: mapped.status }
    );
  }
}
