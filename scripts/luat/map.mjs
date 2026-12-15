#!/usr/bin/env node
// Bảng đối chiếu số điều giữa các Bộ luật Hình sự (assets/data/luat/doi-chieu.json), dựng tự động từ nguyên văn:
// so tên điều (bỏ "Tội", dấu câu) và khoản 1 (cặp âm tiết), ghép một–một theo điểm cao nhất. Điểm thấp → đánh dấu "kiemTra".
// Cách chạy: node scripts/luat/map.mjs
import { readFileSync, writeFileSync } from 'node:fs';

const dir = new URL('../../assets/data/luat/', import.meta.url);
const load = (id) => JSON.parse(readFileSync(new URL(`${id}.json`, dir), 'utf8'));
const norm = (s) =>
  String(s || '')
    .toLocaleLowerCase('vi-VN')
    .replace(/\(.*?\)|\[\d+\]/g, ' ')
    .replace(/^tội\s+/u, '')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
const bigrams = (s) => {
  const w = norm(s).split(' ').filter(Boolean);
  const out = new Set();
  for (let i = 0; i + 1 < w.length; i++) out.add(`${w[i]} ${w[i + 1]}`);
  if (w.length === 1) out.add(w[0]);
  return out;
};
const dice = (a, b) => {
  if (!a.size || !b.size) return 0;
  let n = 0;
  for (const x of a) if (b.has(x)) n++;
  return (2 * n) / (a.size + b.size);
};
const k1 = (a) => (a.vb || []).slice(0, 4).join(' ').replace(/,?\s*thì bị[\s\S]*$/u, '');
const prep = (law) => law.articles.filter((a) => !a.baiBo).map((a) => ({ so: a.so, ten: a.ten, n: bigrams(a.ten), c: bigrams(k1(a)), part2: a.phan && /hai|các tội phạm/i.test(a.phan) }));

/** Ghép điều của luật A với luật B: { soA: { so: soB, diem, kiemTra? } }. Chỉ ghép trong cùng phần (chung / các tội phạm). */
function match(A, B) {
  const a = prep(A);
  const b = prep(B);
  const pairs = [];
  for (const x of a) {
    for (const y of b) {
      if (x.part2 !== y.part2) continue;
      const sn = dice(x.n, y.n);
      const sc = dice(x.c, y.c);
      const s = 0.7 * sn + 0.3 * sc + (norm(x.ten) === norm(y.ten) ? 0.3 : 0);
      if (s >= 0.25) pairs.push([s, x.so, y.so, sn, sc]);
    }
  }
  pairs.sort((p, q) => q[0] - p[0]);
  const usedA = new Set();
  const usedB = new Set();
  const out = {};
  for (const [s, sa, sb, sn, sc] of pairs) {
    if (usedA.has(sa) || usedB.has(sb)) continue;
    usedA.add(sa);
    usedB.add(sb);
    out[sa] = { so: sb, diem: Math.round(Math.min(1, s) * 100) / 100, ...(s < 0.6 || (sn < 0.5 && sc < 0.5) ? { kiemTra: true } : {}) };
  }
  // Ghép nhiều–một: điều chưa ghép của A mà tên nằm trọn trong tên một điều của B (luật cũ gộp nhiều tội vào một điều:
  // "tàng trữ trái phép chất ma túy" ⊂ "tàng trữ, vận chuyển, mua bán trái phép hoặc chiếm đoạt chất ma túy").
  const words = (t) => new Set(norm(t).split(' ').filter(Boolean));
  for (const x of a) {
    if (out[x.so]) continue;
    const wx = words(x.ten);
    let best = null;
    for (const y of b) {
      if (x.part2 !== y.part2) continue;
      const wy = words(y.ten);
      let inter = 0;
      for (const w of wx) if (wy.has(w)) inter++;
      const cover = inter / Math.max(1, wx.size);
      const dw = (2 * inter) / Math.max(1, wx.size + wy.size); // ưu tiên điều ít từ thừa (194 "…chất ma túy" hơn 195 "…tiền chất…")
      const s = cover * 0.6 + dw * 0.25 + dice(x.c, y.c) * 0.15;
      if (cover >= 0.75 && (!best || s > best.s)) best = { so: y.so, s };
    }
    if (best) out[x.so] = { so: best.so, diem: Math.round(best.s * 100) / 100, gop: true, kiemTra: true };
  }
  return out;
}

const L = Object.fromEntries(['blhs-1985', 'blhs-1999', 'blhs-2015', 'blhs-2015-2017', 'blhs-2026'].map((id) => [id, load(id)]));
const pairs = [
  ['blhs-2015', 'blhs-2026'],
  ['blhs-2015-2017', 'blhs-1999'],
  ['blhs-1999', 'blhs-1985'],
];
// Ngoại lệ có căn cứ văn bản (ghi đè kết quả tự động): null = không có điều tương ứng.
const OVERRIDES = {
  // Khoản 7 Điều 1 Nghị quyết 54/2026/QH16: BLHS 2026 không quy định tội danh khủng bố nhằm chống chính quyền nhân dân (Điều 113 BLHS 2015).
  // Mục I.3.a Công văn 732/TANDTC-PC: BLHS 2026 bãi bỏ tội tổ chức tảo hôn (183), các tội làm lộ / làm mất bí mật công tác (361, 362).
  'blhs-2015>blhs-2026': { 113: null, 183: null, 361: null, 362: null },
};
const out = { ghiChu: 'Đối chiếu tự động theo tên điều và khoản 1 — mục có kiemTra cần đối chiếu nguyên văn trước khi dùng.', bang: {} };
for (const [a, b] of pairs) {
  const m = match(L[a], L[b]);
  for (const [so, v] of Object.entries(OVERRIDES[`${a}>${b}`] || {})) {
    if (v === null) delete m[so];
    else m[so] = v;
  }
  out.bang[`${a}>${b}`] = m;
  const rev = {};
  for (const [sa, v] of Object.entries(m)) if (!v.gop || !rev[v.so]) rev[v.so] = { so: sa, diem: v.diem, ...(v.kiemTra ? { kiemTra: true } : {}), ...(v.gop ? { gop: true } : {}) };
  out.bang[`${b}>${a}`] = rev;
  const n = Object.keys(m).length;
  const chk = Object.values(m).filter((v) => v.kiemTra).length;
  console.log(`${a} → ${b}: ghép ${n}/${L[a].articles.length} điều, ${chk} cần kiểm tra`);
}
writeFileSync(new URL('doi-chieu.json', dir), JSON.stringify(out));
