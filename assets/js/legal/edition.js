// Bộ luật đang chọn — dùng chung cho mọi mục liên quan đến điều luật (cây hỏi đáp, phân tích vụ việc, lời khai, sơ đồ,
// kho hồ sơ, Tòa án, bình luận). Kho tri thức (cấu thành, hành vi, bộ câu hỏi) biên soạn theo số điều BLHS 2015; lớp này
// đổi số điều, tên tội, nguyên văn sang bộ luật được chọn qua bảng đối chiếu, ẩn tội không có trong bộ luật đó và thêm
// tội chỉ có ở bộ luật đó. Lựa chọn lưu theo tài khoản: "Theo ngày hành vi" (mặc định) hoặc một bộ luật cụ thể; hồ sơ
// đang mở có ngày thực hiện hành vi thì tự chọn đúng bộ luật.
import { store } from '../lib/store.js';
import { setExtraCrimes } from './engine.js';
import { extractLawPhrases, namePhrases } from './law-phrases.js';
import { LAW_VERSIONS, versionById, versionAt, loadVersion, loadMap, mapNumber, isoDate, fmtIso, ABOLISHED_2015 } from './law-versions.js';

export const ED_KEY = 'bo-luat-chon';
export const BASE = 'blhs-2015'; // số điều của kho tri thức
const today = () => new Date().toISOString().slice(0, 10);

let ctx = null; // { date, label, choice?, onChoice? } — hồ sơ đang mở
const data = new Map(); // id → law (đã nạp)
let map = null;
const listeners = new Set();
let lastKey = '';

/** Lựa chọn: 'auto' hoặc id bộ luật. Hồ sơ đang mở có lựa chọn riêng thì dùng lựa chọn đó. */
export function choice() {
  if (ctx?.choice && (ctx.choice === 'auto' || versionById(ctx.choice))) return ctx.choice;
  const v = store.get(ED_KEY, 'auto');
  return v === 'auto' || versionById(v) ? v : 'auto';
}

/** Bộ luật áp dụng: chọn cụ thể, hoặc theo ngày hành vi của hồ sơ đang mở, hoặc bộ luật có hiệu lực hôm nay. */
export function edition() {
  const c = choice();
  if (c !== 'auto') return c;
  return versionAt(ctx?.date || today())?.id || BASE;
}

/** Mô tả lựa chọn hiện tại để hiển thị. */
export function editionInfo() {
  const id = edition();
  const v = versionById(id);
  const c = choice();
  const why = c !== 'auto' ? 'Chọn tay' : ctx?.date ? `Theo ngày hành vi ${fmtIso(ctx.date)}${ctx.label ? ` (${ctx.label})` : ''}` : `Bộ luật có hiệu lực hôm nay`;
  return { id, v, auto: c === 'auto', why, ngan: v?.ngan || id, ten: v?.ten || id };
}

export const onEdition = (fn) => (listeners.add(fn), () => listeners.delete(fn));
function changed() {
  const key = edition();
  if (key === lastKey && data.has(key)) return;
  lastKey = key;
  ensureEdition(key)
    .then(() => applyExtras(key))
    .catch(() => null)
    .then(() => listeners.forEach((fn) => fn(editionInfo())));
}

/** Đưa các tội chỉ có ở bộ luật đang chọn vào cây tội danh. */
let extraPhrases = {};
function applyExtras(id) {
  const ngan = versionById(id)?.ngan || id;
  const only = editionOnly(id);
  setExtraCrimes(only.map((x) => ({ ...x, key: `${id}:${x.so}`, ngan })));
  // Cụm định tội rút từ nguyên văn bộ luật này (độ hiếm tính trên toàn bộ Phần các tội phạm); cụm tự đủ chỉ giữ khi là tên
  // tội hoặc dài ≥ 6 âm tiết để tránh khớp nhầm.
  extraPhrases = {};
  if (only.length) {
    const law = data.get(id);
    const P = extractLawPhrases(law.articles.filter((a) => /CÁC TỘI PHẠM/iu.test(a.phan) && !a.baiBo));
    for (const x of only) {
      const names = new Set(namePhrases(x.ten));
      extraPhrases[`${id}:${x.so}`] = (P[x.so] || []).map(([ph, w, solo]) => [ph, w, solo && (names.has(ph) || ph.split(/\s+/).length >= 6) ? 1 : 0]);
    }
  }
  // Nạp muộn relevance.js (nó dùng edition.js) để không tạo vòng phụ thuộc lúc khởi động.
  return import('./relevance.js').then((m) => m.setExtraPhrases(extraPhrases));
}

/** Tên tội theo bộ luật đang chọn. Bộ luật cùng số điều với kho (BLHS 2015 các bản) giữ tên trong kho — tên này có thể đã
 * được cập nhật từ nguyên văn người dùng nạp. */
export function edTen(dieu, fallback = '', id = edition()) {
  const own = /^blhs-[\w-]+:/.test(String(dieu));
  if (!own && (id === BASE || id === 'blhs-2015-2017')) return fallback;
  const r = edArt(dieu, id);
  return r && !r.missing ? r.ten : fallback;
}

/** Số điều viết theo bộ luật đang chọn → khóa tội trong kho (số BLHS 2015 hoặc "id:số"); null nếu không có. */
export function edKeyOf(so, id = edition()) {
  const n = String(so).toLowerCase();
  if (!map || !data.has(id) || id === BASE || id === 'blhs-2015-2017') return n;
  const m = mapNumber(map, id, n, BASE);
  if (m) return m.so;
  return editionOnly(id).some((x) => x.so === n) ? `${id}:${n}` : null;
}

/** Nạp bộ luật đang chọn lần đầu (gọi khi vào ứng dụng). */
export function initEdition() {
  lastKey = '';
  changed();
}

export function setChoice(v) {
  const val = v === 'auto' || versionById(v) ? v : 'auto';
  if (ctx?.onChoice) {
    ctx.choice = val;
    ctx.onChoice(val);
  } else store.set(ED_KEY, val);
  lastKey = '';
  changed();
}

/** Hồ sơ đang mở (ngày hành vi, lựa chọn riêng của hồ sơ). Gọi với null khi rời hồ sơ. */
export function setContext(c) {
  const next = c ? { ...c, date: isoDate(c.date || '') } : null;
  if (JSON.stringify(next && { d: next.date, c: next.choice, l: next.label }) === JSON.stringify(ctx && { d: ctx.date, c: ctx.choice, l: ctx.label })) {
    if (ctx && next) ctx.onChoice = next.onChoice;
    return;
  }
  ctx = next;
  lastKey = '';
  changed();
}
export const contextOf = () => ctx;

/** Nạp nguyên văn bộ luật được chọn + bảng đối chiếu (+ BLHS 2015 để đối chiếu). */
export async function ensureEdition(id = edition()) {
  map ??= await loadMap();
  for (const x of new Set([id, BASE])) if (!data.has(x)) data.set(x, await loadVersion(x));
  return data.get(id);
}
export const editionReady = (id = edition()) => !!map && data.has(id);
export const lawOf = (id = edition()) => data.get(id) || null;

/**
 * Điều tương ứng trong bộ luật đang chọn của một tội trong kho (số điều BLHS 2015 hoặc khóa "id:số" của tội chỉ có ở bộ luật đó).
 * → { id, so, ten, vb, kiemTra, gop, ngan } | { id, missing: true, abolished, ngan } | null khi chưa nạp.
 */
export function edArt(dieu, id = edition()) {
  const key = String(dieu);
  const own = /^(blhs-[\w-]+):(.+)$/.exec(key);
  const law = data.get(own ? own[1] : id);
  if (!law || !map) return null;
  const ngan = versionById(law.id)?.ngan || law.id;
  if (own) {
    const a = law.articles.find((x) => x.so === own[2]);
    return a ? { id: law.id, so: a.so, ten: a.ten, vb: a.vb, ngan, own: true } : { id: law.id, missing: true, ngan };
  }
  const m = mapNumber(map, BASE, key, law.id);
  const a = m && law.articles.find((x) => x.so === m.so && !x.baiBo);
  if (!a) return { id: law.id, missing: true, abolished: law.id === 'blhs-2026' && ABOLISHED_2015.includes(key), ngan };
  return { id: law.id, so: a.so, ten: a.ten, vb: a.vb, kiemTra: !!m.kiemTra && law.id !== BASE, gop: !!m.gop, ngan };
}

/** Số điều hiển thị theo bộ luật đang chọn (chưa nạp hoặc không có → số gốc). */
export function edNo(dieu, id = edition()) {
  const r = edArt(dieu, id);
  return r && !r.missing ? r.so : String(dieu).replace(/^blhs-[\w-]+:/, '');
}

/** "Điều 104 BLHS 1999" — luôn ghi rõ bộ luật khi khác bộ luật gốc của kho. */
export function edLabel(dieu, id = edition()) {
  const r = edArt(dieu, id);
  if (!r) return `Điều ${dieu}`;
  if (r.missing) return `Điều ${dieu} BLHS 2015 (${r.abolished ? `${r.ngan} đã bãi bỏ tội này` : `${r.ngan} không có tội tương ứng`})`;
  return `Điều ${r.so} ${r.ngan}`;
}

/** Cách viện dẫn trong văn bản tố tụng: "Điều 353 Bộ luật Hình sự"; bộ luật khác BLHS 2015 thì ghi tên bộ luật đó. */
export function edLaw(dieu, id = edition()) {
  const r = edArt(dieu, id);
  if (!r || r.missing || r.id === BASE || r.id === 'blhs-2015-2017') return `Điều ${r && !r.missing ? r.so : dieu} Bộ luật Hình sự`;
  return `Điều ${r.so} ${versionById(r.id)?.ten || r.ngan}`;
}

/** Tội có trong bộ luật đang chọn không (chưa nạp → coi như có). */
export function edHas(dieu, id = edition()) {
  const r = edArt(dieu, id);
  return !r || !r.missing;
}

/** Văn bản tội danh "Điều N. Tên" theo bộ luật đang chọn (dùng trong văn bản xuất, lời nhắc AI). */
export function edCite(dieu, fallbackTen = '', id = edition()) {
  const r = edArt(dieu, id);
  if (!r || r.missing) return `Điều ${dieu}${fallbackTen ? `. ${fallbackTen}` : ''}`;
  return `Điều ${r.so}. ${r.ten} (${r.ngan})`;
}

/** Các tội chỉ có ở bộ luật id (không có điều tương ứng trong BLHS 2015) → [{ so, ten, vb, chuongTen, gan (số điều 2015 gần nhất trước đó) }]. */
export function editionOnly(id = edition()) {
  const law = data.get(id);
  if (!law || !map || id === BASE || id === 'blhs-2015-2017') return [];
  const out = [];
  let gan = '';
  for (const a of law.articles) {
    if (!/CÁC TỘI PHẠM/iu.test(a.phan) || a.baiBo) continue;
    const m = mapNumber(map, id, a.so, BASE);
    if (m) {
      gan = m.so;
      continue;
    }
    if (/^Tội\s/i.test(a.ten)) out.push({ so: a.so, ten: a.ten, vb: a.vb, chuongTen: a.chuongTen, chuong: a.chuong, gan });
  }
  return out;
}

export const editionChoices = () => [{ id: 'auto', ngan: 'Theo ngày hành vi', ten: 'Tự chọn bộ luật có hiệu lực tại ngày thực hiện hành vi' }, ...LAW_VERSIONS.map((v) => ({ id: v.id, ngan: v.ngan, ten: `${v.ten} — ${fmtIso(v.tu)} đến ${v.den ? fmtIso(v.den) : 'nay'}` }))];

/** Dùng trong kiểm thử: đặt dữ liệu đã nạp sẵn. */
export function _prime(laws, m) {
  for (const l of laws) data.set(l.id, l);
  map = m;
}
