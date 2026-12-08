import { NextRequest, NextResponse } from 'next/server';
import { extractText } from 'unpdf';
import { MAX_NOTES_CHARS, MAX_PDF_BYTES } from '@/lib/types';

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const file = formData.get('file');

    if (!(file instanceof File)) {
      return NextResponse.json(
        {
          error:
            'No PDF file was uploaded. Please choose a PDF file to continue.',
        },
        { status: 400 }
      );
    }

    const fileName = file.name || 'notes.pdf';
    const isPdf =
      file.type === 'application/pdf' ||
      fileName.toLowerCase().endsWith('.pdf');

    if (!isPdf) {
      return NextResponse.json(
        {
          error:
            'Unsupported file type. Please upload a valid .pdf document or paste your notes directly.',
        },
        { status: 400 }
      );
    }

    if (file.size === 0) {
      return NextResponse.json(
        { error: 'The uploaded PDF file is empty. Please choose another file.' },
        { status: 400 }
      );
    }

    if (file.size > MAX_PDF_BYTES) {
      const sizeMb = (file.size / (1024 * 1024)).toFixed(1);
      return NextResponse.json(
        {
          error: `This PDF is ${sizeMb} MB, which exceeds the 5 MB limit. Try uploading a smaller section or pasting the key notes.`,
        },
        { status: 413 }
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const bytes = new Uint8Array(arrayBuffer);

    // Quick PDF magic-bytes check (%PDF-)
    const header = new TextDecoder('ascii').decode(bytes.slice(0, 5));
    if (!header.startsWith('%PDF')) {
      return NextResponse.json(
        {
          error:
            'This file could not be read as a valid PDF (it may be corrupted or renamed). Please try another PDF or paste your notes.',
        },
        { status: 422 }
      );
    }

    let extractedText = '';
    try {
      const result = await extractText(bytes, { mergePages: true });
      extractedText = Array.isArray(result.text)
        ? result.text.join('\n')
        : String(result.text ?? '');
    } catch {
      return NextResponse.json(
        {
          error:
            'We could not extract text from this PDF (it may be password-protected or corrupted). Try a text-based PDF or paste your notes directly.',
        },
        { status: 422 }
      );
    }

    const cleanedText = extractedText
      .replace(/\r\n/g, '\n')
      .replace(/[ \t]+\n/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();

    if (cleanedText.length < 40) {
      return NextResponse.json(
        {
          error:
            'This PDF contains little or no selectable text (it may be scanned images). Please upload a text-based PDF or paste your notes directly.',
        },
        { status: 422 }
      );
    }

    if (cleanedText.length > MAX_NOTES_CHARS) {
      return NextResponse.json(
        {
          error: `This PDF contains ${cleanedText.length.toLocaleString()} characters, which exceeds the ${MAX_NOTES_CHARS.toLocaleString()}-character limit. Upload a shorter chapter or paste the most important section.`,
        },
        { status: 413 }
      );
    }

    return NextResponse.json({
      fileName,
      text: cleanedText,
      charCount: cleanedText.length,
    });
  } catch {
    return NextResponse.json(
      {
        error:
          'Failed to process the uploaded PDF. Please try again or paste your notes.',
      },
      { status: 500 }
    );
  }
}
