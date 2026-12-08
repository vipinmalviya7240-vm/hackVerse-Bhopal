import { NextRequest, NextResponse } from 'next/server';
import { Type, type Schema } from '@google/genai';
import { generateValidatedJson, mapGeminiError } from '@/lib/gemini';
import type { InputMode, QuizQuestion, RemediationPack } from '@/lib/types';

interface RemediateRequestBody {
  concept: {
    id: string;
    title: string;
    shortExplanation: string;
    lastWrongSummary?: string;
  };
  sourceMode: InputMode;
  sourceTitle: string;
  notesText: string;
  priorQuestionPrompts: string[];
}

interface RawRemediationResponse {
  simpleExplanationEn: string;
  simpleExplanationHinglish: string;
  everydayExampleEn: string;
  everydayExampleHinglish: string;
  questions: Array<{
    id: string;
    prompt: string;
    options: string[];
    correctIndex: number;
    explanationEn: string;
    explanationHinglish: string;
    supportingQuote: string;
    isInNotes: boolean;
  }>;
}

const remediationSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    simpleExplanationEn: {
      type: Type.STRING,
      description:
        'A simpler, crystal-clear English explanation breaking down the concept without jargon (3 to 5 sentences).',
    },
    simpleExplanationHinglish: {
      type: Type.STRING,
      description:
        'The same simpler explanation in natural Hinglish (Romanized Hindi + English technical terms, 3 to 5 sentences).',
    },
    everydayExampleEn: {
      type: Type.STRING,
      description:
        'A concrete, memorable real-world example or analogy in English (2 to 4 sentences).',
    },
    everydayExampleHinglish: {
      type: Type.STRING,
      description:
        'A concrete, memorable real-world example or analogy in natural Hinglish (2 to 4 sentences).',
    },
    questions: {
      type: Type.ARRAY,
      description:
        'Exactly 2 BRAND-NEW multiple-choice questions testing this concept from fresh angles.',
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          prompt: { type: Type.STRING },
          options: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          correctIndex: { type: Type.INTEGER },
          explanationEn: { type: Type.STRING },
          explanationHinglish: { type: Type.STRING },
          supportingQuote: { type: Type.STRING },
          isInNotes: { type: Type.BOOLEAN },
        },
        required: [
          'id',
          'prompt',
          'options',
          'correctIndex',
          'explanationEn',
          'explanationHinglish',
          'supportingQuote',
          'isInNotes',
        ],
      },
    },
  },
  required: [
    'simpleExplanationEn',
    'simpleExplanationHinglish',
    'everydayExampleEn',
    'everydayExampleHinglish',
    'questions',
  ],
};

function validateRemediationOutput(
  parsed: unknown,
  conceptId: string,
  hasNotes: boolean
): RemediationPack {
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Remediation response is not an object.');
  }

  const raw = parsed as Partial<RawRemediationResponse>;

  if (
    !raw.simpleExplanationEn?.trim() ||
    !raw.simpleExplanationHinglish?.trim() ||
    !raw.everydayExampleEn?.trim() ||
    !raw.everydayExampleHinglish?.trim()
  ) {
    throw new Error('Missing simpler explanation or everyday example.');
  }

  if (!Array.isArray(raw.questions) || raw.questions.length !== 2) {
    throw new Error('Remediation must include exactly 2 new questions.');
  }

  const questions: QuizQuestion[] = raw.questions.map((q, idx) => {
    if (!q.prompt?.trim()) {
      throw new Error(`Remediation question ${idx + 1} has empty prompt.`);
    }
    if (!Array.isArray(q.options) || q.options.length !== 4) {
      throw new Error(`Remediation question ${idx + 1} must have 4 options.`);
    }
    const cleanOptions = q.options.map((opt) => String(opt || '').trim());
    if (cleanOptions.some((opt) => !opt)) {
      throw new Error(`Remediation question ${idx + 1} has blank option.`);
    }
    if (
      typeof q.correctIndex !== 'number' ||
      !Number.isInteger(q.correctIndex) ||
      q.correctIndex < 0 ||
      q.correctIndex > 3
    ) {
      throw new Error(`Remediation question ${idx + 1} has invalid correctIndex.`);
    }
    if (!q.explanationEn?.trim() || !q.explanationHinglish?.trim()) {
      throw new Error(`Remediation question ${idx + 1} missing explanation.`);
    }

    const quote =
      hasNotes && q.isInNotes && q.supportingQuote?.trim()
        ? q.supportingQuote.trim()
        : null;

    return {
      id: `rem_${conceptId}_${Date.now()}_${idx + 1}`,
      conceptId,
      prompt: q.prompt.trim(),
      options: cleanOptions as [string, string, string, string],
      correctIndex: q.correctIndex,
      explanationEn: q.explanationEn.trim(),
      explanationHinglish: q.explanationHinglish.trim(),
      supportingQuote: quote,
      isInNotes: Boolean(hasNotes && q.isInNotes && quote),
    };
  });

  return {
    conceptId,
    simpleExplanationEn: raw.simpleExplanationEn.trim(),
    simpleExplanationHinglish: raw.simpleExplanationHinglish.trim(),
    everydayExampleEn: raw.everydayExampleEn.trim(),
    everydayExampleHinglish: raw.everydayExampleHinglish.trim(),
    questions,
  };
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as Partial<RemediateRequestBody>;

    if (!body.concept?.id || !body.concept?.title) {
      return NextResponse.json(
        { error: 'Please select a valid concept to drill.' },
        { status: 400 }
      );
    }

    const hasNotes = body.sourceMode === 'notes' || body.sourceMode === 'pdf';
    const notesSlice = (body.notesText ?? '').slice(0, 14000);
    const priorList = Array.isArray(body.priorQuestionPrompts)
      ? body.priorQuestionPrompts.slice(-6)
      : [];

    const systemInstruction = `You are WeakSpot, a patient tutor helping a student fix a specific conceptual weak spot.
Generate:
1) A simpler, intuitive explanation in both English and natural Hinglish (Romanized Hindi + English technical terms) that directly clears up any confusion.
2) One memorable everyday example or analogy in both English and Hinglish.
3) Exactly 2 BRAND-NEW multiple-choice questions testing the same concept from fresh angles (do NOT repeat or lightly paraphrase any previous question).

Rules:
- Each MCQ has 4 options where the 3 wrong options target plausible misconceptions.
- Grounding: ${
      hasNotes
        ? 'Notes WERE provided. Quote the exact verbatim supporting sentence from the notes in supportingQuote and set isInNotes=true whenever the notes cover it. If not in the notes, set isInNotes=false, supportingQuote="", and state clearly in both explanations that it is not in the notes (General knowledge).'
        : 'No notes were provided (topic-only mode). Set isInNotes=false and supportingQuote="".'
    }`;

    const prompt = `Study Topic: ${body.sourceTitle || 'Study Session'}
Weak Concept to Fix: ${body.concept.title}
Concept Summary: ${body.concept.shortExplanation}
${
  body.concept.lastWrongSummary
    ? `Student's Recent Mistake: ${body.concept.lastWrongSummary}`
    : ''
}
${
  priorList.length > 0
    ? `Previous Questions (DO NOT REPEAT THESE):\n- ${priorList.join('\n- ')}`
    : ''
}
${hasNotes && notesSlice ? `\n--- STUDENT NOTES ---\n${notesSlice}\n--- END NOTES ---` : ''}`;

    const pack = await generateValidatedJson({
      prompt,
      systemInstruction,
      responseSchema: remediationSchema,
      validate: (parsed) =>
        validateRemediationOutput(parsed, body.concept!.id, hasNotes),
    });

    return NextResponse.json(pack);
  } catch (error) {
    const mapped = mapGeminiError(error);
    return NextResponse.json(
      { error: mapped.message, code: mapped.code },
      { status: mapped.status }
    );
  }
}
