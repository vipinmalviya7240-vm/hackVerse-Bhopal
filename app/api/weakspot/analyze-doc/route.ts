import { inflateRawSync } from 'node:zlib';
import { NextResponse } from 'next/server';
import { Type, type Schema } from '@google/genai';
import {
  generateContentWithFallback,
  getGeminiClient,
  mapGeminiError,
} from '@/lib/gemini';

export const runtime = 'nodejs';

const MAX_DOC_BYTES = 15 * 1024 * 1024;
const PRIMARY_DOC_MODEL = 'gemini-4-hydrogen';

const EXT_TO_MIME: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.docx':
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.xlsx':
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.pptx':
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
};

const ALLOWED_MIMES = new Set(Object.values(EXT_TO_MIME));

function resolveDocumentMime(file: File): string | null {
  const lowerName = file.name.toLowerCase();
  for (const [ext, mime] of Object.entries(EXT_TO_MIME)) {
    if (lowerName.endsWith(ext)) {
      return mime;
    }
  }
  if (file.type && ALLOWED_MIMES.has(file.type)) {
    return file.type;
  }
  return null;
}

/**
 * Pure-Node Office Open XML (DOCX / XLSX / PPTX) text extractor used ONLY as a
 * graceful fallback if native gemini-4-hydrogen Office inlineData hits a transient 503.
 */
function extractOfficeXmlText(buf: Buffer): string {
  const chunks: string[] = [];
  let offset = 0;
  // Walk ZIP local file headers (PK\x03\x04)
  while (offset + 30 < buf.length) {
    if (buf.readUInt32LE(offset) !== 0x04034b50) {
      break;
    }
    const compression = buf.readUInt16LE(offset + 8);
    const compressedSize = buf.readUInt32LE(offset + 18);
    const nameLen = buf.readUInt16LE(offset + 26);
    const extraLen = buf.readUInt16LE(offset + 28);
    const nameStart = offset + 30;
    const dataStart = nameStart + nameLen + extraLen;
    const fileName = buf.subarray(nameStart, nameStart + nameLen).toString('utf8');

    if (compressedSize === 0 || dataStart + compressedSize > buf.length) {
      break;
    }

    const isRelevantXml =
      /^word\/document\.xml$/i.test(fileName) ||
      /^word\/header\d*\.xml$/i.test(fileName) ||
      /^xl\/sharedStrings\.xml$/i.test(fileName) ||
      /^xl\/worksheets\/sheet\d+\.xml$/i.test(fileName) ||
      /^ppt\/slides\/slide\d+\.xml$/i.test(fileName);

    if (isRelevantXml) {
      try {
        const rawEntry = buf.subarray(dataStart, dataStart + compressedSize);
        const xmlBuf =
          compression === 8
            ? inflateRawSync(rawEntry)
            : compression === 0
              ? rawEntry
              : null;
        if (xmlBuf) {
          const text = xmlBuf
            .toString('utf8')
            .replace(/<[^>]+>/g, ' ')
            .replace(/&amp;/g, '&')
            .replace(/&lt;/g, '<')
            .replace(/&gt;/g, '>')
            .replace(/&quot;/g, '"')
            .replace(/&#39;/g, "'")
            .replace(/\s+/g, ' ')
            .trim();
          if (text) chunks.push(text);
        }
      } catch {
        // Skip unreadable ZIP entry
      }
    }

    offset = dataStart + compressedSize;
  }

  return chunks.join('\n\n').slice(0, 32000);
}

const DOC_ANALYSIS_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    documentTitle: { type: Type.STRING },
    summary: { type: Type.STRING },
    keyPoints: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    structuredData: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          category: { type: Type.STRING },
          label: { type: Type.STRING },
          value: { type: Type.STRING },
        },
        required: ['category', 'label', 'value'],
      },
    },
    answerToQuestion: { type: Type.STRING },
    studyNotesExtract: { type: Type.STRING },
  },
  required: [
    'documentTitle',
    'summary',
    'keyPoints',
    'structuredData',
    'answerToQuestion',
    'studyNotesExtract',
  ],
};

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const file = formData.get('file');
    const rawQuestion = String(formData.get('question') ?? '').trim().slice(0, 800);
    const language =
      String(formData.get('language') ?? 'english') === 'hinglish'
        ? 'hinglish'
        : 'english';

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: 'Please upload a .pdf, .docx, .xlsx, or .pptx document.' },
        { status: 400 }
      );
    }

    if (file.size === 0) {
      return NextResponse.json(
        { error: 'The uploaded file is empty.' },
        { status: 400 }
      );
    }

    if (file.size > MAX_DOC_BYTES) {
      return NextResponse.json(
        { error: 'File exceeds the 15 MB limit. Please upload a smaller document.' },
        { status: 413 }
      );
    }

    const mimeType = resolveDocumentMime(file);
    if (!mimeType) {
      return NextResponse.json(
        {
          error:
            'Unsupported file type. Please upload a .pdf, .docx, .xlsx, or .pptx file.',
        },
        { status: 400 }
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const base64Data = buffer.toString('base64');

    const langDirective =
      language === 'hinglish'
        ? 'Write explanations and answers in clear, natural Hinglish (Roman script Hindi + English technical terms).'
        : 'Write all explanations and answers in clear, concise English.';

    const questionBlock = rawQuestion
      ? `USER QUESTION TO ANSWER FROM THIS DOCUMENT:\n"${rawQuestion}"\nGround your answer strictly in the document contents and clearly note if the document does not mention something.`
      : 'No specific question was asked. For answerToQuestion, highlight the 2-3 most exam-critical or high-value insights from this document.';

    const prompt = [
      `Analyze the attached document ("${file.name}").`,
      langDirective,
      'Return valid JSON matching the schema:',
      '- documentTitle: Clean title for the document.',
      '- summary: 2 to 4 crisp sentences summarizing the full document.',
      '- keyPoints: 4 to 8 bullet takeaways grounded directly in the document.',
      '- structuredData: 4 to 10 extracted structured rows (key facts, metrics, table entries, definitions, formulas, dates, or comparisons) with category, label, and value.',
      `- answerToQuestion: ${questionBlock}`,
      '- studyNotesExtract: Clean, well-structured study notes (300 to 900 words) synthesized from this document so the student can immediately generate a diagnostic WeakSpot quiz from it.',
    ].join('\n');

    const systemInstruction =
      'You are a precise academic document analyst. Extract accurate, grounded insights from uploaded PDF, Word, Excel, and PowerPoint files without hallucinating facts not present in the file.';

    let response;
    if (mimeType === 'application/pdf') {
      // PDF inlineData works across both gemini-4-hydrogen and fallback models
      response = await generateContentWithFallback({
        contents: [{ inlineData: { data: base64Data, mimeType } }, prompt],
        systemInstruction,
        responseMimeType: 'application/json',
        responseSchema: DOC_ANALYSIS_SCHEMA,
        primaryTimeoutMs: 18_000,
      });
    } else {
      // Office files: try native gemini-4-hydrogen inlineData first; fallback to extracted Office XML text
      try {
        const ai = getGeminiClient();
        response = await ai.models.generateContent({
          model: PRIMARY_DOC_MODEL,
          contents: [{ inlineData: { data: base64Data, mimeType } }, prompt],
          config: {
            systemInstruction,
            responseMimeType: 'application/json',
            responseSchema: DOC_ANALYSIS_SCHEMA,
            abortSignal: AbortSignal.timeout(15_000),
          },
        });
      } catch {
        const extractedOfficeText = extractOfficeXmlText(buffer);
        if (!extractedOfficeText) {
          return NextResponse.json(
            {
              error:
                'Could not read text from this Office file. Please verify it is a valid, unencrypted .docx, .xlsx, or .pptx document and try again.',
            },
            { status: 400 }
          );
        }

        response = await generateContentWithFallback({
          contents: `${prompt}\n\nEXTRACTED DOCUMENT CONTENT:\n${extractedOfficeText}`,
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: DOC_ANALYSIS_SCHEMA,
        });
      }
    }

    const rawText = (response.text ?? '')
      .trim()
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();
    if (!rawText) {
      return NextResponse.json(
        { error: 'Gemini returned an empty document analysis. Please try again.' },
        { status: 502 }
      );
    }

    let parsed: {
      documentTitle?: string;
      summary?: string;
      keyPoints?: unknown[];
      structuredData?: Array<{
        category?: string;
        label?: string;
        value?: string;
      }>;
      answerToQuestion?: string;
      studyNotesExtract?: string;
    };

    try {
      parsed = JSON.parse(rawText);
    } catch {
      return NextResponse.json(
        {
          error:
            'Gemini returned an unexpected format while analyzing this file. Please try again.',
        },
        { status: 502 }
      );
    }

    return NextResponse.json({
      fileName: file.name,
      mimeType,
      documentTitle: String(parsed.documentTitle || file.name).trim(),
      summary: String(parsed.summary || '').trim(),
      keyPoints: Array.isArray(parsed.keyPoints)
        ? parsed.keyPoints.map((p) => String(p).trim()).filter(Boolean)
        : [],
      structuredData: Array.isArray(parsed.structuredData)
        ? parsed.structuredData
            .map((row) => ({
              category: String(row?.category || 'Fact').trim(),
              label: String(row?.label || '').trim(),
              value: String(row?.value || '').trim(),
            }))
            .filter((row) => row.label && row.value)
        : [],
      answerToQuestion: String(parsed.answerToQuestion || '').trim(),
      studyNotesExtract: String(parsed.studyNotesExtract || '').trim(),
    });
  } catch (error) {
    const mapped = mapGeminiError(error);
    return NextResponse.json(
      { error: mapped.message, code: mapped.code },
      { status: mapped.status }
    );
  }
}
