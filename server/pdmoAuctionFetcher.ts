import zlib from 'zlib';

export interface PdmoBillMaturity {
  tenor: string;
  code: string;
  offered: number;
  accepted: number;
  wayr: number;
  changeBps: number;
  status: string;
}

export interface PdmoBondYield {
  maturity: string;
  benchmarkYield: number;
  coupon: string;
  changeBps: number;
}

export interface LivePdmoAuctionResult {
  bills?: {
    auctionDate: string;
    auctionDateIso: string;
    nextAuctionDate: string;
    totalOffered: number;
    totalAccepted: number;
    maturities: PdmoBillMaturity[];
    sourceUrl: string;
    status: string;
  };
  bonds?: {
    auctionDate: string;
    treasuryBonds: PdmoBondYield[];
    sourceUrl: string;
  };
}

const TREASURY_ORIGIN = 'https://www.treasury.gov.lk';
const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

const MONTHS_MAP: Record<string, number> = {
  january: 0, jan: 0,
  february: 1, feb: 1,
  march: 2, mar: 2,
  april: 3, apr: 3,
  may: 4,
  june: 5, jun: 5,
  july: 6, jul: 6,
  august: 7, aug: 7,
  september: 8, sep: 8, sept: 8,
  october: 9, oct: 9,
  november: 10, nov: 10,
  december: 11, dec: 11,
};

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

function formatLongDate(date: Date): string {
  const dd = String(date.getUTCDate()).padStart(2, '0');
  const month = MONTH_NAMES[date.getUTCMonth()];
  const yyyy = date.getUTCFullYear();
  return `${dd} ${month} ${yyyy}`;
}

function formatIsoDate(date: Date): string {
  const yyyy = date.getUTCFullYear();
  const mm = String(date.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(date.getUTCDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function parseAuctionDateString(raw: string): Date | null {
  const cleaned = raw
    .replace(/(\d+)(?:st|nd|rd|th)\b/gi, '$1')
    .replace(/\s+/g, ' ')
    .trim();
  const m = cleaned.match(/^(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})$/);
  if (!m) return null;
  const day = Number(m[1]);
  const monthIdx = MONTHS_MAP[m[2].toLowerCase()];
  const year = Number(m[3]);
  if (monthIdx === undefined || day < 1 || day > 31 || year < 2020 || year > 2100) return null;
  return new Date(Date.UTC(year, monthIdx, day));
}

function parseNumeric(numStr: string): number {
  return Number(String(numStr || '0').replace(/,/g, '').trim()) || 0;
}

function unescapePdfLiteral(raw: string): string {
  return raw
    .replace(/\\(\r?\n)/g, '')
    .replace(/\\\(/g, '(')
    .replace(/\\\)/g, ')')
    .replace(/\\\\/g, '\\')
    .replace(/\\n/g, ' ')
    .replace(/\\r/g, ' ')
    .replace(/\\t/g, ' ')
    .replace(/\\([0-7]{1,3})/g, (_, oct) => String.fromCharCode(parseInt(oct, 8)));
}

/**
 * Lightweight zero-dependency PDF 1.x FlateDecode text stream extractor.
 * Parses `BT ... ET` text blocks with `Tf` font size and `Tm` (x, y) coordinates so
 * Microsoft Word-exported PDFs (which often split a single word/number across consecutive
 * `BT ... ET` blocks at the same y-coordinate) reconstruct exact words, dates, and numbers
 * while inserting spaces across real column or line breaks.
 */
function extractPdfPlainText(pdfBuffer: Buffer): string {
  const latin1 = pdfBuffer.toString('latin1');
  const streamRegex = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  const chunks: string[] = [];
  let match: RegExpExecArray | null;

  while ((match = streamRegex.exec(latin1)) !== null) {
    let decoded: string | null = null;
    try {
      decoded = zlib.inflateSync(Buffer.from(match[1], 'latin1')).toString('latin1');
    } catch {
      if (match[1].includes('BT') && (match[1].includes('Tj') || match[1].includes('TJ'))) {
        decoded = match[1];
      }
    }
    if (!decoded || !decoded.includes('BT') || (!decoded.includes('Tj') && !decoded.includes('TJ'))) {
      continue;
    }

    const btRegex = /BT([\s\S]*?)ET/g;
    let btMatch: RegExpExecArray | null;
    let streamOut = '';
    let prevX = -9999;
    let prevY = -9999;
    let prevEndX = -9999;
    let curFontSize = 10;

    while ((btMatch = btRegex.exec(decoded)) !== null) {
      const block = btMatch[1];

      const tfMatch = block.match(/\/F\d+\s+(\d+(?:\.\d+)?)\s+Tf/);
      if (tfMatch) {
        curFontSize = Number(tfMatch[1]) || curFontSize;
      }

      const tmMatch = block.match(/-?\d+(?:\.\d+)?\s+-?\d+(?:\.\d+)?\s+-?\d+(?:\.\d+)?\s+-?\d+(?:\.\d+)?\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+Tm/);
      const hasTm = Boolean(tmMatch);
      const x = tmMatch ? Number(tmMatch[1]) : prevEndX;
      const y = tmMatch ? Number(tmMatch[2]) : prevY;

      // Extract all Tj / TJ text inside this BT..ET block
      const opRegex = /(\((?:\\.|[^\\()])*\))\s*Tj|\[((?:\\.|[^\]])*)\]\s*TJ/g;
      let opMatch: RegExpExecArray | null;
      let blockText = '';

      while ((opMatch = opRegex.exec(block)) !== null) {
        if (opMatch[1] !== undefined) {
          blockText += unescapePdfLiteral(opMatch[1].slice(1, -1));
        } else if (opMatch[2] !== undefined) {
          const elemRegex = /\((?:\\.|[^\\()])*\)|-?\d+(?:\.\d+)?/g;
          let elem: RegExpExecArray | null;
          while ((elem = elemRegex.exec(opMatch[2])) !== null) {
            const tok = elem[0];
            if (tok.startsWith('(')) {
              blockText += unescapePdfLiteral(tok.slice(1, -1));
            } else {
              const kern = Number(tok);
              if (!Number.isNaN(kern) && kern < -220 && blockText && !blockText.endsWith(' ')) {
                blockText += ' ';
              }
            }
          }
        }
      }

      if (!blockText) continue;

      if (streamOut.length > 0) {
        if (!hasTm) {
          // Without Tm coordinates, preserve existing whitespace or add space if block started on new line
          if (!streamOut.endsWith(' ') && !blockText.startsWith(' ') && /Td|TD|T\*/.test(block)) {
            streamOut += ' ';
          }
        } else {
          const sameLine = Math.abs(y - prevY) <= 2.5;
          const gap = x - prevEndX;
          // Insert a space if moving to a different line, moving backwards to a new column,
          // or jumping horizontally further than a single character advance (table cell boundary)
          const needsSpace = !sameLine || x < prevX - 2 || gap > curFontSize * 0.85;
          if (needsSpace && !streamOut.endsWith(' ') && !blockText.startsWith(' ')) {
            streamOut += ' ';
          }
        }
      }

      streamOut += blockText;
      if (hasTm) {
        prevX = x;
        prevY = y;
        // Approximate glyph width (~0.52 * fontSize per char) for column-gap detection
        prevEndX = x + blockText.length * curFontSize * 0.52;
      }
    }

    if (streamOut.trim()) {
      chunks.push(streamOut.trim());
    }
  }

  return chunks
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}

async function fetchTreasuryBuildId(): Promise<string | null> {
  const res = await fetch(TREASURY_ORIGIN, {
    headers: { 'User-Agent': USER_AGENT, Accept: 'text/html' },
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) return null;
  const html = await res.text();
  return html.match(/"buildId":"([^"]+)"/)?.[1] || null;
}

interface PdfLinkItem {
  url: string;
  label: string;
}

function extractEnglishPdfLinksFromHtml(html: string): PdfLinkItem[] {
  const results: PdfLinkItem[] = [];
  const seen = new Set<string>();
  const anchorRegex = /<a\b[^>]*href=["'](https?:\/\/(?:www\.)?treasury\.gov\.lk\/api\/file\/[a-zA-Z0-9-]+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let m: RegExpExecArray | null;

  while ((m = anchorRegex.exec(html)) !== null) {
    const rawUrl = m[1].replace(/^http:\/\//i, 'https://');
    const label = m[2].replace(/<[^>]+>/g, ' ').replace(/&nbsp;/gi, ' ').replace(/\s+/g, ' ').trim();
    const lowerLabel = label.toLowerCase();

    // Skip Sinhala and Tamil duplicates so we parse the official English release cleanly
    if (lowerLabel.includes('sinhala') || lowerLabel.includes('tamil')) continue;
    if (seen.has(rawUrl)) continue;
    seen.add(rawUrl);
    results.push({ url: rawUrl, label });
  }
  return results;
}

async function fetchPdmoSectionPdfLinks(buildId: string, pageSlug: string): Promise<PdfLinkItem[]> {
  const baseUrl = `${TREASURY_ORIGIN}/_next/data/${buildId}/web/${pageSlug}.json`;
  let res = await fetch(baseUrl, {
    headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) return [];
  let data: any = await res.json().catch(() => null);

  if (data?.pageProps?.__N_REDIRECT) {
    const redir = String(data.pageProps.__N_REDIRECT);
    res = await fetch(`${TREASURY_ORIGIN}/_next/data/${buildId}${redir}.json`, {
      headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) return [];
    data = await res.json().catch(() => null);
  }

  const sections: { anchor?: string; label?: string; html?: string }[] = Array.isArray(data?.pageProps?.sections)
    ? data.pageProps.sections
    : [];

  // Sort year sections descending (e.g. 2027, 2026, 2025) so new calendar years are picked up automatically
  const sortedSections = [...sections].sort((a, b) => {
    const ya = Number(a.anchor || a.label || 0);
    const yb = Number(b.anchor || b.label || 0);
    return yb - ya;
  });

  const allLinks: PdfLinkItem[] = [];
  for (const sec of sortedSections.slice(0, 2)) {
    let html = sec.html || '';
    if (!html && sec.anchor) {
      const secRes = await fetch(
        `${TREASURY_ORIGIN}/_next/data/${buildId}/web/${pageSlug}/section/${encodeURIComponent(sec.anchor)}.json`,
        {
          headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
          signal: AbortSignal.timeout(10000),
        }
      ).catch(() => null);
      if (secRes && secRes.ok) {
        const secJson: any = await secRes.json().catch(() => null);
        const matchSec = (secJson?.pageProps?.sections || []).find((s: any) => s.anchor === sec.anchor);
        html = matchSec?.html || '';
      }
    }
    if (html) {
      allLinks.push(...extractEnglishPdfLinksFromHtml(html));
    }
    if (allLinks.length >= 6) break;
  }

  return allLinks;
}

function parseTreasuryBillPdfText(text: string, sourceUrl: string): LivePdmoAuctionResult['bills'] | null {
  // Primary auction table PDF contains the 91 / 182 / 364 rows with WAYR
  const dateMatch = text.match(/TREASURY\s+BILL\s+AUCTION\s+HELD\s+ON\s+(\d{1,2}(?:st|nd|rd|th)?\s+[A-Za-z]+\s+\d{4})/i);
  if (!dateMatch) return null;

  const auctionDateObj = parseAuctionDateString(dateMatch[1]);
  if (!auctionDateObj) return null;

  const parseTenorRow = (days: '91' | '182' | '364'): PdmoBillMaturity | null => {
    const rowRe = new RegExp(
      `\\b${days}\\s+(?:LKA[A-Z0-9]+\\s+)?([\\d,]+)\\s+([\\d,]+)\\s+([\\d,]+|-)\\s+(\\d+\\.\\d{2}|-)\\s+(\\d+\\.\\d{2}|-|\\*)`,
      'i'
    );
    const m = text.match(rowRe);
    if (!m) return null;

    const offered = parseNumeric(m[1]);
    const bidsReceived = parseNumeric(m[2]);
    const accepted = m[3] === '-' ? 0 : parseNumeric(m[3]);
    const wayr = m[4] === '-' ? 0 : Number(m[4]);
    const lastWayr = m[5] === '-' || m[5] === '*' ? wayr : Number(m[5]);

    if (!offered || !wayr) return null;

    const changeBps = lastWayr > 0 ? Math.round((wayr - lastWayr) * 100) : 0;
    const status = accepted > offered || bidsReceived > offered * 1.1 ? 'Oversubscribed' : 'Subscribed';

    return {
      tenor: `${days} Days`,
      code: `TB-${days}D`,
      offered,
      accepted,
      wayr,
      changeBps,
      status,
    };
  };

  const r91 = parseTenorRow('91');
  const r182 = parseTenorRow('182');
  const r364 = parseTenorRow('364');
  if (!r91 || !r182 || !r364) return null;

  const totalMatch = text.match(/\bTotal\s+([\d,]+)\s+([\d,]+)\s+([\d,]+)/i);
  const totalOffered = totalMatch ? parseNumeric(totalMatch[1]) : r91.offered + r182.offered + r364.offered;
  const totalAccepted = totalMatch ? parseNumeric(totalMatch[3]) : r91.accepted + r182.accepted + r364.accepted;

  const nextDate = new Date(auctionDateObj.getTime() + 7 * 24 * 60 * 60 * 1000);

  return {
    auctionDate: formatLongDate(auctionDateObj),
    auctionDateIso: formatIsoDate(auctionDateObj),
    nextAuctionDate: formatLongDate(nextDate),
    totalOffered,
    totalAccepted,
    maturities: [r91, r182, r364],
    sourceUrl,
    status: 'Official PDMO Primary Auction Results',
  };
}

function parseTreasuryBondPdfText(text: string, sourceUrl: string): LivePdmoAuctionResult['bonds'] | null {
  const dateMatch = text.match(/TREASURY\s+BOND\s+AUCTION\s+HELD\s+ON\s+(\d{1,2}(?:st|nd|rd|th)?\s+[A-Za-z]+\s+\d{4})/i);
  if (!dateMatch) return null;

  const auctionDateObj = parseAuctionDateString(dateMatch[1]);
  if (!auctionDateObj) return null;

  // Match Series block (e.g. "11.00%2029 11.50%2032 11.70%2034 12.70%2038")
  const seriesSection = text.match(/Series\s+([\s\S]*?)\s+Date\s+of\s+Maturity/i)?.[1] || '';
  const seriesList = Array.from(seriesSection.matchAll(/(\d+\.\d{2})\s*%\s*(\d{4})/g)).map((m) => ({
    coupon: `${m[1]}%`,
    year: m[2],
  }));
  if (seriesList.length === 0) return null;

  // Match Maturity Dates block (e.g. "15 September 2029 15 December 2032 ...")
  const maturitySection = text.match(/Date\s+of\s+Maturity\s+([\s\S]*?)\s+(?:International\s+Securities|ISIN)/i)?.[1] || '';
  const maturityDates = Array.from(maturitySection.matchAll(/(\d{1,2}\s+[A-Za-z]+\s+\d{4})/g)).map((m) => m[1].trim());

  // Match WAYR block (e.g. "Weighted Average Yield Rate (%) 11.04 11.83 12.27 -")
  const wayrSection = text.match(/Weighted\s+Average\s+Yield\s+Rate\s*\(%\)\s*([\s\S]*?)\s*(?:The\s+date\s+of\s+settlement|An\s+issuance|Issued\s+By)/i)?.[1] || '';
  const wayrTokens = Array.from(wayrSection.matchAll(/(\d+\.\d{2}|-)/g)).map((m) => m[1]);
  if (wayrTokens.length === 0) return null;

  const bonds: PdmoBondYield[] = [];
  for (let i = 0; i < seriesList.length; i++) {
    const wayrTok = wayrTokens[i];
    if (!wayrTok || wayrTok === '-') continue;
    const yieldNum = Number(wayrTok);
    if (!yieldNum || Number.isNaN(yieldNum)) continue;

    let maturityLabel = `${seriesList[i].year} Bond`;
    if (maturityDates[i]) {
      const parsedMat = parseAuctionDateString(maturityDates[i]);
      if (parsedMat) {
        const shortMonth = MONTH_NAMES[parsedMat.getUTCMonth()].slice(0, 3);
        const approxYears = Math.max(
          1,
          Math.round((parsedMat.getTime() - auctionDateObj.getTime()) / (365.25 * 24 * 60 * 60 * 1000))
        );
        maturityLabel = `${approxYears}Y (${shortMonth} ${parsedMat.getUTCFullYear()})`;
      }
    }

    bonds.push({
      maturity: maturityLabel,
      benchmarkYield: yieldNum,
      coupon: seriesList[i].coupon,
      changeBps: 0,
    });
  }

  if (bonds.length === 0) return null;

  return {
    auctionDate: formatLongDate(auctionDateObj),
    treasuryBonds: bonds,
    sourceUrl,
  };
}

/**
 * Connects directly to the official Sri Lanka Ministry of Finance PDMO website (treasury.gov.lk),
 * discovers the latest English T-Bill & T-Bond auction press release PDFs automatically,
 * and parses the official auction dates, offered/accepted amounts, coupons, and WAYR yields.
 */
export async function fetchLatestPdmoAuctions(): Promise<LivePdmoAuctionResult> {
  const result: LivePdmoAuctionResult = {};

  const buildId = await fetchTreasuryBuildId();
  if (!buildId) {
    throw new Error('Could not resolve treasury.gov.lk live build manifest');
  }

  const [billLinks, bondLinks] = await Promise.all([
    fetchPdmoSectionPdfLinks(buildId, 'result-treasury-bills').catch(() => []),
    fetchPdmoSectionPdfLinks(buildId, 'result-treasury-bonds').catch(() => []),
  ]);

  // 1. Parse latest Treasury Bill Primary Auction table (skipping Phase II addendum PDFs)
  for (const item of billLinks.slice(0, 5)) {
    try {
      const pdfRes = await fetch(item.url, {
        headers: { 'User-Agent': USER_AGENT },
        signal: AbortSignal.timeout(12000),
      });
      if (!pdfRes.ok) continue;
      const buf = Buffer.from(await pdfRes.arrayBuffer());
      const text = extractPdfPlainText(buf);
      const parsed = parseTreasuryBillPdfText(text, item.url);
      if (parsed) {
        result.bills = parsed;
        break;
      }
    } catch {
      continue;
    }
  }

  // 2. Parse latest Treasury Bond Primary Auction table (skipping Direct Issuance Window addendums)
  for (const item of bondLinks.slice(0, 5)) {
    try {
      const pdfRes = await fetch(item.url, {
        headers: { 'User-Agent': USER_AGENT },
        signal: AbortSignal.timeout(12000),
      });
      if (!pdfRes.ok) continue;
      const buf = Buffer.from(await pdfRes.arrayBuffer());
      const text = extractPdfPlainText(buf);
      const parsed = parseTreasuryBondPdfText(text, item.url);
      if (parsed) {
        result.bonds = parsed;
        break;
      }
    } catch {
      continue;
    }
  }

  return result;
}
