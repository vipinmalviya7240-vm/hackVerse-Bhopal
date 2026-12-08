'use client';

import { useRef, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  FileText,
  Languages,
  LayoutDashboard,
  MessageSquare,
} from 'lucide-react';
import { DEMO_SAMPLE_NOTES } from '@/lib/demo-sample';
import {
  buildBuddyOpener,
  countByMastery,
  getWeakestConcept,
  sortConceptsForRetesting,
  updateConceptMastery,
} from '@/lib/mastery';
import {
  MAX_CHAT_HISTORY,
  type AnsweredQuestion,
  type ChatMessage,
  type Concept,
  type ConfidenceLevel,
  type InputMode,
  type LanguageMode,
  type QuizAttempt,
  type QuizQuestion,
  type RemediationPack,
  type RevisionSheetData,
  type StudyContextPayload,
  type StudySource,
  type StudyStage,
  type TeachBackFeedback,
} from '@/lib/types';
import TopBar from './TopBar';
import StudyInputSheet from './StudyInputSheet';
import DiagnosticView from './DiagnosticView';
import MasteryDashboard from './MasteryDashboard';
import RemediationView from './RemediationView';
import AskBuddyPanel from './AskBuddyPanel';
import RevisionSheetView from './RevisionSheetView';
import DocAnalyzerPanel from './DocAnalyzerPanel';
import SearchHub from './SearchHub';
import LiveVoicePanel from './LiveVoicePanel';
import LiveTranslatePanel from './LiveTranslatePanel';
import ThreeStudyArena from './ThreeStudyArena';

async function readJsonSafe(
  res: Response
): Promise<{ data: Record<string, unknown> | null; parseFailed: boolean }> {
  const raw = await res.text();
  if (!raw.trim()) {
    return { data: null, parseFailed: false };
  }
  try {
    return {
      data: JSON.parse(raw) as Record<string, unknown>,
      parseFailed: false,
    };
  } catch {
    return { data: null, parseFailed: true };
  }
}

async function fetchWithNetworkRetry(
  url: string,
  init: RequestInit
): Promise<Response> {
  const retryableStatuses = new Set([502, 503, 504]);
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(url, init);
      if (attempt === 0 && retryableStatuses.has(res.status)) {
        await new Promise((r) => setTimeout(r, 900));
        continue;
      }
      return res;
    } catch (err) {
      if (attempt === 1) {
        throw err;
      }
      await new Promise((r) => setTimeout(r, 900));
    }
  }
  return await fetch(url, init);
}

export default function WeakSpotApp() {
  // Input state (session-only, no database)
  const [inputMode, setInputMode] = useState<InputMode>('notes');
  const [notesText, setNotesText] = useState('');
  const [topicText, setTopicText] = useState('');
  const [pdfFileName, setPdfFileName] = useState<string | null>(null);

  // Active study session state
  const [stage, setStage] = useState<StudyStage>('input');
  const [language, setLanguage] = useState<LanguageMode>('english');
  const [source, setSource] = useState<StudySource | null>(null);
  const [summary, setSummary] = useState('');
  const [concepts, setConcepts] = useState<Concept[]>([]);
  const [diagnosticQuiz, setDiagnosticQuiz] = useState<QuizQuestion[]>([]);
  const [diagnosticIndex, setDiagnosticIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, AnsweredQuestion>>({});
  const [attempts, setAttempts] = useState<QuizAttempt[]>([]);

  // Remediation state
  const [activeRemediationConceptId, setActiveRemediationConceptId] = useState<
    string | null
  >(null);
  const [remediationPacks, setRemediationPacks] = useState<
    Record<string, RemediationPack>
  >({});
  const [isRemediationLoading, setIsRemediationLoading] = useState(false);
  const [remediationError, setRemediationError] = useState<string | null>(null);

  // Last-night revision sheet state
  const [revisionSheet, setRevisionSheet] = useState<RevisionSheetData | null>(
    null
  );
  const [isRevisionLoading, setIsRevisionLoading] = useState(false);
  const [revisionError, setRevisionError] = useState<string | null>(null);
  const [noWeakNotice, setNoWeakNotice] = useState<string | null>(null);

  // Teach It Back state (feedback only — never alters mastery)
  const [teachBackFeedback, setTeachBackFeedback] = useState<
    Record<string, TeachBackFeedback>
  >({});
  const [teachBackLoadingId, setTeachBackLoadingId] = useState<string | null>(
    null
  );
  const [teachBackErrors, setTeachBackErrors] = useState<
    Record<string, string | null>
  >({});

  // Ask Buddy chat state
  const msgSeqRef = useRef(0);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [hasStudentChatted, setHasStudentChatted] = useState(false);
  const [isChatSending, setIsChatSending] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);

  // Analysis loading & error
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analyzeError, setAnalyzeError] = useState<string | null>(null);

  // One-time animation tracking (prevents replays on unrelated reruns/tab switches)
  const [freshFeedbackId, setFreshFeedbackId] = useState<string | null>(null);
  const everWeakRef = useRef<Set<string>>(new Set());
  const playedUpgradeRef = useRef<Set<string>>(new Set());
  const pendingUpgradesRef = useRef<Set<string>>(new Set());
  const [activeDashboardUpgrades, setActiveDashboardUpgrades] = useState<
    string[]
  >([]);

  const hasSession = Boolean(source && concepts.length > 0);
  const counts = countByMastery(concepts);
  const weakestConcept = getWeakestConcept(concepts);

  function resetSession() {
    setSource(null);
    setSummary('');
    setConcepts([]);
    setDiagnosticQuiz([]);
    setDiagnosticIndex(0);
    setAnswers({});
    setAttempts([]);
    setActiveRemediationConceptId(null);
    setRemediationPacks({});
    setRemediationError(null);
    setRevisionSheet(null);
    setRevisionError(null);
    setNoWeakNotice(null);
    setTeachBackFeedback({});
    setTeachBackLoadingId(null);
    setTeachBackErrors({});
    setChatMessages([]);
    setHasStudentChatted(false);
    setChatError(null);
    setAnalyzeError(null);
    setFreshFeedbackId(null);
    everWeakRef.current = new Set();
    playedUpgradeRef.current = new Set();
    pendingUpgradesRef.current = new Set();
    setActiveDashboardUpgrades([]);
    setStage('input');
  }

  function navigateToStage(nextStage: StudyStage) {
    setFreshFeedbackId(null);
    if (nextStage === 'dashboard') {
      const newlyUpgraded = Array.from(pendingUpgradesRef.current);
      if (newlyUpgraded.length > 0) {
        newlyUpgraded.forEach((id) => playedUpgradeRef.current.add(id));
        pendingUpgradesRef.current.clear();
        setActiveDashboardUpgrades(newlyUpgraded);
      } else {
        setActiveDashboardUpgrades([]);
      }
    } else {
      setActiveDashboardUpgrades([]);
    }
    setStage(nextStage);
  }

  function handleLoadDemoNotes() {
    setInputMode('notes');
    setNotesText(DEMO_SAMPLE_NOTES);
    setPdfFileName(null);
    setAnalyzeError(null);
    setStage('input');
  }

  async function handleAnalyze() {
    const content = inputMode === 'topic' ? topicText.trim() : notesText.trim();
    if (!content) return;

    setIsAnalyzing(true);
    setAnalyzeError(null);

    try {
      const res = await fetchWithNetworkRetry('/api/weakspot/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: inputMode,
          content,
          fileName: pdfFileName ?? undefined,
        }),
      });

      const { data } = await readJsonSafe(res);
      if (!res.ok || !data) {
        const serverErr =
          typeof data?.error === 'string' ? data.error : null;
        setAnalyzeError(
          serverErr ||
            `Server returned an unexpected response (HTTP ${res.status}). Please try again.`
        );
        return;
      }

      const nextSource: StudySource = {
        mode: inputMode,
        title: String(data.title ?? ''),
        rawText: content,
        fileName: pdfFileName ?? undefined,
      };

      const nextConcepts = (data.concepts as Concept[]) ?? [];
      const nextQuiz = (data.diagnosticQuiz as QuizQuestion[]) ?? [];

      setSource(nextSource);
      setSummary(String(data.summary ?? ''));
      setConcepts(nextConcepts);
      setDiagnosticQuiz(nextQuiz);
      setDiagnosticIndex(0);
      setAnswers({});
      setAttempts([]);
      setRemediationPacks({});
      setActiveRemediationConceptId(null);
      setRemediationError(null);
      setRevisionSheet(null);
      setRevisionError(null);
      setNoWeakNotice(null);
      setTeachBackFeedback({});
      setTeachBackLoadingId(null);
      setTeachBackErrors({});
      setHasStudentChatted(false);
      setChatError(null);
      setFreshFeedbackId(null);
      everWeakRef.current = new Set();
      playedUpgradeRef.current = new Set();
      pendingUpgradesRef.current = new Set();
      setActiveDashboardUpgrades([]);
      setChatMessages([
        {
          id: 'buddy_open',
          role: 'buddy',
          content: buildBuddyOpener(nextConcepts, nextSource.title, language),
        },
      ]);
      navigateToStage('diagnostic');
    } catch {
      setAnalyzeError(
        'Network error while contacting Gemini. Please check your connection and try again.'
      );
    } finally {
      setIsAnalyzing(false);
    }
  }

  function handleQuizAnswer(
    question: QuizQuestion,
    optionIndex: number,
    confidence: ConfidenceLevel,
    phase: 'diagnostic' | 'remediation'
  ) {
    if (answers[question.id] !== undefined) return;

    const isCorrect = optionIndex === question.correctIndex;
    const chosenText = question.options[optionIndex];
    const correctText = question.options[question.correctIndex];
    const wrongSummary = isCorrect
      ? undefined
      : `Chose "${chosenText}" (${confidence}) instead of "${correctText}" on "${question.prompt}"`;

    setAnswers((prev) => ({
      ...prev,
      [question.id]: { optionIndex, confidence },
    }));
    setFreshFeedbackId(question.id);
    setAttempts((prev) => [
      ...prev,
      {
        questionId: question.id,
        conceptId: question.conceptId,
        questionPrompt: question.prompt,
        selectedIndex: optionIndex,
        selectedOption: chosenText,
        correctOption: correctText,
        confidence,
        isCorrect,
        phase,
      },
    ]);

    setConcepts((prevConcepts) => {
      const updated = prevConcepts.map((c) => {
        if (c.id !== question.conceptId) return c;
        const nextConcept = updateConceptMastery(
          c,
          isCorrect,
          phase,
          confidence,
          wrongSummary
        );
        if (nextConcept.mastery === 'weak') {
          everWeakRef.current.add(nextConcept.id);
        }
        if (
          nextConcept.mastery === 'strong' &&
          everWeakRef.current.has(nextConcept.id) &&
          !playedUpgradeRef.current.has(nextConcept.id)
        ) {
          pendingUpgradesRef.current.add(nextConcept.id);
        }
        return nextConcept;
      });

      if (!hasStudentChatted && source) {
        setChatMessages([
          {
            id: 'buddy_open',
            role: 'buddy',
            content: buildBuddyOpener(updated, source.title, language),
          },
        ]);
      }

      return updated;
    });
  }

  async function fetchRemediationForConcept(
    conceptId: string,
    forceRegenerate = false
  ) {
    if (!source) return;
    const target = concepts.find((c) => c.id === conceptId);
    if (!target) return;

    setActiveRemediationConceptId(conceptId);
    navigateToStage('remediation');
    setRemediationError(null);

    if (!forceRegenerate && remediationPacks[conceptId]) {
      return;
    }

    setIsRemediationLoading(true);

    const priorPrompts = [
      ...diagnosticQuiz
        .filter((q) => q.conceptId === conceptId)
        .map((q) => q.prompt),
      ...(remediationPacks[conceptId]?.questions.map((q) => q.prompt) ?? []),
    ];

    try {
      const res = await fetchWithNetworkRetry('/api/weakspot/remediate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          concept: {
            id: target.id,
            title: target.title,
            shortExplanation: target.shortExplanation,
            lastWrongSummary: target.lastWrongSummary,
          },
          sourceMode: source.mode,
          sourceTitle: source.title,
          notesText: source.mode === 'topic' ? '' : source.rawText,
          priorQuestionPrompts: priorPrompts,
        }),
      });

      const { data } = await readJsonSafe(res);
      if (!res.ok || !data) {
        const serverErr =
          typeof data?.error === 'string' ? data.error : null;
        setRemediationError(
          serverErr ||
            `Could not generate a practice drill right now (HTTP ${res.status}). Please try again.`
        );
        return;
      }

      setRemediationPacks((prev) => ({
        ...prev,
        [conceptId]: data as unknown as RemediationPack,
      }));
    } catch {
      setRemediationError(
        'Network error while generating new questions. Please try again.'
      );
    } finally {
      setIsRemediationLoading(false);
    }
  }

  async function handleGenerateRevisionSheet() {
    if (!source) return;
    setRevisionError(null);
    setNoWeakNotice(null);

    const weakOnly = sortConceptsForRetesting(concepts).filter(
      (c) => c.mastery === 'weak' || c.confidenceFlag === 'misconception'
    );

    if (weakOnly.length === 0) {
      setRevisionSheet(null);
      setNoWeakNotice(
        'No weak concepts or misconceptions right now! Everything you have answered is Okay or Strong, so no last-night revision sheet is needed.'
      );
      return;
    }

    setIsRevisionLoading(true);
    try {
      const res = await fetchWithNetworkRetry('/api/weakspot/revision-sheet', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sourceTitle: source.title,
          sourceMode: source.mode,
          notesText: source.mode === 'topic' ? '' : source.rawText,
          weakConcepts: weakOnly.map((c) => ({
            id: c.id,
            title: c.title,
            shortExplanation: c.shortExplanation,
            isMisconception: c.confidenceFlag === 'misconception',
            lastWrongSummary: c.lastWrongSummary,
          })),
        }),
      });

      const { data } = await readJsonSafe(res);
      if (!res.ok || !data) {
        const serverErr =
          typeof data?.error === 'string' ? data.error : null;
        setRevisionError(
          serverErr ||
            `Could not generate the revision sheet right now (HTTP ${res.status}). Please try again.`
        );
        return;
      }

      setRevisionSheet(data as unknown as RevisionSheetData);
    } catch {
      setRevisionError(
        'Network error while building your revision sheet. Please try again.'
      );
    } finally {
      setIsRevisionLoading(false);
    }
  }

  async function handleSubmitTeachBack(concept: Concept, explanation: string) {
    if (!source || teachBackLoadingId) return;

    setTeachBackLoadingId(concept.id);
    setTeachBackErrors((prev) => ({ ...prev, [concept.id]: null }));

    try {
      const res = await fetchWithNetworkRetry('/api/weakspot/teach-back', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          concept: {
            id: concept.id,
            title: concept.title,
            shortExplanation: concept.shortExplanation,
          },
          studentExplanation: explanation,
          sourceMode: source.mode,
          sourceTitle: source.title,
          notesText: source.mode === 'topic' ? '' : source.rawText,
          language,
        }),
      });

      const { data } = await readJsonSafe(res);
      if (!res.ok || !data) {
        const serverErr =
          typeof data?.error === 'string' ? data.error : null;
        setTeachBackErrors((prev) => ({
          ...prev,
          [concept.id]:
            serverErr ||
            `Could not assess your explanation right now (HTTP ${res.status}). Please try again.`,
        }));
        return;
      }

      // Feedback only — never modifies concept mastery
      setTeachBackFeedback((prev) => ({
        ...prev,
        [concept.id]: data as unknown as TeachBackFeedback,
      }));
    } catch {
      setTeachBackErrors((prev) => ({
        ...prev,
        [concept.id]:
          'Network error while checking your explanation. Please try again.',
      }));
    } finally {
      setTeachBackLoadingId(null);
    }
  }

  function handleLanguageToggle(nextLang: LanguageMode) {
    setFreshFeedbackId(null);
    setLanguage(nextLang);
    if (!hasStudentChatted && source && concepts.length > 0) {
      setChatMessages([
        {
          id: 'buddy_open',
          role: 'buddy',
          content: buildBuddyOpener(concepts, source.title, nextLang),
        },
      ]);
    }
  }

  function buildStudyContext(): StudyContextPayload {
    const conceptTitleMap = new Map(concepts.map((c) => [c.id, c.title]));

    const wrongAnswers = attempts
      .filter((a) => !a.isCorrect)
      .map((a) => ({
        conceptTitle: conceptTitleMap.get(a.conceptId) ?? 'Concept',
        question: a.questionPrompt,
        chosen: a.selectedOption,
        correct: a.correctOption,
        confidence: a.confidence,
      }));

    const activeRemediationQuestions = Object.values(remediationPacks).flatMap(
      (p) => p.questions
    );
    const unattemptedQuestions = [...diagnosticQuiz, ...activeRemediationQuestions]
      .filter((q) => answers[q.id] === undefined)
      .map((q) => q.prompt);

    return {
      sourceMode: source?.mode ?? 'notes',
      sourceTitle: source?.title ?? '',
      notesExcerpt: source && source.mode !== 'topic' ? source.rawText : '',
      summary,
      concepts: concepts.map((c) => ({
        id: c.id,
        title: c.title,
        mastery: c.mastery,
        confidenceFlag: c.confidenceFlag,
        lastWrongSummary: c.lastWrongSummary,
      })),
      wrongAnswers,
      unattemptedQuestions,
    };
  }

  async function sendChatHistory(historyToSend: ChatMessage[]) {
    if (!source || isChatSending) return;
    setIsChatSending(true);
    setChatError(null);

    try {
      const res = await fetchWithNetworkRetry('/api/weakspot/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: historyToSend.slice(-MAX_CHAT_HISTORY),
          studyContext: buildStudyContext(),
          language,
        }),
      });

      const { data } = await readJsonSafe(res);
      if (!res.ok || !data || typeof data.reply !== 'string') {
        const serverErr =
          typeof data?.error === 'string' ? data.error : null;
        setChatError(
          serverErr ||
            `Ask Buddy ran into an error (HTTP ${res.status}). Please try sending again.`
        );
        return;
      }

      msgSeqRef.current += 1;
      const buddyId = `buddy_${msgSeqRef.current}`;
      const replyText = data.reply;
      setChatMessages((prev) => [
        ...prev,
        {
          id: buddyId,
          role: 'buddy',
          content: replyText,
        },
      ]);
    } catch {
      setChatError(
        'Connection interrupted while talking to Ask Buddy. Click Retry below to resend.'
      );
    } finally {
      setIsChatSending(false);
    }
  }

  async function handleSendChatMessage(text: string) {
    if (!source || isChatSending) return;

    msgSeqRef.current += 1;
    const studentMsg: ChatMessage = {
      id: `student_${msgSeqRef.current}`,
      role: 'student',
      content: text,
    };

    const nextHistory = [...chatMessages, studentMsg];
    setChatMessages(nextHistory);
    setHasStudentChatted(true);
    await sendChatHistory(nextHistory);
  }

  async function handleRetryChatMessage() {
    if (!source || isChatSending) return;
    const hasStudentMessage = chatMessages.some((m) => m.role === 'student');
    if (!hasStudentMessage) return;
    await sendChatHistory(chatMessages);
  }

  function handleAskBuddyAboutConcept(concept: Concept) {
    navigateToStage('buddy');
    const prompt =
      language === 'hinglish'
        ? `Mujhe "${concept.title}" chhote steps mein samjha sakte ho?`
        : `Can you help me understand "${concept.title}" in small steps?`;
    handleSendChatMessage(prompt);
  }

  function renderEmptyState(
    heading: string,
    description: string,
    Icon: typeof BookOpen
  ) {
    return (
      <div className="mx-auto max-w-[720px] px-6 py-16">
        <div className="rounded-[12px] border border-[#2E3332] bg-[#1C1F1F] p-8 text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-[12px] border border-[#B57BFF]/40 bg-[#121414]">
            <Icon className="h-6 w-6 text-[#C9A0FF]" />
          </div>
          <h2 className="text-xl font-bold text-[#F2F2F2]">{heading}</h2>
          <p className="mx-auto mt-2 max-w-md text-base leading-relaxed text-[#A8B0AD]">
            {description}
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => setStage('input')}
              className="ws-lift inline-flex items-center gap-2 rounded-[12px] bg-[#1F6F43] px-5 py-3 text-sm font-semibold text-[#F2F2F2] transition-colors hover:bg-[#268551]"
            >
              <span>Go to Study Input</span>
              <ArrowRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={handleLoadDemoNotes}
              className="ws-lift inline-flex items-center gap-2 rounded-[12px] border border-[#B57BFF]/45 bg-[#121414] px-5 py-3 text-sm font-semibold text-[#C9A0FF] transition-colors hover:border-[#B57BFF] hover:bg-[#B57BFF]/10"
            >
              <span>Load Demo Notes</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#121414] text-[#F2F2F2]">
      <TopBar
        activeStage={stage}
        hasSession={hasSession}
        weakCount={counts.weak}
        onSelectStage={navigateToStage}
        onPrimaryAction={hasSession ? resetSession : handleLoadDemoNotes}
      />

      {/* Active Session Strip + English / Hinglish Toggle */}
      {hasSession && source && stage !== 'input' && (
        <div className="border-b border-[#2E3332] bg-[#1C1F1F]">
          <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-4 px-6 py-3">
            <div className="flex flex-wrap items-center gap-2.5 text-sm text-[#A8B0AD] min-w-0">
              <span className="font-semibold text-[#F2F2F2] truncate max-w-[280px] sm:max-w-[440px]">
                {source.title}
              </span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                <span className="font-semibold text-[#6FCF97]">
                  {counts.strong} strong
                </span>{' '}
                · {counts.okay} okay ·{' '}
                <span className="font-semibold text-[#FF6B81]">
                  {counts.weak} weak
                </span>
              </span>
            </div>

            <div
              role="group"
              aria-label="Explanation and chat language"
              className="inline-flex items-center gap-1 rounded-[10px] border border-[#2E3332] bg-[#121414] p-1 shrink-0"
            >
              <span className="px-2 text-[#C9A0FF]" aria-hidden="true">
                <Languages className="h-4 w-4" />
              </span>
              {(
                [
                  { id: 'english', label: 'English' },
                  { id: 'hinglish', label: 'Hinglish' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleLanguageToggle(item.id)}
                  aria-pressed={language === item.id}
                  className={`rounded-[8px] px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                    language === item.id
                      ? 'bg-[#7C3AED] text-[#F2F2F2]'
                      : 'text-[#A8B0AD] hover:text-[#F2F2F2]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Main Study Cockpit Area */}
      <main>
        {stage === 'input' && (
          <StudyInputSheet
            mode={inputMode}
            notesText={notesText}
            topicText={topicText}
            pdfFileName={pdfFileName}
            isAnalyzing={isAnalyzing}
            errorMessage={analyzeError}
            onModeChange={setInputMode}
            onNotesChange={setNotesText}
            onTopicChange={setTopicText}
            onPdfParsed={(fileName, text) => {
              setPdfFileName(fileName);
              setNotesText(text);
            }}
            onLoadDemo={handleLoadDemoNotes}
            onClearError={() => setAnalyzeError(null)}
            onAnalyze={handleAnalyze}
          />
        )}

        {stage === 'diagnostic' &&
          (!hasSession || !source
            ? renderEmptyState(
                'No quiz generated yet',
                'Start on the Study tab by pasting notes, uploading a PDF, typing a topic, or loading the OS Demo Notes.',
                BookOpen
              )
            : (
                <div className="mx-auto max-w-[960px] px-6 py-8">
                  <DiagnosticView
                    title={source.title}
                    summary={summary}
                    concepts={concepts}
                    questions={diagnosticQuiz}
                    answers={answers}
                    freshFeedbackId={freshFeedbackId}
                    currentIndex={diagnosticIndex}
                    language={language}
                    sourceMode={source.mode}
                    onIndexChange={(idx) => {
                      setFreshFeedbackId(null);
                      setDiagnosticIndex(idx);
                    }}
                    onAnswer={(q, idx, conf) =>
                      handleQuizAnswer(q, idx, conf, 'diagnostic')
                    }
                    onFeedbackAnimationEnd={() => setFreshFeedbackId(null)}
                    onGoToDashboard={() => navigateToStage('dashboard')}
                  />
                </div>
              ))}

        {stage === 'dashboard' &&
          (!hasSession || !source
            ? renderEmptyState(
                'Your mastery dashboard is empty',
                'Analyze your study notes and take the quick diagnostic quiz to map Strong, Okay, Weak, and Misconception concepts here.',
                LayoutDashboard
              )
            : (
                <div className="mx-auto max-w-[1040px] px-6 py-8">
                  <MasteryDashboard
                    title={source.title}
                    summary={summary}
                    concepts={concepts}
                    sourceMode={source.mode}
                    language={language}
                    highlightedUpgradeIds={activeDashboardUpgrades}
                    teachBackFeedback={teachBackFeedback}
                    teachBackLoadingId={teachBackLoadingId}
                    teachBackErrors={teachBackErrors}
                    onSubmitTeachBack={handleSubmitTeachBack}
                    onStartRemediation={(conceptId) => {
                      const targetId =
                        conceptId ?? getWeakestConcept(concepts)?.id;
                      if (targetId) {
                        fetchRemediationForConcept(targetId);
                      }
                    }}
                    onAskBuddyAboutConcept={handleAskBuddyAboutConcept}
                    onReturnToDiagnostic={() => navigateToStage('diagnostic')}
                  />
                </div>
              ))}

        {stage === 'remediation' &&
          (!hasSession || !source
            ? renderEmptyState(
                'No concepts to drill yet',
                'Load study material on the Study tab and run the diagnostic first to unlock targeted weak-spot drills.',
                BookOpen
              )
            : (
                <div className="mx-auto max-w-[960px] px-6 py-8">
                  <RemediationView
                    concepts={concepts}
                    activeConceptId={activeRemediationConceptId}
                    pack={
                      activeRemediationConceptId
                        ? remediationPacks[activeRemediationConceptId] ?? null
                        : null
                    }
                    answers={answers}
                    freshFeedbackId={freshFeedbackId}
                    isLoading={isRemediationLoading}
                    errorMessage={remediationError}
                    language={language}
                    sourceMode={source.mode}
                    onSelectConcept={(id) => fetchRemediationForConcept(id)}
                    onRegeneratePack={(id) =>
                      fetchRemediationForConcept(id, true)
                    }
                    onAnswer={(q, idx, conf) =>
                      handleQuizAnswer(q, idx, conf, 'remediation')
                    }
                    onFeedbackAnimationEnd={() => setFreshFeedbackId(null)}
                    onBackToDashboard={() => navigateToStage('dashboard')}
                  />
                </div>
              ))}

        {stage === 'buddy' &&
          (!hasSession || !source
            ? renderEmptyState(
                'Ask Buddy is waiting for your notes',
                'Analyze your notes or load the OS Demo Notes on the Study tab so Ask Buddy can tutor your weakest concepts in context.',
                MessageSquare
              )
            : (
                <div className="mx-auto max-w-[960px] px-6 py-8">
                  <AskBuddyPanel
                    messages={chatMessages}
                    weakestConcept={weakestConcept}
                    language={language}
                    isSending={isChatSending}
                    errorMessage={chatError}
                    onSendMessage={handleSendChatMessage}
                    onRetryLastMessage={handleRetryChatMessage}
                  />
                </div>
              ))}

        {stage === 'revision' &&
          (!hasSession || !source
            ? renderEmptyState(
                'No revision sheet ready yet',
                'Start a study session and complete the diagnostic quiz to build a downloadable one-page Last-Night Revision Sheet.',
                FileText
              )
            : (
                <div className="mx-auto max-w-[960px] px-6 py-8">
                  <RevisionSheetView
                    title={source.title}
                    concepts={concepts}
                    language={language}
                    revisionSheet={revisionSheet}
                    isLoading={isRevisionLoading}
                    errorMessage={revisionError}
                    noWeakNotice={noWeakNotice}
                    onGenerate={handleGenerateRevisionSheet}
                    onGoToDashboard={() => navigateToStage('dashboard')}
                  />
                </div>
              ))}

        {stage === 'docs' && (
          <DocAnalyzerPanel
            language={language}
            onImportNotesToStudy={(docTitle, extractedNotes) => {
              setInputMode('notes');
              setNotesText(`${docTitle}\n\n${extractedNotes}`);
              setPdfFileName(null);
              setAnalyzeError(null);
              navigateToStage('input');
            }}
          />
        )}

        {stage === 'search' && (
          <SearchHub
            sourceTitle={source?.title ?? ''}
            concepts={concepts}
            notesText={source?.rawText ?? ''}
            language={language}
            onAskBuddyAboutConcept={
              hasSession ? handleAskBuddyAboutConcept : undefined
            }
          />
        )}

        {stage === 'voice' && (
          <LiveVoicePanel
            sourceTitle={source?.title ?? ''}
            concepts={concepts}
            language={language}
          />
        )}

        {stage === 'translate' && <LiveTranslatePanel />}

        {stage === 'arena' && (
          <ThreeStudyArena
            concepts={concepts}
            sourceTitle={source?.title ?? ''}
            onExit={() => navigateToStage(hasSession ? 'dashboard' : 'input')}
          />
        )}
      </main>
    </div>
  );
}
