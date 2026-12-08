import type { LanguageMode, RevisionSheetData } from './types';

export function buildRevisionSheetMarkdown(
  sheet: RevisionSheetData,
  language: LanguageMode
): string {
  const isHinglish = language === 'hinglish';
  const lines: string[] = [
    `# Last-Night Revision Sheet — ${sheet.title}`,
    '',
    `> Focused strictly on your **${sheet.items.length}** weak ${
      sheet.items.length === 1 ? 'concept' : 'concepts'
    } & misconceptions (ordered highest priority first) · Language: ${
      isHinglish ? 'Hinglish' : 'English'
    }`,
    '',
    '---',
    '',
  ];

  sheet.items.forEach((item, idx) => {
    const tag = item.isMisconception ? ' [MISCONCEPTION — HIGH PRIORITY]' : ' [WEAK]';
    const explanation = isHinglish
      ? item.shortExplanationHinglish
      : item.shortExplanationEn;
    const example = isHinglish ? item.exampleHinglish : item.exampleEn;
    const mistake = isHinglish
      ? item.commonMistakeHinglish
      : item.commonMistakeEn;

    lines.push(`## ${idx + 1}. ${item.title}${tag}`);
    lines.push('');
    lines.push(`- **Short explanation:** ${explanation}`);
    lines.push(`- **Example:** ${example}`);
    lines.push(`- **Common mistake:** ${mistake}`);
    lines.push('');
  });

  return lines.join('\n');
}

export function buildRevisionFileName(title: string): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return `weakspot-revision-${slug || 'sheet'}.md`;
}
