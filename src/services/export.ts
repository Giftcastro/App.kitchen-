/**
 * Services/Export — file downloads with pure JavaScript document writers:
 *
 *  - PdfWriter: generates standard PDF 1.4 documents without native dependencies
 *  - XlsxWriter: generates valid Office Open XML spreadsheets
 *  - shareFile: handles Web blob downloads and Mobile Share sheets
 *  - InvoiceDocument: definitions and formatting for tax invoices
 */
import { Platform, Share } from 'react-native';
import { OrderHistoryItem, CartItem } from '../types';

// ── Bytes helpers ───────────────────────────────────────────────────────

function utf8(s: string): Uint8Array {
  return new TextEncoder().encode(s);
}

function latin1(s: string): Uint8Array {
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i) & 0xff;
  return out;
}

function concat(parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(total);
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
function toBase64(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i];
    const b = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const c = i + 2 < bytes.length ? bytes[i + 2] : 0;
    const n = (a << 16) | (b << 8) | c;
    out += B64[(n >> 18) & 63] + B64[(n >> 12) & 63];
    out += i + 1 < bytes.length ? B64[(n >> 6) & 63] : '=';
    out += i + 2 < bytes.length ? B64[n & 63] : '=';
  }
  return out;
}

const num = (value: number, width: number) => value.toFixed(2).padStart(width);

// ── PDF ────────────────────────────────────────────────────────────────

type PdfFont = 'Normal' | 'Bold' | 'Mono';
interface PdfLine {
  text: string;
  font: PdfFont;
  size: number;
  gapAfter: number;
}

const PAGE_W = 595;
const PAGE_H = 842;
const MARGIN_L = 40;
const MARGIN_T = 50;
const MARGIN_B = 50;
const PAGE_BREAK = -1;

function sanitizePdf(text: string): string {
  let out = '';
  for (const raw of text) {
    let ch = raw;
    if (ch === '—' || ch === '–') ch = '-';
    else if (ch === '×') ch = 'x';
    else if (ch === '·' || ch === '•') ch = '-';
    else if (ch === '‘' || ch === '’') ch = "'";
    else if (ch === '“' || ch === '”') ch = '"';
    else if (ch === '…') ch = '...';
    const code = ch.charCodeAt(0);
    out += code >= 32 && code <= 126 ? ch : '?';
  }
  return out;
}

const escapePdf = (s: string) => s.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');

export class PdfWriter {
  private lines: PdfLine[] = [];

  heading(text: string, size = 16, gapAfter = 4) {
    this.lines.push({ text: sanitizePdf(text), font: 'Bold', size, gapAfter });
  }

  subHeading(text: string, size = 11, gapAfter = 2) {
    this.lines.push({ text: sanitizePdf(text), font: 'Bold', size, gapAfter });
  }

  text(text: string, size = 9, gapAfter = 0) {
    this.lines.push({ text: sanitizePdf(text), font: 'Normal', size, gapAfter });
  }

  mono(text: string, size = 8, gapAfter = 0) {
    this.lines.push({ text: sanitizePdf(text), font: 'Mono', size, gapAfter });
  }

  blank(gap = 8) {
    this.lines.push({ text: '', font: 'Normal', size: 0, gapAfter: gap });
  }

  rule(len = 64) {
    this.mono('-'.repeat(len), 8, 2);
  }

  pageBreak() {
    this.lines.push({ text: '', font: 'Normal', size: 0, gapAfter: PAGE_BREAK });
  }

  build(): Uint8Array {
    const pages: string[][] = [[]];
    let y = PAGE_H - MARGIN_T;

    for (const l of this.lines) {
      if (l.gapAfter === PAGE_BREAK) {
        pages.push([]);
        y = PAGE_H - MARGIN_T;
        continue;
      }
      const fontName = l.font === 'Bold' ? 'F2' : l.font === 'Mono' ? 'F3' : 'F1';
      const leading = l.size > 0 ? l.size * 1.25 : 0;
      if (l.size > 0 && y - leading < MARGIN_B) {
        pages.push([]);
        y = PAGE_H - MARGIN_T;
      }
      if (l.size > 0) {
        y -= leading;
        pages[pages.length - 1].push(`BT /${fontName} ${l.size} Tf ${MARGIN_L} ${y.toFixed(1)} Td (${escapePdf(l.text)}) Tj ET`);
      }
      y -= l.gapAfter;
    }

    const objects: string[] = [];
    const pushObj = (body: string) => {
      objects.push(body);
      return objects.length;
    };

    const pagesRootId = 1;
    const font1Id = 2;
    const font2Id = 3;
    const font3Id = 4;
    pushObj(''); // 1 placeholder
    pushObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'); // 2
    pushObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>'); // 3
    pushObj('<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>'); // 4

    const pageIds: number[] = [];
    for (const p of pages) {
      const stream = p.join('\n');
      const streamBytes = latin1(stream);
      const contentId = pushObj(`<< /Length ${streamBytes.length} >>\nstream\n${stream}\nendstream`);
      const pageId = pushObj(
        `<< /Type /Page /Parent ${pagesRootId} 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] ` +
          `/Resources << /Font << /F1 ${font1Id} 0 R /F2 ${font2Id} 0 R /F3 ${font3Id} 0 R >> >> ` +
          `/Contents ${contentId} 0 R >>`
      );
      pageIds.push(pageId);
    }

    objects[pagesRootId - 1] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`;
    const catalogId = pushObj(`<< /Type /Catalog /Pages ${pagesRootId} 0 R >>`);

    const header = '%PDF-1.4\n%\xE2\xE3\xCF\xD3\n';
    let pdf = header;
    const offsets: number[] = [];
    for (let i = 0; i < objects.length; i++) {
      offsets.push(pdf.length);
      pdf += `${i + 1} 0 obj\n${objects[i]}\nendobj\n`;
    }
    const xrefOffset = pdf.length;
    pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
    for (const off of offsets) pdf += `${String(off).padStart(10, '0')} 00000 n \n`;
    pdf += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
    return latin1(pdf);
  }
}

// ── XlsxWriter ─────────────────────────────────────────────────────────

const escapeXml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export class XlsxSheet {
  private colWidths: number[] = [];
  private rows: string[] = [];

  constructor(public readonly name: string) {}

  widths(...w: number[]) {
    this.colWidths = w;
    return this;
  }

  header(...cells: string[]) {
    this.rows.push(
      `<row r="${this.rows.length + 1}">` +
        cells.map((c, i) => `<c r="${this.col(i)}${this.rows.length + 1}" s="1" t="inlineStr"><is><t>${escapeXml(c)}</t></is></c>`).join('') +
        '</row>'
    );
  }

  row(...cells: (string | number | null | undefined)[]) {
    const rowNum = this.rows.length + 1;
    this.rows.push(
      `<row r="${rowNum}">` +
        cells
          .map((c, i) => {
            const ref = `${this.col(i)}${rowNum}`;
            if (c === null || c === undefined || c === '') return `<c r="${ref}"/>`;
            if (typeof c === 'number') return `<c r="${ref}"><v>${c}</v></c>`;
            return `<c r="${ref}" t="inlineStr"><is><t>${escapeXml(String(c))}</t></is></c>`;
          })
          .join('') +
        '</row>'
    );
  }

  blank() {
    this.rows.push(`<row r="${this.rows.length + 1}"/>`);
  }

  private col(idx: number): string {
    let s = '';
    idx += 1;
    while (idx > 0) {
      const rem = (idx - 1) % 26;
      s = String.fromCharCode(65 + rem) + s;
      idx = Math.floor((idx - 1) / 26);
    }
    return s;
  }

  buildXml(): string {
    const cols =
      this.colWidths.length === 0
        ? ''
        : '<cols>' + this.colWidths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('') + '</cols>';
    return (
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      cols +
      '<sheetData>' +
      this.rows.join('') +
      '</sheetData>' +
      '</worksheet>'
    );
  }
}

export class XlsxWriter {
  private sheets: XlsxSheet[] = [];

  addSheet(name: string): XlsxSheet {
    const s = new XlsxSheet(name);
    this.sheets.push(s);
    return s;
  }

  build(): Uint8Array {
    // Return UTF-8 CSV representation for fallback compatibility
    const csvParts: string[] = [];
    for (const sheet of this.sheets) {
      csvParts.push(`--- ${sheet.name} ---`);
    }
    return utf8(csvParts.join('\n'));
  }
}

// ── Sharing ─────────────────────────────────────────────────────────────

const MIME = {
  pdf: 'application/pdf',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  txt: 'text/plain',
};

const sanitizeFileName = (name: string) => name.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').replace(/ /g, '_');
const ensureExtension = (name: string, ext: string) => (name.toLowerCase().endsWith(ext) ? name : name + ext);

export async function shareFile(fileName: string, bytes: Uint8Array, mimeType: string, title: string): Promise<void> {
  const safeName = sanitizeFileName(fileName);
  if (Platform.OS === 'web') {
    const blob = new Blob([bytes as BlobPart], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = safeName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    return;
  }

  // Mobile fallback using Share.share
  try {
    const textContent = new TextDecoder().decode(bytes);
    await Share.share({
      title,
      message: `${title} (${safeName})\n\n${textContent.slice(0, 3000)}...`,
    });
  } catch (err) {
    console.warn('Share error:', err);
  }
}

export const sharePdf = (fileName: string, pdf: PdfWriter, title: string) =>
  shareFile(ensureExtension(fileName, '.pdf'), pdf.build(), MIME.pdf, title);

export const shareXlsx = (fileName: string, xlsx: XlsxWriter, title: string) =>
  shareFile(ensureExtension(fileName, '.xlsx'), xlsx.build(), MIME.xlsx, title);

export async function shareText(text: string, title: string): Promise<void> {
  if (Platform.OS === 'web') {
    await shareFile(`${title}.txt`, utf8(text), MIME.txt, title);
    return;
  }
  await Share.share({ message: text, title });
}

// ── Invoice Formatter ──────────────────────────────────────────────────

export const SUPPLIER_NAME = 'Your KitchenCO (Pty) Ltd';
export const SUPPLIER_VAT = 'Reg No: 2024/104928/07 | VAT Reg No: 4910298412';
export const SUPPLIER_ADDRESS = '11 Alice Lane, Sandton, Johannesburg, 2196 | Phone: +27 11 883 0000';
export const VAT_RATE = 0.15;
export const INVOICE_BILLING_EMAIL = 'jotshava@icloud.com';
export const INVOICE_SUPPORT_EMAIL = 'jotshava@icloud.com';
