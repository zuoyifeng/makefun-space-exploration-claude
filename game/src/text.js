// Text and panel primitives shared by the HUD, the title cards and the chart. Letter-spaced
// capitals do most of the interface's talking; the wrappers keep every label inside its panel.

import { FONTS } from './config.js';

export function setFont(context, size, family = FONTS.hud, weight = '400') {
  context.font = `${weight} ${size}px ${family}`;
}

export function label(context, text, x, y, { size = 10, color = '#ece7d8', align = 'left', family = FONTS.hud, weight = '400', spacing = 1.6, alpha = 1 } = {}) {
  context.save();
  context.globalAlpha = alpha;
  context.fillStyle = color;
  context.textAlign = 'left';
  context.textBaseline = 'alphabetic';
  setFont(context, size, family, weight);
  const chars = [...text];
  let width = 0;
  const widths = chars.map((char) => context.measureText(char).width);
  for (const w of widths) width += w;
  width += Math.max(0, chars.length - 1) * spacing;
  let cursor = align === 'center' ? x - width / 2 : align === 'right' ? x - width : x;
  for (let i = 0; i < chars.length; i += 1) {
    context.fillText(chars[i], cursor, y);
    cursor += widths[i] + spacing;
  }
  context.restore();
  return width;
}

export function plain(context, text, x, y, { size = 12, color = '#ece7d8', align = 'left', family = FONTS.body, weight = '400', alpha = 1, baseline = 'alphabetic' } = {}) {
  context.save();
  context.globalAlpha = alpha;
  context.fillStyle = color;
  context.textAlign = align;
  context.textBaseline = baseline;
  setFont(context, size, family, weight);
  context.fillText(text, x, y);
  context.restore();
}

export function wrap(context, text, maxWidth, size, family = FONTS.body) {
  context.save();
  setFont(context, size, family);
  const words = text.split(/\s+/);
  const lines = [];
  let line = '';
  for (const word of words) {
    const next = line === '' ? word : `${line} ${word}`;
    if (context.measureText(next).width > maxWidth && line !== '') {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line !== '') lines.push(line);
  context.restore();
  return lines;
}

/** A rectangle with one or two corners cut away: the interface's angular panel shape. */
export function cutPanel(context, x, y, width, height, cut = 12, cuts = ['tl', 'br']) {
  const has = (corner) => cuts.includes(corner);
  context.beginPath();
  context.moveTo(x + (has('tl') ? cut : 0), y);
  context.lineTo(x + width - (has('tr') ? cut : 0), y);
  if (has('tr')) context.lineTo(x + width, y + cut);
  context.lineTo(x + width, y + height - (has('br') ? cut : 0));
  if (has('br')) context.lineTo(x + width - cut, y + height);
  context.lineTo(x + (has('bl') ? cut : 0), y + height);
  if (has('bl')) context.lineTo(x, y + height - cut);
  context.lineTo(x, y + (has('tl') ? cut : 0));
  if (has('tl')) context.lineTo(x + cut, y);
  context.closePath();
}

export function panel(context, x, y, width, height, { fill = 'rgba(7, 13, 24, 0.82)', edge = 'rgba(120, 196, 190, 0.30)', cut = 12, cuts = ['tl', 'br'], line = 1 } = {}) {
  context.save();
  cutPanel(context, x, y, width, height, cut, cuts);
  context.fillStyle = fill;
  context.fill();
  if (edge) {
    context.strokeStyle = edge;
    context.lineWidth = line;
    context.stroke();
  }
  context.restore();
}

export function formatClock(seconds) {
  const total = Math.max(0, Math.ceil(seconds));
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return `${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}`;
}

export function formatStamp(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  return `T+${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

export function truncate(context, text, maxWidth, size, family = FONTS.body) {
  context.save();
  setFont(context, size, family);
  if (context.measureText(text).width <= maxWidth) {
    context.restore();
    return text;
  }
  let cut = text;
  while (cut.length > 1 && context.measureText(`${cut}…`).width > maxWidth) cut = cut.slice(0, -1);
  context.restore();
  return `${cut.trimEnd()}…`;
}

export function line(context, x1, y1, x2, y2, color, width = 1, alpha = 1) {
  context.save();
  context.globalAlpha = alpha;
  context.strokeStyle = color;
  context.lineWidth = width;
  context.beginPath();
  context.moveTo(x1, y1);
  context.lineTo(x2, y2);
  context.stroke();
  context.restore();
}

export function dot(context, x, y, radius, color, alpha = 1) {
  context.save();
  context.globalAlpha = alpha;
  context.fillStyle = color;
  context.beginPath();
  context.arc(x, y, radius, 0, Math.PI * 2);
  context.fill();
  context.restore();
}
