// Tìm thông minh trong văn bản pháp luật (BLHS các thời kỳ, nghị quyết, công văn, thông tư liên tịch, án lệ, cây hỏi đáp).
// Chạy trên máy, không cần mạng:
//  1. Hiểu cách gõ tắt số điều: "173", "đ173", "điều 134 khoản 2", "k2 đ134", "điểm a khoản 2 điều 134", "134.2.a".
//  2. Hiểu lời nói thường ngày: "ăn trộm" → trộm cắp, "đánh người" → cố ý gây thương tích, "tại ngoại" → bảo lĩnh…
//     Mỗi cách hiểu được ghi ra ("Tìm cả: trộm cắp") để người dùng biết vì sao có kết quả.
//  3. Xếp theo mức liên quan: khớp tên điều > khớp nguyên cụm trong một dòng > đủ từ khóa rải rác > gần đúng.
// Không dấu được; mọi khớp là khớp ĐẦU TỪ (universal-search.js).
import { foldKeep, tokens, matchAt } from '../lib/universal-search.js';

const fold = (s) => foldKeep(s).replace(/\s+/g, ' ').trim();

// Từ hỏi, từ nối: bỏ khi chấm điểm để câu hỏi tự nhiên ("tội trộm cắp bị phạt thế nào") vẫn ra đúng điều.
const STOP = new Set(['toi', 've', 'cua', 'la', 'va', 'cac', 'nhung', 'thi', 'hay', 'hoac', 'gi', 'nao', 'sao', 'nhu', 'the', 'bao', 'nhieu', 'co', 'khong', 'duoc', 'bi', 'phat', 'xu', 'ly', 'neu', 'khi', 'trong', 'cho', 'voi', 'mot', 'nguoi']);

/**
 * Lời thường → thuật ngữ trong văn bản. [các cách nói (không dấu), cụm pháp lý (có dấu, để hiện cho người dùng)].
 * Thêm cụm mới: thêm dòng ở đây và một câu thử ở tests/unit/law-search.test.mjs.
 */
export const EVERYDAY = [
  [['an trom', 'an cap', 'trom', 'chom', 'moc tui', 'cat trom', 'be khoa'], 'trộm cắp tài sản'],
  [['bi lua', 'lua tien', 'lua qua mang', 'gia danh cong an', 'chiem doat tien'], 'lừa đảo chiếm đoạt tài sản'],
  [['vay muon roi bo tron', 'quyt no', 'vay khong tra', 'xu dung tien vay'], 'lạm dụng tín nhiệm chiếm đoạt tài sản'],
  [['danh nguoi', 'danh nhau', 'danh gay', 'hanh hung', 'dam nguoi', 'chem nguoi', 'gay thuong tich', 'danh dap'], 'cố ý gây thương tích'],
  [['giet', 'sat hai', 'an mang', 'lam chet nguoi'], 'giết người'],
  [['giat do', 'giat tui', 'giat tien', 'giat dien thoai', 'cuop giat'], 'cướp giật tài sản'],
  [['cuop', 'an cuop', 'trang tron'], 'cướp tài sản'],
  [['doi no', 'xiet no', 'tong tien', 'ep tien', 'bao ke'], 'cưỡng đoạt tài sản'],
  [['bat coc', 'nhot nguoi', 'giam nguoi', 'giu nguoi'], 'bắt, giữ hoặc giam người trái pháp luật'],
  [['ma tuy', 'thuoc lac', 'hang da', 'heroin', 'ma tuy da', 'buon ma tuy', 'ban ma tuy'], 'chất ma túy'],
  [['hut chich', 'nghien', 'chua chap nguoi hut', 'cho nguoi hut'], 'sử dụng trái phép chất ma túy'],
  [['hoi lo', 'dut lot', 'phong bi', 'an hoi lo', 'chay an'], 'hối lộ'],
  [['tham nhung', 'bien thu', 'rut ruot', 'an chan'], 'tham ô tài sản'],
  [['danh bac', 'ca do', 'lo de', 'danh de', 'danh lo', 'xoc dia', 'bac online'], 'đánh bạc'],
  [['cuong hiep', 'hiep dam'], 'hiếp dâm'],
  [['au dam', 'sam so', 'xam hai tre em', 'xam hai tinh duc'], 'dâm ô'],
  [['say ruou lai xe', 'tai nan giao thong', 'dam xe', 'tong xe', 'tong nguoi', 'gay tai nan', 'lai xe gay chet nguoi'], 'vi phạm quy định về tham gia giao thông đường bộ'],
  [['lam gia giay to', 'giay to gia', 'bang gia', 'lam bang gia', 'con dau gia'], 'làm giả con dấu, tài liệu'],
  [['vay nang lai', 'tin dung den', 'vay nong', 'cho vay lai cao', 'app vay'], 'cho vay lãi nặng'],
  [['chong cong an', 'chong nguoi thi hanh', 'chong lenh'], 'chống người thi hành công vụ'],
  [['ban sung', 'sung tu che', 'sung ngan', 'dao kiem', 'vu khi'], 'vũ khí'],
  [['hang lau', 'buon hang lau', 'cho hang qua bien gioi'], 'buôn lậu'],
  [['tron thue', 'mua ban hoa don', 'hoa don khong'], 'hóa đơn'],
  [['phong toa tai khoan', 'chuyen tien sach', 'rua tien'], 'rửa tiền'],
  [['hack', 'xam nhap may tinh', 'chiem tai khoan', 'lua qua mang xa hoi', 'tai khoan ngan hang'], 'mạng máy tính, mạng viễn thông, phương tiện điện tử'],
  [['chua du 18', 'tre vi thanh nien', 'tre em pham toi', 'duoi 18'], 'người dưới 18 tuổi'],
  [['tien an', 'an tich', 'xoa tien an'], 'án tích'],
  [['an treo', 'tu treo', 'cho huong an treo'], 'án treo'],
  [['giam an', 'giam nhe', 'tinh tiet giam'], 'tình tiết giảm nhẹ'],
  [['tang nang', 'tinh tiet tang'], 'tình tiết tăng nặng'],
  [['tu hinh', 'xu ban'], 'tử hình'],
  [['tu chung than', 'chung than'], 'tù chung thân'],
  [['tu tha', 'tha tu truoc thoi han', 'tha som'], 'tha tù trước thời hạn có điều kiện'],
  [['hoan thi hanh an'], 'hoãn chấp hành hình phạt tù'],
  [['tu thu', 'ra dau thu', 'dau thu'], 'đầu thú'],
  [['tai ngoai', 'bao lanh', 'bao linh'], 'bảo lĩnh'],
  [['bat khan cap', 'bat giu'], 'giữ người trong trường hợp khẩn cấp'],
  [['tam giam', 'nhot'], 'tạm giam'],
  [['tam giu'], 'tạm giữ'],
  [['cam di khoi noi cu tru', 'cam di khoi dia phuong'], 'cấm đi khỏi nơi cư trú'],
  [['giam dinh', 'kham nghiem', 'giam dinh thuong tat', 'dinh gia'], 'trưng cầu giám định'],
  [['lap an', 'khoi to vu an', 'khoi to bi can'], 'khởi tố'],
  [['tin bao', 'to giac', 'trinh bao'], 'tố giác, tin báo về tội phạm'],
  [['tra ho so', 'tra lai ho so'], 'trả hồ sơ để điều tra bổ sung'],
  [['bo tron', 'truy na', 'vang mat'], 'vắng mặt'],
  [['ky so', 'ho so dien tu', 'so hoa'], 'số hóa hồ sơ'],
  [['tre em', 'vi thanh nien', 'nguoi chua thanh nien'], 'người chưa thành niên'],
  [['lan chiem dat', 'dat dai', 'chuyen nhuong dat'], 'đất đai'],
  [['trai giam', 'nha tam giu', 'buong giam'], 'cơ sở giam giữ'],
  [['kien nghi khoi to', 'thanh tra chuyen ho so'], 'kiến nghị khởi tố'],
];
/** Bảng lời thường → dạng dùng để tra (cụm dài trước). */
export const prepEveryday = (list) => list.flatMap(([ways, legal]) => ways.map((w) => ({ w: fold(w), legal, lf: fold(legal) }))).sort((a, b) => b.w.length - a.w.length);
const EVERY = prepEveryday(EVERYDAY);

/** Từ khóa có nghĩa (đã bỏ dấu, bỏ từ hỏi / từ nối). Còn mỗi từ hỏi thì giữ nguyên để không mất ý. */
export function keyTokens(q) {
  const all = tokens(q);
  const kept = all.filter((t) => !STOP.has(t));
  return kept.length ? kept : all;
}

/**
 * Nhận ra cách gõ số điều, khoản, điểm. Trả về { so, khoan, diem } (chữ thường, không dấu: điểm đ → "d") hoặc null.
 * Gõ "01/2026" (số văn bản) không phải số điều.
 */
export function parseRef(q) {
  const f = fold(q).replace(/[,;]/g, ' ').replace(/\s+/g, ' ');
  if (!f || /\d\/\d/.test(f)) return null;
  const SO = '(\\d{1,3}[a-z]?)';
  const D = '(?:dieu|d\\.?)\\s*';
  const K = '(?:khoan|k\\.?)\\s*(\\d{1,2})';
  const P = '(?:diem|p\\.?)\\s*([a-z])';
  let m;
  if ((m = new RegExp(`^(?:${D})?${SO}$`).exec(f))) return { so: m[1], khoan: '', diem: '' };
  if ((m = new RegExp(`^${SO}\\.(\\d{1,2})(?:\\.([a-z]))?$`).exec(f))) return { so: m[1], khoan: m[2], diem: m[3] || '' };
  if ((m = new RegExp(`^(?:${P}\\s*)?${K}\\s*${D}${SO}$`).exec(f))) return { so: m[3], khoan: m[2], diem: m[1] || '' };
  if ((m = new RegExp(`^${D}${SO}\\s*${K}(?:\\s*${P})?$`).exec(f))) return { so: m[1], khoan: m[2], diem: m[3] || '' };
  return null;
}

/** Cách hiểu lời thường trong câu tìm: [{ way, legal }] (cụm dài khớp trước, không chồng nhau). */
export function everydayOf(q, list = EVERY) {
  let f = ` ${tokens(q).join(' ')} `;
  const out = [];
  for (const e of list) {
    const at = f.indexOf(` ${e.w} `);
    if (at < 0) continue;
    if (!out.some((o) => o.legal === e.legal)) out.push({ way: e.w, legal: e.legal, lf: e.lf });
    f = `${f.slice(0, at)} ${'_'.repeat(e.w.length)} ${f.slice(at + e.w.length + 2)}`;
  }
  return out;
}

/**
 * Các biến thể từ khóa để chấm điểm: câu gốc, và câu đã thay lời thường bằng cụm pháp lý.
 * [{ toks, phrase (cụm pháp lý đã bỏ dấu, '' nếu là câu gốc), legal }]
 */
export function variantsOf(q) {
  const base = keyTokens(q);
  const out = [{ toks: base, phrase: '', legal: '' }];
  for (const e of everydayOf(q)) {
    const wayT = e.way.split(' ');
    const rest = base.filter((t) => !wayT.includes(t));
    out.push({ toks: [...new Set([...keyTokens(e.legal), ...rest])], phrase: e.lf, legal: e.legal, rest });
  }
  return out;
}

// Bản đã bỏ dấu của từng điều, tính một lần.
const FOLDED = new WeakMap();
function foldedOf(a) {
  let x = FOLDED.get(a);
  if (!x) {
    const lines = (a.vb || []).map((l) => foldKeep(l));
    x = { name: foldKeep(`${a.ten || ''}`), lines, all: lines.join(' \n ') };
    FOLDED.set(a, x);
  }
  return x;
}
const has = (f, t) => matchAt(f, t).length > 0;
const hasPhrase = (f, p) => !!p && has(f.replace(/\s+/g, ' '), p);

/** Chấm một điều theo một biến thể. Trả về { score, full, line } hoặc null. */
function scoreOne(a, v) {
  const toks = v.toks;
  if (!toks.length) return null;
  const F = foldedOf(a);
  let s = 0;
  let covered = 0;
  for (const t of toks) {
    if (has(F.name, t)) (s += 6), covered++;
    else if (has(F.all, t)) (s += 2), covered++;
  }
  if (!covered) return null;
  const phrase = toks.join(' ');
  if (toks.length > 1 && hasPhrase(F.name, phrase)) s += 20;
  if (v.phrase) {
    if (hasPhrase(F.name, v.phrase)) s += 30;
    else if (hasPhrase(F.all, v.phrase)) s += 10;
    else if (!(v.rest || []).length && covered < toks.length) return null; // lời thường mà không gặp cụm pháp lý: bỏ
  }
  // Dòng tiêu biểu: nhiều từ khóa nhất, ưu tiên dòng có nguyên cụm.
  let line = -1;
  let best = 0;
  F.lines.forEach((l, i) => {
    let n = 0;
    for (const t of toks) if (has(l, t)) n++;
    if (v.phrase && hasPhrase(l, v.phrase)) n += 3;
    if (toks.length > 1 && hasPhrase(l, phrase)) n += 2;
    if (n > best) (best = n), (line = i);
  });
  if (toks.length > 1 && line >= 0 && hasPhrase(F.lines[line], phrase)) s += 10;
  const full = covered === toks.length;
  if (full) s += 15;
  else if (covered / toks.length < 0.5 && !(v.phrase && hasPhrase(F.all, v.phrase))) return null;
  return { score: s, full, line };
}

/**
 * Tìm trong danh sách điều ({ so, ten, vb[] }). Trả về
 * { ref, results: [{ a, score, full, line (chỉ số dòng, -1 nếu khớp tên), via (cụm pháp lý đã dùng, '' nếu câu gốc) }], also: [cụm pháp lý], loose }
 * loose = true khi không điều nào đủ mọi từ khóa (kết quả là gần đúng).
 */
export function searchArticles(articles, q, { limit = 120 } = {}) {
  const ref = parseRef(q);
  if (ref) {
    const a = articles.find((x) => String(x.so).toLowerCase() === ref.so);
    return { ref, results: a ? [{ a, score: 100, full: true, line: lineOfRef(a.vb || [], ref.khoan, ref.diem), via: '' }] : [], total: a ? 1 : 0, also: [], loose: false };
  }
  const vs = variantsOf(q);
  const results = [];
  for (const a of articles) {
    let top = null;
    for (const v of vs) {
      const r = scoreOne(a, v);
      if (r && (!top || r.score > top.score)) top = { ...r, via: v.legal };
    }
    if (top) results.push({ a, ...top });
  }
  results.sort((x, y) => y.score - x.score);
  const anyFull = results.some((r) => r.full);
  const out = anyFull ? results.filter((r) => r.full || r.via) : results;
  return { ref, results: out.slice(0, limit), total: out.length, also: vs.filter((v) => v.legal).map((v) => v.legal), loose: !anyFull && results.length > 0 && !results.some((r) => r.via) };
}

/** Khớp một chuỗi bất kỳ (án lệ, tội danh trong cây…) với câu tìm, có hiểu lời thường. Trả về điểm (0 = không khớp). */
export function scoreText(text, q) {
  const r = scoreOne({ ten: '', vb: [String(text || '')] }, { toks: keyTokens(q), phrase: '' });
  let best = r?.full ? r.score : 0;
  for (const v of variantsOf(q).slice(1)) {
    const x = scoreOne({ ten: '', vb: [String(text || '')] }, v);
    if (x && hasPhrase(foldKeep(text), v.phrase)) best = Math.max(best, x.score);
  }
  return best;
}

/** Từ khóa để tô sáng: từ của câu gốc và của các cụm pháp lý đã dùng. */
export function highlightTokens(q) {
  return [...new Set(variantsOf(q).flatMap((v) => v.toks))].filter((t) => t.length > 1 || /\d/.test(t));
}

/** Tô sáng (không dấu) các từ khóa trong chuỗi; esc là hàm thoát HTML. */
export function markHtml(text, toks, esc) {
  const chars = [...String(text || '')];
  const f = foldKeep(text);
  const hit = new Array(chars.length).fill(false);
  for (const t of toks) for (const i of matchAt(f, t)) for (let k = i; k < i + t.length; k++) hit[k] = true;
  let out = '';
  let open = false;
  chars.forEach((c, i) => {
    if (hit[i] && !open) (out += '<mark>'), (open = true);
    if (!hit[i] && open) (out += '</mark>'), (open = false);
    out += esc(c);
  });
  return open ? `${out}</mark>` : out;
}

/** Vị trí dòng khoản / điểm trong một điều (theo cách đánh số "2." và "a)"). -1 nếu không có. */
export function lineOfRef(vb, khoan, diem) {
  if (!khoan) return -1;
  let k = '';
  let at = -1;
  for (let i = 0; i < vb.length; i++) {
    const f = foldKeep(vb[i]).trim();
    const km = /^(\d{1,2})\s*[.-]\s/.exec(f);
    if (km) k = km[1];
    if (k !== khoan) continue;
    if (!diem) return i;
    if (at < 0) at = i;
    if (new RegExp(`^${diem}\\)\\s`).test(f)) return i;
  }
  return diem ? -1 : at;
}

/** Đọc / ghi câu tìm trên URL hash (#…?q=…) để Back, tải lại giữ đúng kết quả. Không phát sinh chuyển trang. */
export function hashQuery() {
  const h = location.hash;
  const i = h.indexOf('?');
  return i < 0 ? new URLSearchParams() : new URLSearchParams(h.slice(i + 1));
}
export function hashBase() {
  const h = location.hash;
  const i = h.indexOf('?');
  return i < 0 ? h : h.slice(0, i);
}
export function withQuery(hash, q, extra = {}) {
  const p = new URLSearchParams();
  if (q) p.set('q', q);
  for (const [k, v] of Object.entries(extra)) if (v) p.set(k, v);
  const s = p.toString();
  return s ? `${hash}?${s}` : hash;
}
export function setHashQuery(q, extra = {}) {
  history.replaceState(history.state, '', withQuery(hashBase(), q, extra));
}
