// Lightweight dependency-free PDF generator used for client-side report
// downloads in mock/offline mode. The backend generates authoritative PDFs
// via PDFKit when running against the live API.

export interface PdfSection {
  heading: string;
  body: string;
}

interface PdfLine {
  text: string;
  font: 'F1' | 'F2';
  size: number;
  spacingBefore: number;
  color?: [number, number, number];
}

const PAGE_WIDTH = 595;
const PAGE_HEIGHT = 842;
const MARGIN = 50;

function sanitizePdfText(input: string): string {
  return String(input ?? '')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/[^\x20-\x7E]/g, '?');
}

function escapePdfText(text: string): string {
  return sanitizePdfText(text)
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function wrapText(text: string, size: number): string[] {
  const maxChars = Math.max(20, Math.floor((PAGE_WIDTH - MARGIN * 2) / (size * 0.52)));
  const paragraphs = sanitizePdfText(text).split(/\r?\n/);
  const lines: string[] = [];
  for (const paragraph of paragraphs) {
    const words = paragraph.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push('');
      continue;
    }
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (candidate.length > maxChars) {
        if (current) lines.push(current);
        // Hard-split very long words
        if (word.length > maxChars) {
          for (let i = 0; i < word.length; i += maxChars) {
            lines.push(word.slice(i, i + maxChars));
          }
          current = '';
        } else {
          current = word;
        }
      } else {
        current = candidate;
      }
    }
    if (current) lines.push(current);
  }
  return lines.length ? lines : [''];
}

export function buildSimplePdfBlob(
  title: string,
  subtitle: string,
  sections: PdfSection[],
  footer?: string,
): Blob {
  const lines: PdfLine[] = [];
  lines.push({ text: 'HARAMAYA UNIVERSITY — HU-SPMS', font: 'F2', size: 10, spacingBefore: 0, color: [0.07, 0.4, 0.65] });
  for (const titleLine of wrapText(title, 16)) {
    lines.push({ text: titleLine, font: 'F2', size: 16, spacingBefore: 8, color: [0.07, 0.2, 0.3] });
  }
  for (const subtitleLine of wrapText(subtitle, 9)) {
    lines.push({ text: subtitleLine, font: 'F1', size: 9, spacingBefore: 3, color: [0.39, 0.45, 0.55] });
  }
  for (const section of sections) {
    for (const headingLine of wrapText(section.heading, 11)) {
      lines.push({ text: headingLine, font: 'F2', size: 11, spacingBefore: 14, color: [0.07, 0.2, 0.3] });
    }
    for (const bodyLine of wrapText(section.body, 10)) {
      lines.push({ text: bodyLine, font: 'F1', size: 10, spacingBefore: 3 });
    }
  }
  if (footer) {
    for (const footerLine of wrapText(footer, 8)) {
      lines.push({ text: footerLine, font: 'F1', size: 8, spacingBefore: 16, color: [0.39, 0.45, 0.55] });
    }
  }

  // Lay out lines into pages
  const pages: PdfLine[][] = [];
  let currentPage: PdfLine[] = [];
  let y = PAGE_HEIGHT - MARGIN;
  for (const line of lines) {
    const step = line.spacingBefore + line.size * 1.35;
    if (y - step < MARGIN + 10 && currentPage.length > 0) {
      pages.push(currentPage);
      currentPage = [];
      y = PAGE_HEIGHT - MARGIN;
    }
    y -= step;
    currentPage.push({ ...line });
  }
  if (currentPage.length > 0) pages.push(currentPage);
  if (pages.length === 0) pages.push([]);

  const streams = pages.map((pageLines) => {
    let cursor = PAGE_HEIGHT - MARGIN;
    const commands: string[] = [];
    for (const line of pageLines) {
      const step = line.spacingBefore + line.size * 1.35;
      cursor -= step;
      const color = line.color ? line.color.map((c) => c.toFixed(3)).join(' ') : '0 0 0';
      commands.push(
        `BT /${line.font} ${line.size} Tf ${color} rg 1 0 0 1 ${MARGIN} ${cursor.toFixed(1)} Tm (${escapePdfText(line.text)}) Tj ET`,
      );
    }
    return commands.join('\n');
  });

  const pageCount = pages.length;
  const objectCount = 4 + pageCount * 2;
  const offsets: number[] = new Array(objectCount + 1).fill(0);
  let pdf = '%PDF-1.4\n';
  const addObject = (num: number, body: string) => {
    offsets[num] = pdf.length;
    pdf += `${num} 0 obj\n${body}\nendobj\n`;
  };

  const kids = pages.map((_, i) => `${5 + i * 2} 0 R`).join(' ');
  addObject(1, '<< /Type /Catalog /Pages 2 0 R >>');
  addObject(2, `<< /Type /Pages /Kids [${kids}] /Count ${pageCount} >>`);
  addObject(3, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  addObject(4, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
  streams.forEach((stream, i) => {
    const pageObj = 5 + i * 2;
    const contentObj = pageObj + 1;
    addObject(
      pageObj,
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentObj} 0 R >>`,
    );
    addObject(contentObj, `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
  });

  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objectCount + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objectCount; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objectCount + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return new Blob([pdf], { type: 'application/pdf' });
}
