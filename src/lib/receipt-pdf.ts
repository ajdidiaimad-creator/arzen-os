/** ADR-148 — the till receipt as a PDF that looks exactly like the one on the screen. The receipt card is painted from the page itself (its own
 * positions, fonts and colours), so a change to the receipt's design reaches the PDF by itself. Runs in the browser; nothing is sent anywhere. */
const SCALE = 5; // about 480 dots per inch on an 80 mm receipt
const EDGE = 12; // the coloured edge around the card, in CSS pixels

/** One JPEG on one page of exactly its size. */
export function jpegPdf(jpeg: Uint8Array, px: { w: number; h: number }, pt: { w: number; h: number }, title: string): Uint8Array<ArrayBuffer> {
  const enc = new TextEncoder(), parts: Uint8Array[] = [], at: number[] = [];
  let size = 0;
  const put = (d: string | Uint8Array) => { const b = typeof d === 'string' ? enc.encode(d) : d; parts.push(b); size += b.length; };
  const obj = (body: string, stream?: Uint8Array) => {
    at.push(size); put(`${at.length} 0 obj\n${body}\n`);
    if (stream) { put('stream\n'); put(stream); put('\nendstream\n'); }
    put('endobj\n');
  };
  const w = pt.w.toFixed(2), h = pt.h.toFixed(2);
  const draw = enc.encode(`q ${w} 0 0 ${h} 0 0 cm /I Do Q`);
  put('%PDF-1.4\n');
  obj('<< /Type /Catalog /Pages 2 0 R >>');
  obj('<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  obj(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w} ${h}] /Resources << /XObject << /I 4 0 R >> >> /Contents 5 0 R >>`);
  obj(`<< /Type /XObject /Subtype /Image /Width ${px.w} /Height ${px.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>`, jpeg);
  obj(`<< /Length ${draw.length} >>`, draw);
  obj(`<< /Title (${title.replace(/[^\w .-]/g, '')}) /Creator (ARZEN) >>`);
  const xref = size;
  put(`xref\n0 ${at.length + 1}\n0000000000 65535 f \n${at.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`);
  put(`trailer\n<< /Size ${at.length + 1} /Root 1 0 R /Info 6 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  const out = new Uint8Array(size);
  let p = 0;
  for (const b of parts) { out.set(b, p); p += b.length; }
  return out;
}

/** The colour the card lies on. */
function backdrop(el: Element): string {
  for (let e = el.parentElement; e; e = e.parentElement) {
    const { backgroundColor: c, backgroundImage } = getComputedStyle(e);
    const painted = backgroundImage.match(/rgba?\([^)]*\)/g); // a gradient: the colour it ends on
    if (painted) return painted[painted.length - 1];
    if (c && c !== 'transparent' && !/^rgba\(.*, 0\)$/.test(c)) return c;
  }
  return '#ffffff';
}

/** Text that sits together in one element, drawn line by line so Arabic letters join and mixed Arabic/French keeps its order. */
function paintText(ctx: CanvasRenderingContext2D, nodes: Text[], cs: CSSStyleDeclaration, ox: number, oy: number) {
  const text = nodes.map((n) => n.data).join('');
  const point = (i: number, end: boolean): [Text, number] => {
    for (const n of nodes) { if (i < n.length || (end && i === n.length)) return [n, i]; i -= n.length; }
    const last = nodes[nodes.length - 1]; return [last, last.length];
  };
  const box = (from: number, to: number) => { const r = document.createRange(); r.setStart(...point(from, false)); r.setEnd(...point(to, true)); return r.getBoundingClientRect(); };
  ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
  ctx.fillStyle = cs.color; ctx.direction = cs.direction as CanvasDirection; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  const write = (s: string, r: { left: number; top: number; height: number }) => {
    const m = ctx.measureText(s), up = m.fontBoundingBoxAscent, down = m.fontBoundingBoxDescent;
    ctx.fillText(s, r.left - ox, r.top - oy + (r.height - up - down) / 2 + up);
  };
  if (parseFloat(cs.letterSpacing)) { // spaced capitals: letter by letter, where the page put them
    for (let i = 0; i < text.length; i++) if (text[i].trim()) write(text[i], box(i, i + 1));
    return;
  }
  const lines: { words: string[]; left: number; top: number; height: number }[] = [];
  for (const m of text.matchAll(/\S+/g)) {
    const r = box(m.index, m.index + m[0].length), l = lines[lines.length - 1];
    if (l && Math.abs(l.top - r.top) < r.height / 2) { l.words.push(m[0]); l.left = Math.min(l.left, r.left); }
    else lines.push({ words: [m[0]], left: r.left, top: r.top, height: r.height });
  }
  for (const l of lines) write(l.words.join(' '), l);
}

function paintBorders(ctx: CanvasRenderingContext2D, el: Element, cs: CSSStyleDeclaration, ox: number, oy: number) {
  const r = el.getBoundingClientRect(), x = r.left - ox, y = r.top - oy;
  const side = (name: 'top' | 'bottom' | 'left' | 'right') => {
    const w = parseFloat(cs.getPropertyValue(`border-${name}-width`)), style = cs.getPropertyValue(`border-${name}-style`);
    if (!w || style === 'none' || style === 'hidden') return;
    ctx.strokeStyle = cs.getPropertyValue(`border-${name}-color`); ctx.lineWidth = w;
    ctx.setLineDash(style === 'dashed' ? [3 * w, 2.5 * w] : style === 'dotted' ? [w, w] : []);
    ctx.beginPath();
    if (name === 'top' || name === 'bottom') { const at = name === 'top' ? y + w / 2 : y + r.height - w / 2; ctx.moveTo(x, at); ctx.lineTo(x + r.width, at); }
    else { const at = name === 'left' ? x + w / 2 : x + r.width - w / 2; ctx.moveTo(at, y); ctx.lineTo(at, y + r.height); }
    ctx.stroke();
  };
  side('top'); side('bottom'); side('left'); side('right');
  ctx.setLineDash([]);
}

/** The receipt card on screen → a one-page PDF file named after the sale. */
export async function receiptPdf(card: HTMLElement, number: string): Promise<File> {
  await document.fonts.ready;
  await Promise.all([...card.querySelectorAll('img')].map((i) => i.decode()));
  const r = card.getBoundingClientRect(), w = r.width + EDGE * 2, h = r.height + EDGE * 2;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * SCALE); canvas.height = Math.round(h * SCALE);
  const ctx = canvas.getContext('2d')!;
  const back = backdrop(card), ox = r.left - EDGE, oy = r.top - EDGE;
  ctx.scale(canvas.width / w, canvas.height / h);
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = back; ctx.fillRect(0, 0, w, h);
  // the card: rounded corners and the torn edge along the bottom (.rcpt in globals.css)
  const [x0, y0, x1, y1, q] = [EDGE, EDGE, EDGE + r.width, EDGE + r.height, 6];
  ctx.beginPath(); ctx.moveTo(x0 + q, y0); ctx.arcTo(x1, y0, x1, y1, q); ctx.arcTo(x1, y1, x0, y1, q); ctx.arcTo(x0, y1, x0, y0, q); ctx.arcTo(x0, y0, x1, y0, q); ctx.closePath();
  ctx.fillStyle = getComputedStyle(card).backgroundColor; ctx.fill();
  ctx.save(); ctx.beginPath(); ctx.rect(x0, y0, r.width, r.height); ctx.clip(); ctx.fillStyle = back;
  for (let x = x0 + 8; x < x1 + 6; x += 16) { ctx.beginPath(); ctx.arc(x, y1 + 1, 6, 0, Math.PI * 2); ctx.fill(); }
  ctx.restore();
  for (const el of card.querySelectorAll<HTMLElement>('*')) {
    const cs = getComputedStyle(el);
    paintBorders(ctx, el, cs, ox, oy);
    if (el instanceof HTMLImageElement) { const b = el.getBoundingClientRect(); ctx.drawImage(el, b.left - ox, b.top - oy, b.width, b.height); continue; }
    let run: Text[] = [];
    for (const n of [...el.childNodes, null]) {
      if (n instanceof Text) { if (n.length) run.push(n); }
      else if (n === null || n instanceof Element) { if (run.length) paintText(ctx, run, cs, ox, oy); run = []; }
    }
  }
  const blob = await new Promise<Blob>((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error('receipt image'))), 'image/jpeg', 0.92));
  const pdf = jpegPdf(new Uint8Array(await blob.arrayBuffer()), { w: canvas.width, h: canvas.height }, { w: w * 0.75, h: h * 0.75 }, `ARZEN ${number}`);
  return new File([pdf], `ARZEN-${number}.pdf`, { type: 'application/pdf' });
}

/** On a phone or tablet the share sheet opens (save, WhatsApp, print); on a computer the file is downloaded. */
export async function giveFile(file: File) {
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return; } catch (e: any) { if (e?.name === 'AbortError') return; }
  }
  const url = URL.createObjectURL(file), a = document.createElement('a');
  a.href = url; a.download = file.name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
