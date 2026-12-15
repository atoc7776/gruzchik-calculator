import { AppLanguage } from '../types/calculator';
import { tr } from './i18n';

interface ParsedSection {
  heading: string;
  bullets: string[];
}

interface ParsedEstimate {
  docTitle: string;
  dateLine: string;
  sections: ParsedSection[];
  totalLabel: string;
  totalAmount: string;
}

function parseEstimateLines(estimateText: string, lang: AppLanguage): ParsedEstimate {
  const lines = estimateText.split('\n').map((l) => l.trimEnd());
  const docTitle =
    lines[0]?.trim() ||
    tr(lang, 'СМЕТА-РАСЧЁТ УСЛУГ ГРУЗЧИКОВ', 'DEVIZ DE CALCUL SERVICII HAMALI');
  const dateLine = lines[1]?.trim() || '';

  const firstSepIdx = lines.findIndex((l) => l.startsWith('----'));
  const secondSepIdx =
    firstSepIdx !== -1
      ? lines.findIndex((l, idx) => idx > firstSepIdx && l.startsWith('----'))
      : -1;

  const bodyLines =
    firstSepIdx !== -1 && secondSepIdx !== -1
      ? lines.slice(firstSepIdx + 1, secondSepIdx)
      : lines.slice(2, -1);

  const sections: ParsedSection[] = [];
  let current: ParsedSection | null = null;

  for (const raw of bodyLines) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    if (trimmed.startsWith('•')) {
      const cleanBullet = trimmed.replace(/^•\s*/, '').trim();
      if (!current) {
        current = { heading: '', bullets: [cleanBullet] };
      } else {
        current.bullets.push(cleanBullet);
      }
    } else {
      if (current) sections.push(current);
      current = { heading: trimmed, bullets: [] };
    }
  }
  if (current) sections.push(current);

  const rawTotal =
    secondSepIdx !== -1 && lines[secondSepIdx + 1]
      ? lines[secondSepIdx + 1].trim()
      : lines[lines.length - 1]?.trim() || '';

  const colonIdx = rawTotal.indexOf(':');
  const totalLabel =
    colonIdx !== -1
      ? rawTotal.slice(0, colonIdx).trim()
      : tr(lang, 'ИТОГО К ОПЛАТЕ', 'TOTAL DE PLATĂ');
  const totalAmount =
    colonIdx !== -1 ? rawTotal.slice(colonIdx + 1).trim() : rawTotal;

  return { docTitle, dateLine, sections, totalLabel, totalAmount };
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [''];
  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i++) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
    }
  }
  lines.push(current);
  return lines;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export interface RenderedReceiptCard {
  blob: Blob;
  dataUrl: string;
  filename: string;
}

export async function renderEstimateCardPng(
  estimateText: string,
  lang: AppLanguage
): Promise<RenderedReceiptCard> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // Ignore font readiness errors
    }
  }

  const parsed = parseEstimateLines(estimateText, lang);
  const logoImg = await loadImage('/pwa-192x192.png');

  const width = 960;
  const outerPad = 36;
  const cardWidth = width - outerPad * 2;
  const innerPad = 34;
  const contentWidth = cardWidth - innerPad * 2;

  const measureCanvas = document.createElement('canvas');
  const mctx = measureCanvas.getContext('2d');
  if (!mctx) {
    throw new Error('Canvas 2D context is unavailable');
  }

  const headingFont = '800 25px Manrope, system-ui, -apple-system, sans-serif';
  const bulletFont = '500 22px Manrope, system-ui, -apple-system, sans-serif';

  const layoutSections = parsed.sections.map((sec) => {
    mctx.font = headingFont;
    const headingLines = sec.heading
      ? wrapText(mctx, sec.heading, contentWidth - 44)
      : [];

    mctx.font = bulletFont;
    const bulletBlocks = sec.bullets.map((b) =>
      wrapText(mctx, b, contentWidth - 68)
    );

    const headingHeight =
      headingLines.length > 0 ? headingLines.length * 32 + 6 : 0;
    const bulletsHeight = bulletBlocks.reduce(
      (sum, lines) => sum + lines.length * 30 + 6,
      0
    );
    const boxHeight =
      30 +
      headingHeight +
      (headingLines.length > 0 && bulletBlocks.length > 0 ? 8 : 0) +
      bulletsHeight +
      10;

    return {
      headingLines,
      bulletBlocks,
      boxHeight,
    };
  });

  const headerHeight = 148;
  const hazardHeight = 10;
  const subBarHeight = 68;
  const sectionsHeight =
    layoutSections.reduce((sum, s) => sum + s.boxHeight + 16, 0) || 80;
  const totalBoxHeight = 104;
  const footerHeight = 62;
  const height =
    outerPad * 2 +
    headerHeight +
    hazardHeight +
    subBarHeight +
    sectionsHeight +
    totalBoxHeight +
    footerHeight;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context is unavailable');
  }

  // Outer backdrop
  ctx.fillStyle = '#E2E8F0';
  ctx.fillRect(0, 0, width, height);

  // Main white receipt card with shadow
  ctx.save();
  ctx.shadowColor = 'rgba(15, 23, 42, 0.14)';
  ctx.shadowBlur = 28;
  ctx.shadowOffsetY = 10;
  drawRoundedRect(ctx, outerPad, outerPad, cardWidth, height - outerPad * 2, 28);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.restore();

  // Clip card interior
  ctx.save();
  drawRoundedRect(ctx, outerPad, outerPad, cardWidth, height - outerPad * 2, 28);
  ctx.clip();

  // Header
  ctx.fillStyle = '#0F172A';
  ctx.fillRect(outerPad, outerPad, cardWidth, headerHeight);

  // Logo badge
  const logoSize = 92;
  const logoX = outerPad + innerPad;
  const logoY = outerPad + (headerHeight - logoSize) / 2;

  ctx.save();
  drawRoundedRect(ctx, logoX, logoY, logoSize, logoSize, 20);
  ctx.fillStyle = '#13120e';
  ctx.fill();
  ctx.clip();
  if (logoImg) {
    ctx.drawImage(logoImg, logoX, logoY, logoSize, logoSize);
  } else {
    ctx.fillStyle = '#FACC15';
    ctx.fillRect(logoX, logoY, logoSize, logoSize);
  }
  ctx.restore();

  drawRoundedRect(ctx, logoX, logoY, logoSize, logoSize, 20);
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(250, 204, 21, 0.7)';
  ctx.stroke();

  // Brand text
  const textX = logoX + logoSize + 22;
  ctx.font = '800 32px Manrope, system-ui, -apple-system, sans-serif';
  ctx.textBaseline = 'top';
  const part1 = tr(lang, 'ТЯЖЁЛЫЙ ', 'CAZ ');
  const part2 = tr(lang, 'СЛУЧАЙ', 'GREU');
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(part1, textX, outerPad + 36);
  const p1Width = ctx.measureText(part1).width;
  ctx.fillStyle = '#FACC15';
  ctx.fillText(part2, textX + p1Width, outerPad + 36);

  ctx.font = '600 18px Manrope, system-ui, -apple-system, sans-serif';
  ctx.fillStyle = '#94A3B8';
  ctx.fillText(
    tr(
      lang,
      'ГРУЗОПЕРЕВОЗКИ • УСЛУГИ ГРУЗЧИКОВ',
      'TRANSPORT MARFĂ • SERVICII HAMALI'
    ),
    textX,
    outerPad + 80
  );

  // Date pill on right
  if (parsed.dateLine) {
    ctx.font = '700 20px JetBrains Mono, monospace';
    const dateWidth = ctx.measureText(parsed.dateLine).width + 30;
    const pillX = outerPad + cardWidth - innerPad - dateWidth;
    const pillY = outerPad + 52;
    drawRoundedRect(ctx, pillX, pillY, dateWidth, 44, 12);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.4)';
    ctx.stroke();
    ctx.fillStyle = '#FACC15';
    ctx.fillText(parsed.dateLine, pillX + 15, pillY + 11);
  }

  // Hazard stripe
  const hazardY = outerPad + headerHeight;
  ctx.save();
  ctx.beginPath();
  ctx.rect(outerPad, hazardY, cardWidth, hazardHeight);
  ctx.clip();
  ctx.fillStyle = '#0F172A';
  ctx.fillRect(outerPad, hazardY, cardWidth, hazardHeight);
  ctx.fillStyle = '#FACC15';
  for (let sx = outerPad - 20; sx < outerPad + cardWidth + 20; sx += 28) {
    ctx.beginPath();
    ctx.moveTo(sx, hazardY + hazardHeight);
    ctx.lineTo(sx + 14, hazardY + hazardHeight);
    ctx.lineTo(sx + 24, hazardY);
    ctx.lineTo(sx + 10, hazardY);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Document subtitle bar
  let cursorY = hazardY + hazardHeight + 24;
  ctx.font = '800 20px Manrope, system-ui, -apple-system, sans-serif';
  ctx.fillStyle = '#64748B';
  ctx.fillText(parsed.docTitle.toUpperCase(), outerPad + innerPad, cursorY);
  cursorY += subBarHeight - 24;

  // Sections
  for (const sec of layoutSections) {
    const boxX = outerPad + innerPad;
    drawRoundedRect(ctx, boxX, cursorY, contentWidth, sec.boxHeight, 16);
    ctx.fillStyle = '#F8FAFC';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#E2E8F0';
    ctx.stroke();

    // Left yellow accent strip
    drawRoundedRect(ctx, boxX, cursorY + 12, 6, sec.boxHeight - 24, 3);
    ctx.fillStyle = '#F59E0B';
    ctx.fill();

    let innerY = cursorY + 18;
    if (sec.headingLines.length > 0) {
      ctx.font = headingFont;
      ctx.fillStyle = '#0F172A';
      for (const hLine of sec.headingLines) {
        ctx.fillText(hLine, boxX + 24, innerY);
        innerY += 32;
      }
      innerY += 6;
    }

    ctx.font = bulletFont;
    for (const lines of sec.bulletBlocks) {
      ctx.fillStyle = '#F59E0B';
      ctx.beginPath();
      ctx.arc(boxX + 30, innerY + 12, 4.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#334155';
      for (const bLine of lines) {
        ctx.fillText(bLine, boxX + 48, innerY);
        innerY += 30;
      }
      innerY += 6;
    }

    cursorY += sec.boxHeight + 16;
  }

  // Total Box
  cursorY += 4;
  const totalBoxX = outerPad + innerPad;
  drawRoundedRect(ctx, totalBoxX, cursorY, contentWidth, totalBoxHeight - 16, 20);
  ctx.fillStyle = '#0F172A';
  ctx.fill();

  ctx.font = '800 22px Manrope, system-ui, -apple-system, sans-serif';
  ctx.fillStyle = '#CBD5E1';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    parsed.totalLabel.toUpperCase(),
    totalBoxX + 28,
    cursorY + (totalBoxHeight - 16) / 2
  );

  ctx.font = '800 38px JetBrains Mono, monospace';
  ctx.fillStyle = '#FACC15';
  const amountWidth = ctx.measureText(parsed.totalAmount).width;
  ctx.fillText(
    parsed.totalAmount,
    totalBoxX + contentWidth - 28 - amountWidth,
    cursorY + (totalBoxHeight - 16) / 2
  );

  // Footer
  ctx.textBaseline = 'top';
  ctx.font = '600 17px Manrope, system-ui, -apple-system, sans-serif';
  ctx.fillStyle = '#94A3B8';
  const footerText = tr(
    lang,
    'Тяжёлый подсчёт • Предварительный расчёт стоимости услуг',
    'Calcul Greu • Deviz estimativ pentru servicii hamali'
  );
  const fWidth = ctx.measureText(footerText).width;
  ctx.fillText(
    footerText,
    outerPad + (cardWidth - fWidth) / 2,
    cursorY + totalBoxHeight - 4
  );

  ctx.restore();

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Failed to export PNG blob'))),
      'image/png'
    );
  });
  const dataUrl = canvas.toDataURL('image/png');
  const datePart = new Date().toISOString().slice(0, 10);
  const filename = `smeta-tyazhelyy-sluchay-${datePart}.png`;

  return { blob, dataUrl, filename };
}

export function canShareImageFile(): boolean {
  if (typeof navigator === 'undefined' || !navigator.share) return false;
  try {
    const testFile = new File([''], 'test.png', { type: 'image/png' });
    return navigator.canShare ? navigator.canShare({ files: [testFile] }) : false;
  } catch {
    return false;
  }
}

export function downloadReceiptPng(card: RenderedReceiptCard): void {
  const url = URL.createObjectURL(card.blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = card.filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function shareReceiptPng(
  card: RenderedReceiptCard,
  lang: AppLanguage
): Promise<boolean> {
  const file = new File([card.blob], card.filename, { type: 'image/png' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    await navigator.share({
      title: tr(lang, 'Смета — Тяжёлый случай', 'Deviz — Caz Greu'),
      files: [file],
    });
    return true;
  }
  downloadReceiptPng(card);
  return false;
}
