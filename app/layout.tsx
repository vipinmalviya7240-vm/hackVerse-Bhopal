import type { Metadata } from 'next';
import { Plus_Jakarta_Sans } from 'next/font/google';
import './globals.css';

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-plus-jakarta',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'WeakSpot — Diagnostic Study & Tutoring Buddy',
  description:
    'A Gemini-powered Learning Buddy that diagnoses conceptual gaps from your notes, PDFs, or topics, drills misconceptions with note-quoted feedback, tracks mastery, and tutors weak spots in English or Hinglish.',
  openGraph: {
    title: 'WeakSpot — Diagnostic Study & Tutoring Buddy',
    description:
      'Find gaps in your understanding, drill misconceptions with note-quoted feedback, track concept mastery, and chat with Ask Buddy in English or Hinglish.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'WeakSpot — Diagnostic Study & Tutoring Buddy',
    description:
      'Find gaps in your understanding, drill misconceptions with note-quoted feedback, track concept mastery, and chat with Ask Buddy in English or Hinglish.',
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={plusJakarta.variable}>
      <body
        suppressHydrationWarning
        className="min-h-screen bg-[#121414] text-[#F2F2F2] font-sans antialiased selection:bg-[#1F6F43]/40 selection:text-[#F2F2F2]"
      >
        {children}
      </body>
    </html>
  );
}
