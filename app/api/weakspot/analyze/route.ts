import { NextRequest, NextResponse } from 'next/server';
import { Type, type Schema } from '@google/genai';
import { generateValidatedJson, mapGeminiError } from '@/lib/gemini';
import {
  MAX_NOTES_CHARS,
  MAX_TOPIC_CHARS,
  type Concept,
  type InputMode,
  type QuizQuestion,
} from '@/lib/types';

interface AnalyzeRequestBody {
  mode: InputMode;
  content: string;
  fileName?: string;
}

interface RawAnalyzeResponse {
  title: string;
  summary: string;
  concepts: Array<{
    id: string;
    title: string;
    shortExplanation: string;
  }>;
  diagnosticQuiz: Array<{
    id: string;
    conceptId: string;
    prompt: string;
    options: string[];
    correctIndex: number;
    explanationEn: string;
    explanationHinglish: string;
    supportingQuote: string;
    isInNotes: boolean;
  }>;
}

const analyzeSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    title: {
      type: Type.STRING,
      description: 'Short, clean study topic title (3 to 8 words).',
    },
    summary: {
      type: Type.STRING,
      description: 'Crisp 2 to 4 sentence summary of the study material.',
    },
    concepts: {
      type: Type.ARRAY,
      description: 'Exactly 5 to 8 key concepts from the study material.',
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING, description: 'Short stable ID like c1, c2.' },
          title: { type: Type.STRING, description: 'Concise concept name.' },
          shortExplanation: {
            type: Type.STRING,
            description: 'One clear sentence summarizing this concept.',
          },
        },
        required: ['id', 'title', 'shortExplanation'],
      },
    },
    diagnosticQuiz: {
      type: Type.ARRAY,
      description: 'Exactly 1 diagnostic MCQ per concept, matching conceptId.',
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING, description: 'Question ID like q1, q2.' },
          conceptId: {
            type: Type.STRING,
            description: 'Must match one of the concept IDs exactly.',
          },
          prompt: {
            type: Type.STRING,
            description: 'Clear diagnostic multiple-choice question.',
          },
          options: {
            type: Type.ARRAY,
            description: 'Exactly 4 distinct answer choices.',
            items: { type: Type.STRING },
          },
          correctIndex: {
            type: Type.INTEGER,
            description: '0-based index (0, 1, 2, or 3) of the correct option.',
          },
          explanationEn: {
            type: Type.STRING,
            description:
              'Clear English explanation of why the correct option is right and why the wrong misconceptions fail.',
          },
          explanationHinglish: {
            type: Type.STRING,
            description:
              'Natural Hinglish (Romanized Hindi + English technical terms) explanation of why the right option works and why wrong misconceptions fail.',
          },
          supportingQuote: {
            type: Type.STRING,
            description:
              'Exact verbatim sentence or line quoted from the student notes supporting the answer. Empty string if notes were not provided or detail is not in the notes.',
          },
          isInNotes: {
            type: Type.BOOLEAN,
            description:
              'True only if student notes were given AND the supportingQuote comes directly from those notes.',
          },
        },
        required: [
          'id',
          'conceptId',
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
  required: ['title', 'summary', 'concepts', 'diagnosticQuiz'],
};

function validateAnalyzeOutput(
  parsed: unknown,
  hasNotes: boolean
): {
  title: string;
  summary: string;
  concepts: Concept[];
  diagnosticQuiz: QuizQuestion[];
} {
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Response is not an object.');
  }

  const raw = parsed as Partial<RawAnalyzeResponse>;

  if (!raw.title || typeof raw.title !== 'string' || !raw.title.trim()) {
    throw new Error('Missing study title.');
  }
  if (!raw.summary || typeof raw.summary !== 'string' || !raw.summary.trim()) {
    throw new Error('Missing summary.');
  }
  if (!Array.isArray(raw.concepts) || raw.concepts.length < 5 || raw.concepts.length > 8) {
    throw new Error(
      `Expected 5 to 8 concepts, received ${Array.isArray(raw.concepts) ? raw.concepts.length : 0}.`
    );
  }
  if (!Array.isArray(raw.diagnosticQuiz) || raw.diagnosticQuiz.length < raw.concepts.length) {
    throw new Error('Diagnostic quiz must include 1 MCQ per concept.');
  }

  const concepts: Concept[] = raw.concepts.map((c, idx) => {
    const id = String(c.id || `c${idx + 1}`).trim();
    const title = String(c.title || '').trim();
    const shortExplanation = String(c.shortExplanation || '').trim();
    if (!title || !shortExplanation) {
      throw new Error(`Concept at index ${idx} is missing title or explanation.`);
    }
    return {
      id,
      title,
      shortExplanation,
      mastery: 'unassessed',
      correctCount: 0,
      attempts: 0,
      remediationStreak: 0,
    };
  });

  const conceptIds = new Set(concepts.map((c) => c.id));
  const seenConcepts = new Set<string>();
  const diagnosticQuiz: QuizQuestion[] = [];

  for (let i = 0; i < raw.diagnosticQuiz.length; i++) {
    const q = raw.diagnosticQuiz[i];
    const conceptId = String(q.conceptId || '').trim();
    if (!conceptIds.has(conceptId) || seenConcepts.has(conceptId)) {
      continue;
    }

    if (!q.prompt || typeof q.prompt !== 'string' || !q.prompt.trim()) {
      throw new Error(`Question ${i + 1} has an empty prompt.`);
    }
    if (!Array.isArray(q.options) || q.options.length !== 4) {
      throw new Error(`Question ${i + 1} must have exactly 4 options.`);
    }
    const cleanOptions = q.options.map((opt) => String(opt || '').trim());
    if (cleanOptions.some((opt) => !opt)) {
      throw new Error(`Question ${i + 1} contains an empty option.`);
    }
    if (
      typeof q.correctIndex !== 'number' ||
      !Number.isInteger(q.correctIndex) ||
      q.correctIndex < 0 ||
      q.correctIndex > 3
    ) {
      throw new Error(`Question ${i + 1} has invalid correctIndex.`);
    }
    if (!q.explanationEn?.trim() || !q.explanationHinglish?.trim()) {
      throw new Error(`Question ${i + 1} is missing English or Hinglish explanation.`);
    }

    const quote = hasNotes && q.isInNotes && q.supportingQuote?.trim()
      ? q.supportingQuote.trim()
      : null;

    seenConcepts.add(conceptId);
    diagnosticQuiz.push({
      id: String(q.id || `diag_${i + 1}`).trim(),
      conceptId,
      prompt: q.prompt.trim(),
      options: cleanOptions as [string, string, string, string],
      correctIndex: q.correctIndex,
      explanationEn: q.explanationEn.trim(),
      explanationHinglish: q.explanationHinglish.trim(),
      supportingQuote: quote,
      isInNotes: Boolean(hasNotes && q.isInNotes && quote),
    });
  }

  if (diagnosticQuiz.length !== concepts.length) {
    throw new Error(
      `Expected 1 MCQ per concept (${concepts.length}), matched ${diagnosticQuiz.length}.`
    );
  }

  return {
    title: raw.title.trim(),
    summary: raw.summary.trim(),
    concepts,
    diagnosticQuiz,
  };
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as Partial<AnalyzeRequestBody>;
    const mode: InputMode =
      body.mode === 'pdf' || body.mode === 'topic' ? body.mode : 'notes';
    const content = typeof body.content === 'string' ? body.content.trim() : '';

    if (!content) {
      return NextResponse.json(
        {
          error:
            mode === 'topic'
              ? 'Please type a topic before starting.'
              : 'Your study notes are empty. Paste notes, upload a PDF, or load the demo notes first.',
        },
        { status: 400 }
      );
    }

    if (mode === 'topic' && content.length > MAX_TOPIC_CHARS) {
      return NextResponse.json(
        {
          error: `Topic input is too long (${content.length} characters). Keep topic prompts under ${MAX_TOPIC_CHARS} characters, or switch to Paste Notes.`,
        },
        { status: 400 }
      );
    }

    if (mode !== 'topic' && content.length > MAX_NOTES_CHARS) {
      return NextResponse.json(
        {
          error: `Your notes are ${content.length.toLocaleString()} characters, exceeding the ${MAX_NOTES_CHARS.toLocaleString()}-character limit. Trim them slightly and try again.`,
        },
        { status: 413 }
      );
    }

    const hasNotes = mode === 'notes' || mode === 'pdf';

    const systemInstruction = `You are WeakSpot, a precision academic diagnostic engine.
Given study notes or a topic, produce:
1) A short 2-4 sentence summary.
2) 5 to 8 distinct, testable key concepts (aim for 6 when appropriate).
3) Exactly 1 diagnostic multiple-choice question (MCQ) per concept (matching each concept's id 1-to-1).

MCQ Quality Rules:
- Every MCQ has exactly 4 realistic options.
- The 3 wrong options MUST reflect genuine, common student misconceptions (never absurd jokes or "all of the above").
- Provide both explanationEn (clear, friendly English) and explanationHinglish (natural conversational Hinglish using Romanized Hindi + English technical terms, like "Process aur thread alag hote hain kyunki...").
- Explain BOTH why the right answer is correct and why the misconception distractors are wrong.
- Grounding rule: ${
      hasNotes
        ? 'Student notes WERE provided. For each question, find the exact verbatim supporting sentence/line from the notes and place it in supportingQuote with isInNotes=true. If the answer relies on knowledge not written in the notes, set isInNotes=false, supportingQuote="", and explicitly state in both explanations that this point was not covered in the notes (General knowledge).'
        : 'Only a topic name was provided (no notes). Set isInNotes=false and supportingQuote="" for every question.'
    }`;

    const prompt = hasNotes
      ? `Analyze these student study notes and build the summary, 5-8 key concepts, and 1 diagnostic MCQ per concept:\n\n--- STUDENT NOTES ---\n${content}\n--- END NOTES ---`
      : `Create a study summary, 5-8 core key concepts, and 1 misconception-based diagnostic MCQ per concept for this topic:\n\nTopic: ${content}`;

    const data = await generateValidatedJson({
      prompt,
      systemInstruction,
      responseSchema: analyzeSchema,
      validate: (parsed) => validateAnalyzeOutput(parsed, hasNotes),
    });

    return NextResponse.json(data);
  } catch (error) {
    const mapped = mapGeminiError(error);
    return NextResponse.json(
      { error: mapped.message, code: mapped.code },
      { status: mapped.status }
    );
  }
}
