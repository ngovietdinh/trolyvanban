// Thư viện pháp luật (#thu-vien): danh mục văn bản theo chuyên ngành, nguyên văn từng văn bản, gợi ý văn bản theo tội danh.
// Dữ liệu dựng sẵn bằng scripts/thu-vien (nguồn: Công báo, Cổng thông tin văn bản của Chính phủ), tải khi cần:
//   assets/data/thu-vien/danh-muc.json   danh mục + chuyên ngành
//   assets/data/thu-vien/muc-luc.json    tên điều của mọi văn bản (tìm nhanh, không phải tải nguyên văn)
//   assets/data/thu-vien/lien-quan.json  điều BLHS 2015 → văn bản, điều nên xem
//   assets/data/thu-vien/<id>.json       nguyên văn (cùng định dạng với assets/data/luat)
import { foldKeep, tokens } from '../lib/universal-search.js';
import { fmtIso } from './law-versions.js';
import { parseRef } from './law-search.js';

const BASE = new URL('../../data/', import.meta.url);
const cache = new Map();

async function json(path) {
  if (!cache.has(path)) {
    const p = fetch(new URL(path, BASE)).then((r) => {
      if (!r.ok) throw new Error(`Không tải được dữ liệu (${r.status})`);
      return r.json();
    });
    p.catch(() => cache.delete(path));
    cache.set(path, p);
  }
  return cache.get(path);
}

/** Đường dẫn dữ liệu của một văn bản. BLHS, nghị quyết, thông tư liên tịch đã có từ trước nằm ở data/luat. */
export const dataPath = (doc) => (doc.kho === 'luat' ? `luat/${doc.id}.json` : `thu-vien/${doc.id}.json`);
export const dataUrl = (doc) => new URL(dataPath(doc), BASE).href;

let CAT = null;
export async function loadCatalog() {
  if (!CAT) {
    const c = await json('thu-vien/danh-muc.json');
    const byId = new Map(c.docs.map((d) => [d.id, d]));
    CAT = { ...c, byId };
  }
  return CAT;
}
export const loadTitles = () => json('thu-vien/muc-luc.json');
/** Gợi ý theo tội danh: tay = chọn tay (goi-y.json), dan = chỗ văn bản nêu đích danh điều BLHS (lien-quan.json). */
export const loadSuggestData = () => Promise.all([json('thu-vien/goi-y.json'), json('thu-vien/lien-quan.json')]).then(([tay, dan]) => ({ tay, dan }));
export const loadDoc = (doc) => json(dataPath(doc));

const pad = (n) => String(n).padStart(2, '0');
export const todayIso = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** Tình trạng hiệu lực tại một ngày: { k: 'dang' | 'chua' | 'het' | 'sap', nhan }. Tính lúc xem nên không bao giờ cũ. */
export function statusOf(doc, today = todayIso()) {
  if (doc.den && doc.den < today) return { k: 'het', nhan: `Hết hiệu lực từ ${fmtIso(nextDay(doc.den))}` };
  if (doc.ngung && doc.ngung <= today) return { k: 'ngung', nhan: `Tạm ngưng hiệu lực từ ${fmtIso(doc.ngung)}` };
  if (doc.tu && doc.tu > today) return { k: 'chua', nhan: `Có hiệu lực từ ${fmtIso(doc.tu)}` };
  if (doc.den) return { k: 'sap', nhan: `Áp dụng đến hết ${fmtIso(doc.den)}` };
  return { k: 'dang', nhan: 'Đang áp dụng' };
}
export function nextDay(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  const x = new Date(Date.UTC(y, m - 1, d + 1));
  return x.toISOString().slice(0, 10);
}

const fold = (s) => foldKeep(s).replace(/[^a-z0-9/]+/g, ' ').trim();
const LOAI = /^(bo luat|luat|nghi dinh|nghi quyet|phap lenh|thong tu lien tich|thong tu|cong van)( so)?\b/;
/** Chữ đầu của tên văn bản: "Luật Bảo vệ môi trường" → "bvmt"; "Bộ luật Tố tụng hình sự" → "tths" và "bltths". */
export function aliasesOf(doc) {
  const f = fold(doc.ten);
  const kind = LOAI.exec(f)?.[1] || '';
  const ini = (s) => s.split(' ').filter((w) => /^[a-z]/.test(w)).map((w) => w[0]).join('');
  const rest = ini(f.replace(LOAI, '').trim());
  const out = [rest, ini(kind) + rest];
  if (/xu phat vi pham hanh chinh/.test(f)) out.push('xpvphc', 'xp');
  return [...new Set([...out, ...(doc.tat || []).map(fold)])].filter((a) => a.length >= 2 && a.length <= 12);
}
const NAME = new WeakMap();
const nameOf = (doc) => {
  let x = NAME.get(doc);
  if (!x) NAME.set(doc, (x = { ten: ` ${fold(`${doc.ten} ${doc.moTa || ''}`)} `, so: `${fold(doc.so)} ${fold(doc.hn || '')}`, al: aliasesOf(doc) }));
  return x;
};
const FILL = new Set(['cua', 've', 'so', 'theo', 'trong', 'cho', 'cac', 'nhung', 'van', 'ban', 'nam']);

/** Văn bản khớp tên, số hiệu hoặc chữ viết tắt: [{ doc, score }]. */
export function matchDocs(docs, q, today = todayIso()) {
  const f = fold(q);
  if (!f) return [];
  const so = /\b(\d{1,4}\/[a-z0-9/]*)/.exec(f)?.[1];
  const toks = tokens(f).filter((t) => !FILL.has(t));
  if (!toks.length) return [];
  const out = [];
  for (const doc of docs) {
    const n = nameOf(doc);
    let s = 0;
    if (so) {
      if (n.so.split(' ').some((x) => x.startsWith(so))) s = 100;
      else continue;
    } else {
      const rest = toks.filter((t) => !n.al.includes(t) && !/^(luat|bo|nghi|dinh|quyet|thong|tu)$/.test(t));
      const viaAlias = toks.some((t) => t.length >= 2 && n.al.includes(t));
      const hit = rest.filter((t) => n.ten.includes(` ${t}`)).length;
      if (hit < rest.length || (!rest.length && !viaAlias)) continue;
      s = (viaAlias ? 60 : 0) + rest.length * 8;
      if (n.ten.includes(` ${f} `)) s += 25;
      s += Math.max(0, 12 - n.ten.length / 14); // tên ngắn hơn (luật gốc) trước
    }
    const k = statusOf(doc, today).k;
    if (k === 'het' || k === 'ngung') s -= 12;
    if (k === 'chua') s -= 4;
    out.push({ doc, score: s });
  }
  return out.sort((a, b) => b.score - a.score);
}

/**
 * Câu tìm có cả số điều và tên văn bản: "điều 228 luật đất đai", "khoản 2 điều 12 nghị định 168/2024".
 * → { so, khoan, diem, rest } hoặc null (gõ mỗi số điều thì rest rỗng).
 */
export function splitRef(q) {
  const whole = parseRef(q);
  if (whole) return { ...whole, rest: '' };
  const o = String(q || '').normalize('NFC').replace(/[,;]/g, ' ').replace(/\s+/g, ' ').trim();
  const f = foldKeep(o);
  const m = /(?:(?:diem|p\.?)\s*([a-z])\s+)?(?:(?:khoan|k\.?)\s*(\d{1,2})\s+)?(?:dieu\s*|\bd\.?(?=\d))(\d{1,3}[a-z]?)(?:\s+(?:khoan|k\.?)\s*(\d{1,2}))?(?:\s+(?:diem|p\.?)\s*([a-z])(?=\s|$))?/.exec(f);
  if (!m) return null;
  const rest = `${o.slice(0, m.index)} ${o.slice(m.index + m[0].length)}`.replace(/\s+/g, ' ').trim();
  if (!rest) return null;
  return { so: m[3], khoan: m[2] || m[4] || '', diem: m[1] || m[5] || '', rest };
}

/** Trọng số xếp hạng khi tìm toàn văn: văn bản đang áp dụng đứng trước. */
export function weightOf(doc, today = todayIso()) {
  const k = statusOf(doc, today).k;
  return k === 'het' || k === 'ngung' ? 0.6 : k === 'chua' ? 0.88 : /^(bo-luat|luat)$/.test(doc.loai) ? 1.06 : 1;
}

/** Nhãn của một đơn vị nội dung: "Điều 12" hoặc "Phụ lục I". */
export const unitLabel = (a) => a.nhan || `Điều ${a.so}`;

/** Trích dẫn đầy đủ để dán vào văn bản. */
export function citation(doc, a) {
  const so = doc.so && !doc.ten.includes(doc.so) ? ` số ${doc.so}` : '';
  return `${unitLabel(a)} ${doc.ten}${so}${doc.hn ? ` (${doc.hn})` : ''}`;
}
