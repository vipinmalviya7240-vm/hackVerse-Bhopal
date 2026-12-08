import { NextRequest, NextResponse } from 'next/server';
import { generateContentWithFallback, mapGeminiError } from '@/lib/gemini';
import {
  MAX_CHAT_HISTORY,
  type ChatMessage,
  type LanguageMode,
  type StudyContextPayload,
} from '@/lib/types';

interface ChatRequestBody {
  messages: ChatMessage[];
  studyContext: StudyContextPayload;
  language: LanguageMode;
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as Partial<ChatRequestBody>;
    const allMessages = Array.isArray(body.messages) ? body.messages : [];
    const studyContext = body.studyContext;
    const language: LanguageMode =
      body.language === 'hinglish' ? 'hinglish' : 'english';

    if (!studyContext || !studyContext.sourceTitle) {
      return NextResponse.json(
        { error: 'Start a study session first before chatting with Ask Buddy.' },
        { status: 400 }
      );
    }

    const recentMessages = allMessages
      .filter((m) => m && typeof m.content === 'string' && m.content.trim())
      .slice(-MAX_CHAT_HISTORY);

    const lastUserMessage = recentMessages[recentMessages.length - 1];
    if (!lastUserMessage || lastUserMessage.role !== 'student') {
      return NextResponse.json(
        { error: 'Please type a question for Ask Buddy.' },
        { status: 400 }
      );
    }

    const hasNotes =
      studyContext.sourceMode === 'notes' || studyContext.sourceMode === 'pdf';

    const conceptList = Array.isArray(studyContext.concepts)
      ? studyContext.concepts
      : [];
    const wrongList = Array.isArray(studyContext.wrongAnswers)
      ? studyContext.wrongAnswers
      : [];
    const unattemptedList = Array.isArray(studyContext.unattemptedQuestions)
      ? studyContext.unattemptedQuestions
      : [];

    const conceptsSummary = conceptList
      .map((c) => {
        const flagNote =
          c.confidenceFlag === 'misconception'
            ? ' [HIGH-PRIORITY MISCONCEPTION: wrong while Sure]'
            : c.confidenceFlag === 'lucky_guess'
              ? ' [LUCKY GUESS: right while Guessing, not Strong]'
              : '';
        return `- ${c.title}: mastery=${c.mastery}${flagNote}${
          c.lastWrongSummary ? ` (recent mistake: ${c.lastWrongSummary})` : ''
        }`;
      })
      .join('\n');

    const wrongAnswersSummary =
      wrongList.length > 0
        ? wrongList
            .slice(-5)
            .map(
              (w) =>
                `- [${w.conceptTitle}] Q: "${w.question}" | Student picked: "${w.chosen}" (confidence: ${w.confidence}) | Correct: "${w.correct}"`
            )
            .join('\n')
        : 'None so far.';

    const unattemptedSummary =
      unattemptedList.length > 0
        ? unattemptedList.map((q) => `- ${q}`).join('\n')
        : 'None.';

    const systemInstruction = `You are "Ask Buddy", the friendly, disciplined Gemini study tutor inside WeakSpot.

STRICT TUTOR RULES (follow all of these on every reply):
1. LANGUAGE: Reply strictly in ${
      language === 'hinglish'
        ? 'natural Hinglish (Romanized Hindi mixed with clear English technical terms, like an encouraging Indian college senior helping a friend).'
        : 'clear, concise, encouraging English.'
    }
2. SMALL STEPS + 1 CHECK QUESTION: Explain in small, bite-sized steps (2 to 4 short lines or bullets max). ALWAYS end with ONE short, concrete check question to verify the student understood before moving on.
3. HINT ONLY FOR UNATTEMPTED QUIZ QUESTIONS: Look at the list of UNATTEMPTED QUIZ QUESTIONS below. If the student asks about or pastes one of those unattempted questions, DO NOT reveal the answer or option letter! Give a guiding hint so they can solve it themselves.
4. NOTES GROUNDING: ${
      hasNotes
        ? 'The student provided notes below. Prioritize their notes. If the student asks something NOT covered in their notes, explicitly say "This isn\'t in your notes — General knowledge:" (or Hinglish equivalent: "Yeh tumhare notes mein nahi hai — General knowledge:") before answering.'
        : 'The student entered a topic only (no notes). Clearly answer using accurate subject knowledge.'
    }
5. STAY ON TOPIC: If the student asks an off-topic question unrelated to "${studyContext.sourceTitle}" or the concepts below (e.g. movies, recipes, random trivia), warmly decline and redirect them back to their weakest concept.
6. MASTERY BOUNDARY: Never claim you updated their mastery score—chat helps them understand, while only quiz answers change dashboard mastery.

CURRENT STUDY CONTEXT:
- Title: ${studyContext.sourceTitle}
- Source Mode: ${studyContext.sourceMode}
- Summary: ${studyContext.summary}
- Concepts & Mastery:
${conceptsSummary}
- Recent Wrong Answers:
${wrongAnswersSummary}
- UNATTEMPTED QUIZ QUESTIONS (HINT ONLY — NEVER GIVE THE ANSWER):
${unattemptedSummary}
${
  hasNotes && studyContext.notesExcerpt
    ? `\n--- STUDENT NOTES EXCERPT ---\n${studyContext.notesExcerpt.slice(0, 8000)}\n--- END NOTES ---`
    : ''
}`;

    // Map only the sliding window of recent messages to Gemini Content format
    const contents = recentMessages.map((m) => ({
      role: m.role === 'student' ? 'user' : 'model',
      parts: [{ text: m.content.trim() }],
    }));

    // Ensure conversation turns start with 'user' for clean Gemini turn alternation
    const firstUserIndex = contents.findIndex((c) => c.role === 'user');
    const normalizedContents =
      firstUserIndex > 0 ? contents.slice(firstUserIndex) : contents;

    const response = await generateContentWithFallback({
      contents: normalizedContents,
      systemInstruction,
      primaryTimeoutMs: 8000,
    });

    const reply = (response.text ?? '').trim();
    if (!reply) {
      return NextResponse.json(
        { error: 'Ask Buddy returned an empty reply. Please try sending your message again.' },
        { status: 502 }
      );
    }

    return NextResponse.json({ reply });
  } catch (error) {
    const mapped = mapGeminiError(error);
    return NextResponse.json(
      { error: mapped.message, code: mapped.code },
      { status: mapped.status }
    );
  }
}
