export type InputMode = 'notes' | 'pdf' | 'topic';
export type LanguageMode = 'english' | 'hinglish';
export type MasteryLevel = 'unassessed' | 'weak' | 'okay' | 'strong';
export type StudyStage =
  | 'input'
  | 'diagnostic'
  | 'dashboard'
  | 'remediation'
  | 'buddy'
  | 'revision'
  | 'docs'
  | 'search'
  | 'voice'
  | 'translate'
  | 'arena';
export type ConfidenceLevel = 'sure' | 'unsure' | 'guessing';
export type ConfidenceFlag = 'misconception' | 'lucky_guess' | null;

export const MAX_NOTES_CHARS = 25000;
export const MAX_TOPIC_CHARS = 300;
export const MAX_PDF_BYTES = 5 * 1024 * 1024;
export const MAX_CHAT_HISTORY = 8;

export interface StudySource {
  mode: InputMode;
  title: string;
  rawText: string;
  fileName?: string;
}

export interface Concept {
  id: string;
  title: string;
  shortExplanation: string;
  mastery: MasteryLevel;
  correctCount: number;
  attempts: number;
  remediationStreak: number;
  confidenceFlag?: ConfidenceFlag;
  lastWrongSummary?: string;
}

export interface QuizQuestion {
  id: string;
  conceptId: string;
  prompt: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanationEn: string;
  explanationHinglish: string;
  supportingQuote: string | null;
  isInNotes: boolean;
}

export interface AnsweredQuestion {
  optionIndex: number;
  confidence: ConfidenceLevel;
}

export interface QuizAttempt {
  questionId: string;
  conceptId: string;
  questionPrompt: string;
  selectedIndex: number;
  selectedOption: string;
  correctOption: string;
  confidence: ConfidenceLevel;
  isCorrect: boolean;
  phase: 'diagnostic' | 'remediation';
}

export interface RemediationPack {
  conceptId: string;
  simpleExplanationEn: string;
  simpleExplanationHinglish: string;
  everydayExampleEn: string;
  everydayExampleHinglish: string;
  questions: QuizQuestion[];
}

export interface ChatMessage {
  id: string;
  role: 'buddy' | 'student';
  content: string;
}

export interface StudyContextPayload {
  sourceMode: InputMode;
  sourceTitle: string;
  notesExcerpt: string;
  summary: string;
  concepts: Array<{
    id: string;
    title: string;
    mastery: MasteryLevel;
    confidenceFlag?: ConfidenceFlag;
    lastWrongSummary?: string;
  }>;
  wrongAnswers: Array<{
    conceptTitle: string;
    question: string;
    chosen: string;
    correct: string;
    confidence: ConfidenceLevel;
  }>;
  unattemptedQuestions: string[];
}

export interface RevisionSheetItem {
  conceptId: string;
  title: string;
  isMisconception: boolean;
  shortExplanationEn: string;
  shortExplanationHinglish: string;
  exampleEn: string;
  exampleHinglish: string;
  commonMistakeEn: string;
  commonMistakeHinglish: string;
}

export interface RevisionSheetData {
  title: string;
  items: RevisionSheetItem[];
}

export const MIN_TEACH_BACK_CHARS = 25;
export const MIN_TEACH_BACK_WORDS = 5;
export const MAX_TEACH_BACK_CHARS = 2000;

export interface TeachBackFeedback {
  conceptId: string;
  isGoodExplanation: boolean;
  overallNote: string;
  whatWasCorrect: string[];
  whatWasMissing: string[];
  whatWasWrong: string[];
  followUpQuestion: string;
  comparedAgainst: 'notes' | 'general_knowledge';
}
