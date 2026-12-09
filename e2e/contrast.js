// Lists text whose colour is too close to what is behind it (WCAG AA: 4.5, or 3 for large text).
// Evaluated in the page by e2e/test-contrast.mjs.
// Runs in the page: lists text whose colour is too close to what's behind it.
(() => {
  const px = document.createElement("canvas");
  px.width = px.height = 1;
  const pctx = px.getContext("2d", { willReadFrequently: true });
  const parse = (c) => {
    const m = c.match(/^rgba?\(([^)]+)\)$/);
    if (m) {
      const p = m[1].split(/[\s,/]+/).filter(Boolean).map(Number);
      return [p[0], p[1], p[2], p[3] ?? 1];
    }
    if (c === "transparent") return [0, 0, 0, 0];
    pctx.clearRect(0, 0, 1, 1);
    pctx.fillStyle = c;
    pctx.fillRect(0, 0, 1, 1);
    const d = pctx.getImageData(0, 0, 1, 1).data;
    return [d[0], d[1], d[2], d[3] / 255];
  };
  const over = (top, under) => {
    const a = top[3];
    return [0, 1, 2].map((i) => top[i] * a + under[i] * (1 - a)).concat(1);
  };
  const lum = ([r, g, b]) => {
    const f = (v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  const ratio = (a, b) => {
    const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
    return (x + 0.05) / (y + 0.05);
  };
  function background(el) {
    const layers = [];
    let image = false;
    for (let n = el; n && n.nodeType === 1; n = n.parentElement) {
      const cs = getComputedStyle(n);
      if (cs.backgroundImage !== "none" && !cs.backgroundImage.startsWith("radial-gradient(") ) image = true;
      const c = parse(cs.backgroundColor);
      if (c[3] > 0) {
        layers.push(c);
        if (c[3] >= 0.99) break;
      }
      if (n.tagName === "CANVAS" || n.tagName === "IMG" || n.tagName === "VIDEO") image = true;
    }
    let bg = parse(getComputedStyle(document.body).backgroundColor);
    if (bg[3] < 1) bg = [255, 255, 255, 1];
    for (let i = layers.length - 1; i >= 0; i--) bg = over(layers[i], bg);
    return { bg, image };
  }
  const out = [];
  const seen = new Set();
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let t = walker.nextNode(); t; t = walker.nextNode()) {
    const text = t.textContent.trim();
    if (!text) continue;
    const el = t.parentElement;
    if (!el || seen.has(el)) continue;
    seen.add(el);
    if (el.closest("[aria-hidden=true], svg, script, style, noscript, [inert], .sr-only")) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2 || r.bottom < 0) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility === "hidden" || Number(cs.opacity) < 0.05) continue;
    let op = 1;
    for (let n = el; n && n.nodeType === 1; n = n.parentElement) op *= Number(getComputedStyle(n).opacity);
    if (op < 0.05) continue;
    if (el.closest("button:disabled, [aria-disabled=true], [data-disabled]")) continue;
    const { bg, image } = background(el);
    let fg = parse(cs.color);
    fg = over([fg[0], fg[1], fg[2], fg[3] * op], bg);
    const rr = ratio(fg, bg);
    const size = parseFloat(cs.fontSize);
    const bold = Number(cs.fontWeight) >= 700;
    const need = size >= 24 || (size >= 18.6 && bold) ? 3 : 4.5;
    if (rr < need) {
      const path = [];
      for (let n = el, i = 0; n && n !== document.body && i < 4; n = n.parentElement, i++)
        path.unshift(n.tagName.toLowerCase() + (n.dataset.testid ? `[${n.dataset.testid}]` : "") + (typeof n.className === "string" && n.className ? "." + n.className.split(/\s+/).slice(0, 4).join(".") : ""));
      out.push({ ratio: Math.round(rr * 100) / 100, need, text: text.slice(0, 50), fg: cs.color, bg: `rgb(${bg.slice(0, 3).map(Math.round).join(",")})`, image, path: path.join(" > ").slice(0, 300) });
    }
  }
  return out;
})();
