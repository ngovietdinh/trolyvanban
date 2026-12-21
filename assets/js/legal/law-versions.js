// Bộ luật Hình sự các thời kỳ: chọn văn bản áp dụng theo thời điểm thực hiện hành vi, đối chiếu số điều giữa các bộ luật,
// so sánh khung hình phạt để chỉ ra quy định có lợi (Điều 7 BLHS; Nghị quyết số 54/2026/QH16 về thi hành BLHS 2026).
// Nguyên văn các bộ luật: assets/data/luat/<id>.json (dựng bởi scripts/luat/build.mjs); bảng đối chiếu: doi-chieu.json
// (scripts/luat/map.mjs — đối chiếu tự động, mục "kiemTra" cần đối chiếu nguyên văn).
import { parseArticle, penaltyOf, fmtMonths } from './court.js';

/** Các văn bản theo thời gian. Số điều của "blhs-2015-2017" và "blhs-2015" giống nhau (cùng Bộ luật 2015). */
export const LAW_VERSIONS = [
  { id: 'blhs-1985', ngan: 'BLHS 1985', ten: 'Bộ luật Hình sự năm 1985', tu: '1986-01-01', den: '2000-06-30' },
  { id: 'blhs-1999', ngan: 'BLHS 1999', ten: 'Bộ luật Hình sự năm 1999 (sửa đổi, bổ sung năm 2009)', tu: '2000-07-01', den: '2017-12-31' },
  { id: 'blhs-2015-2017', ngan: 'BLHS 2015 (bản 2017)', ten: 'Bộ luật Hình sự năm 2015 (sửa đổi, bổ sung năm 2017)', tu: '2018-01-01', den: '2025-06-30' },
  { id: 'blhs-2015', ngan: 'BLHS 2015 (bản 2025)', ten: 'Bộ luật Hình sự năm 2015 (sửa đổi, bổ sung năm 2017, 2024, 2025)', tu: '2025-07-01', den: '2027-02-28' },
  { id: 'blhs-2026', ngan: 'BLHS 2026', ten: 'Bộ luật Hình sự năm 2026 (số 36/2026/QH16)', tu: '2027-03-01', den: '' },
];
export const BLHS_2026_FROM = '2027-03-01';
export const NQ54_FROM = '2026-12-03';
/** Điều của BLHS 2015 tiếp tục áp dụng cho vụ án đã khởi tố mà đến 01/3/2027 chưa kết thúc (khoản 8 Điều 1 Nghị quyết 54/2026/QH16). */
export const NQ54_K8 = ['189', '192', '193', '194', '195', '198', '200', '206', '211', '217', '220', '225', '226', '235', '285', '286', '287', '288', '289', '290', '291', '302', '306', '313', '317', '320', '389', '390'];

/** Văn bản thi hành, hướng dẫn (đọc ở #bo-luat/vb/<id>). */
export const GUIDE_DOCS = [
  { id: 'nq-54-2026', ngan: 'Nghị quyết 54/2026/QH16', moTa: 'Thi hành Bộ luật Hình sự 2026' },
  { id: 'cv-732-2026', ngan: 'Công văn 732/TANDTC-PC', moTa: 'Áp dụng BLHS 2026, BLTTHS 2026 từ 03/12/2026' },
  { id: 'nq-37-2026', ngan: 'Nghị quyết 37/2026/QH16', moTa: 'Xử lý vi phạm liên quan đến kinh tế vì lợi ích chung' },
];
/** Thông tư liên tịch về phối hợp giữa Cơ quan điều tra và Viện kiểm sát (nguyên văn từ Công báo) — #bo-luat/vks. */
export const VKS_DOCS = [
  { id: 'ttlt-01-2026', ngan: 'TTLT 01/2026/TTLT-VKSNDTC-BCA-BQP', moTa: 'Phối hợp giữa Cơ quan điều tra và Viện kiểm sát khi thực hiện BLTTHS', ky: '2026-01-28', tu: '2026-03-15', soDieu: 39, thayThe: 'TTLT 04/2018' },
  { id: 'ttlt-14-2026', ngan: 'TTLT 14/2026/TTLT-BCA-BQP-VKSNDTC', moTa: 'Nguồn tin, khởi tố, điều tra, truy tố vụ án vi phạm pháp luật về đất đai theo Nghị quyết 29/2026/QH16', ky: '2026-10-08', tu: '2026-10-08', soDieu: 13 },
  { id: 'ttlt-02-2026', ngan: 'TTLT 02/2026/TTLT-BCA-BQP-BTP-VKSNDTC-TANDTC', moTa: 'Trưng cầu, yêu cầu giám định; đánh giá, sử dụng kết luận giám định tư pháp', ky: '2026-05-01', tu: '2026-05-01', soDieu: 23 },
  { id: 'ttlt-04-2026', ngan: 'TTLT 04/2026/TTLT-BCA-BQP-VKSNDTC-TANDTC', moTa: 'Ký số, số hóa hồ sơ vụ án, thông báo văn bản tố tụng điện tử (khoản 5 Điều 131, khoản 3 Điều 132, Điều 141 BLTTHS)', ky: '2026-05-15', tu: '2026-05-15', soDieu: 23 },
  { id: 'ttlt-05-2026', ngan: 'TTLT 05/2026/TTLT-BCA-BQP-VKSNDTC-TANDTC', moTa: 'Phối hợp giữa cơ sở giam giữ với cơ quan tiến hành tố tụng và Viện kiểm sát trong tạm giữ, tạm giam', ky: '2026-06-15', tu: '2026-07-01', soDieu: 17, thayThe: 'TTLT 01/2018' },
  { id: 'ttlt-12-2025', ngan: 'TTLT 12/2025/TTLT-VKSNDTC-TANDTC-BCA-BQP', moTa: 'Phối hợp thực hiện Luật Tư pháp người chưa thành niên: xử lý chuyển hướng, thời hạn, tách vụ án', ky: '2025-12-18', tu: '2026-01-01', soDieu: 12 },
  { id: 'ttlt-05-2025', ngan: 'TTLT 05/2025/TTLT-BCA-BQP-VKSNDTC-TANDTC', moTa: 'Điều tra, truy tố, xét xử vắng mặt bị can, bị cáo', ky: '2025-07-01', tu: '2025-07-01', soDieu: 10 },
  { id: 'ttlt-01-2025', ngan: 'TTLT 01/2025/TTLT-KTNN-VKSNDTC-BCA-BQP', moTa: 'Chuyển thông tin, kiến nghị khởi tố vụ việc có dấu hiệu tội phạm phát hiện qua kiểm toán', ky: '2025-01-20', tu: '2025-03-06', soDieu: 9 },
];
/** Công văn 732/TANDTC-PC (03/12/2026): áp dụng từ ngày công bố BLHS 2026. */
export const CV732_FROM = '2026-12-03';
/** 05 tội BLHS 2026 bỏ hình phạt tử hình (số điều BLHS 2026; mục I.1 Công văn 732). */
export const DEATH_REMOVED_2026 = ['95', '124', '237', '410', '411'];
/** Tội danh BLHS 2015 bị BLHS 2026 bãi bỏ (mục I.3.a Công văn 732). */
export const ABOLISHED_2015 = ['183', '361', '362'];
/** Nghị quyết 37/2026/QH16: thực hiện từ 01/9/2026 trong 03 năm. */
export const NQ37_FROM = '2026-09-01';
export const NQ37_TO = '2029-08-31';
const NQ37_SCOPE = (n) => (n >= 188 && n <= 234) || (n >= 360 && n <= 366); // Chương XVIII (kinh tế), tội chức vụ không phải tham nhũng
const CORRUPTION_2015 = (n) => n >= 353 && n <= 359; // Mục 1 Chương XXIII — các tội phạm tham nhũng
export const versionById = (id) => LAW_VERSIONS.find((v) => v.id === id) || null;
const fam = (id) => (String(id).startsWith('blhs-2015') ? '2015' : String(id).slice(5));
const ORDER = ['1985', '1999', '2015', '2026'];
const TABLE = {
  '2015>2026': 'blhs-2015>blhs-2026',
  '2026>2015': 'blhs-2026>blhs-2015',
  '2015>1999': 'blhs-2015-2017>blhs-1999',
  '1999>2015': 'blhs-1999>blhs-2015-2017',
  '1999>1985': 'blhs-1999>blhs-1985',
  '1985>1999': 'blhs-1985>blhs-1999',
};

/** "2016-05-12" | "12/05/2016" | Date → "YYYY-MM-DD" (hoặc ''). */
export function isoDate(v) {
  if (!v) return '';
  if (v instanceof Date) return Number.isNaN(+v) ? '' : `${v.getFullYear()}-${String(v.getMonth() + 1).padStart(2, '0')}-${String(v.getDate()).padStart(2, '0')}`;
  const s = String(v).trim();
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s);
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(s);
  if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  return '';
}
export const fmtIso = (iso) => (iso ? iso.split('-').reverse().join('/') : '');
const todayIso = () => isoDate(new Date());

/** Văn bản có hiệu lực tại ngày thực hiện hành vi (null: trước 01/01/1986 hoặc ngày không hợp lệ). */
export function versionAt(date) {
  const d = isoDate(date);
  if (!d) return null;
  return LAW_VERSIONS.find((v) => d >= v.tu && (!v.den || d <= v.den)) || null;
}

/* ---------------- Nạp dữ liệu ---------------- */
let loader = (path) =>
  fetch(path).then((r) => {
    if (!r.ok) throw new Error(`Không tải được ${path} (${r.status})`);
    return r.json();
  });
/** Thay cách nạp tệp (kiểm thử Node đọc thẳng từ đĩa). */
export const setLawLoader = (fn) => {
  loader = fn;
  cache.clear();
};
const cache = new Map();
const once = (key, path) => {
  if (!cache.has(key))
    cache.set(
      key,
      loader(path).catch((e) => {
        cache.delete(key);
        throw e;
      }),
    );
  return cache.get(key);
};
export const loadVersion = (id) => once(id, `assets/data/luat/${id}.json`);
export const loadMap = () => once('doi-chieu', 'assets/data/luat/doi-chieu.json');
export const loadNq54 = () => once('nq-54-2026', 'assets/data/luat/nq-54-2026.json');
export const loadGuide = (id) => once(id, `assets/data/luat/${id}.json`);
/** Mục Phụ lục I / II Công văn 732 có điều BLHS 2026 `so` → [{ pl: 'I'|'II', ...mục }]. */
export async function cv732Items(so2026) {
  const cv = await loadGuide('cv-732-2026');
  const out = [];
  (cv.phuLuc || []).forEach((p, i) => {
    for (const it of p.items) if (it.dieu.includes(String(so2026))) out.push({ pl: i ? 'II' : 'I', ...it });
  });
  return out;
}

/* ---------------- Đối chiếu số điều ---------------- */
/**
 * Điều tương ứng của điều `so` (văn bản fromId) trong văn bản toId, qua bảng đối chiếu từng cặp liền kề (1985 ↔ 1999 ↔ 2015 ↔ 2026).
 * → { so, diem (0–1), kiemTra, gop } hoặc null khi không tìm thấy.
 */
export function mapNumber(map, fromId, so, toId) {
  const a = fam(fromId);
  const b = fam(toId);
  if (a === b) return { so: String(so), diem: 1, kiemTra: false, gop: false };
  let i = ORDER.indexOf(a);
  const j = ORDER.indexOf(b);
  if (i < 0 || j < 0) return null;
  const step = j > i ? 1 : -1;
  let cur = { so: String(so), diem: 1, kiemTra: false, gop: false };
  while (i !== j) {
    const t = map?.bang?.[TABLE[`${ORDER[i]}>${ORDER[i + step]}`]];
    const r = t?.[cur.so];
    if (!r) return null;
    cur = { so: r.so, diem: Math.min(cur.diem, r.diem), kiemTra: cur.kiemTra || !!r.kiemTra, gop: cur.gop || !!r.gop };
    i += step;
  }
  return cur;
}

/* ---------------- Khung hình phạt ---------------- */
// Bộ luật 1985, 1999 ghi thời hạn bằng chữ ("mười hai năm", "hai mươi năm", "sáu tháng") — đổi ra số để so khung hình phạt.
const ONES = { một: 1, mốt: 1, hai: 2, ba: 3, bốn: 4, tư: 4, năm: 5, lăm: 5, sáu: 6, bảy: 7, bẩy: 7, tám: 8, chín: 9 };
const ONE = 'một|mốt|hai|ba|bốn|tư|năm|lăm|sáu|bảy|bẩy|tám|chín';
const NUM_WORDS = new RegExp(`(?<![\\p{L}])((?:(?:hai|ba|bốn|năm|sáu|bảy|bẩy|tám|chín)\\s+mươi(?:\\s+(?:${ONE}))?)|(?:mười(?:\\s+(?:${ONE}))?)|(?:${ONE}))\\s+(năm|tháng)(?![\\p{L}])`, 'giu');
export function wordsToNumbers(text) {
  return String(text).replace(NUM_WORDS, (_, num, unit) => {
    const w = num.toLocaleLowerCase('vi-VN').split(/\s+/);
    let n = 0;
    if (w[0] === 'mười') n = 10 + (w[1] ? ONES[w[1]] : 0);
    else if (w[1] === 'mươi') n = ONES[w[0]] * 10 + (w[2] ? ONES[w[2]] : 0);
    else n = ONES[w[0]];
    return `${String(n).padStart(2, '0')} ${unit}`;
  });
}
// Bộ luật 1985 đánh số khoản "1- …" thay cho "1. …".
const normLines = (vb = []) => vb.map((l) => wordsToNumbers(String(l).replace(/^(\d{1,2})\s*-\s+/, '$1. ')));
// Mức nặng của một khung: tử hình > chung thân > mức tù tối đa; cùng mức tối đa thì mức tối thiểu cao hơn là nặng hơn.
const weight = (p) => (p.tuHinh ? 1e5 : 0) + (p.chungThan ? 9e4 : 0) + (p.tuMax || 0) * 10 + (p.tuMin || 0) * 0.05 + (p.caiTaoMax ? p.caiTaoMax / 10 : 0) + (p.phatTien ? 0.5 : 0);
const hasPenalty = (p) => !!(p.tuMax || p.chungThan || p.tuHinh || p.caiTaoMax || p.phatTien);

/** Khung hình phạt của một điều (cá nhân): { frames: [{ k, p }], k1, max } — bỏ khoản hình phạt bổ sung và khoản dành cho pháp nhân. */
export function frameSummary(article) {
  if (!article) return null;
  const frames = parseArticle(normLines(article.vb))
    .filter((k) => !/^Pháp nhân/iu.test(k.text) && !/^Người phạm tội còn (?:có thể )?bị/iu.test(k.text))
    .map((k) => ({ k: k.k, p: penaltyOf(k.text.split('\n')[0]) }))
    .filter((f) => hasPenalty(f.p));
  if (!frames.length) return { frames, k1: null, max: null };
  const max = frames.reduce((a, b) => (weight(b.p) > weight(a.p) ? b : a));
  return { frames, k1: frames[0], max };
}

/** Mô tả ngắn một khung: "phạt tù từ 02 năm đến 07 năm", "tù chung thân hoặc tử hình". */
export function penaltyText(p) {
  if (!p) return '—';
  const parts = [];
  if (p.tuMax) parts.push(p.tuMin === p.tuMax ? `tù ${fmtMonths(p.tuMax)}` : p.tuMin ? `tù ${fmtMonths(p.tuMin)} – ${fmtMonths(p.tuMax)}` : `tù đến ${fmtMonths(p.tuMax)}`);
  if (p.chungThan) parts.push('tù chung thân');
  if (p.tuHinh) parts.push('tử hình');
  if (!parts.length && p.caiTaoMax) parts.push(`cải tạo không giam giữ đến ${fmtMonths(p.caiTaoMax)}`);
  if (!parts.length && p.phatTien) parts.push('phạt tiền');
  return parts.join(', ');
}

/** So sánh mức nghiêm khắc hai điều: < 0 nếu B nhẹ hơn A, > 0 nếu B nặng hơn, 0 nếu như nhau / không so được. */
export function compareSeverity(a, b) {
  const A = frameSummary(a);
  const B = frameSummary(b);
  if (!A?.max || !B?.max) return { diff: 0, A, B, known: false };
  const dMax = weight(B.max.p) - weight(A.max.p);
  const dK1 = weight(B.k1.p) - weight(A.k1.p);
  return { diff: dMax || dK1, dMax, dK1, A, B, known: true };
}

/* ---------------- Áp dụng theo thời điểm ---------------- */
/**
 * Điều luật áp dụng cho hành vi thực hiện ngày `date`, xuất phát từ điều `so` của văn bản fromId (mặc định số điều BLHS 2015).
 * → { version, law, article, so, map, notes: [{ level: 'dung'|'goi'|'canh'|'thieu', text, alt? }] }
 */
export async function lawAt(so, date, { fromId = 'blhs-2015' } = {}) {
  const iso = isoDate(date);
  const v = versionAt(iso);
  const notes = [];
  if (!iso) return { version: null, notes: [{ level: 'thieu', text: 'Chưa nhập thời điểm thực hiện hành vi — chưa xác định được bộ luật áp dụng.' }] };
  if (!v) return { version: null, notes: [{ level: 'thieu', text: `Ngày ${fmtIso(iso)} trước ngày Bộ luật Hình sự 1985 có hiệu lực (01/01/1986) — phần mềm chưa có văn bản áp dụng cho thời điểm này.` }] };
  const map = await loadMap();
  let id = v.id;
  let law = await loadVersion(id);
  let m = mapNumber(map, fromId, so, id);
  let art = m ? law.articles.find((a) => a.so === m.so) : null;
  // Bản 2015 hiện hành thiếu điều (cả chương bị bãi bỏ sau ngày thực hiện hành vi) → nguyên văn trước khi bãi bỏ.
  if (id === 'blhs-2015' && !art && fam(fromId) === '2015') {
    const old = await loadVersion('blhs-2015-2017');
    const oa = old.articles.find((a) => a.so === String(so));
    const rep = (law.baiBo || []).find((b) => b.chuong === oa?.chuong);
    if (oa && rep && iso < rep.tu) {
      id = 'blhs-2015-2017';
      law = old;
      art = oa;
      m = { so: oa.so, diem: 1, kiemTra: false, gop: false };
      notes.push({ level: 'goi', text: `Điều ${oa.so} thuộc Chương ${rep.chuong}, bị bãi bỏ bởi ${rep.luat} từ ${fmtIso(rep.tu)} — hành vi trước ngày đó áp dụng nguyên văn trước khi bãi bỏ.` });
    } else if (oa && rep) {
      notes.push({ level: 'canh', text: `Điều ${oa.so} thuộc Chương ${rep.chuong} đã bị bãi bỏ bởi ${rep.luat} từ ${fmtIso(rep.tu)} — áp dụng quy định của văn bản thay thế.` });
    }
  }
  const version = versionById(id);
  notes.unshift({ level: 'dung', text: `Hành vi thực hiện ngày ${fmtIso(iso)}: áp dụng ${version.ten}${art ? ` — Điều ${art.so}. ${art.ten}` : ''}.` });
  if (art) {
    for (const sd of art.suaDoi || []) {
      if (sd.tu > iso) notes.push({ level: 'canh', text: `Điều này có nội dung sửa đổi, bổ sung bởi ${sd.luat} (hiệu lực ${fmtIso(sd.tu)}), sau ngày thực hiện hành vi — phần sửa đổi chỉ được áp dụng nếu có lợi cho người phạm tội (Điều 7).${id === 'blhs-2015' ? ' Nội dung trước sửa đổi: xem BLHS 2015 (bản 2017).' : id === 'blhs-1999' ? ' Dữ liệu là bản đã sửa đổi năm 2009 — đối chiếu nguyên văn năm 1999.' : ''}`, alt: id === 'blhs-2015' ? { id: 'blhs-2015-2017', so: art.so } : null });
    }
    if (m?.kiemTra) notes.push({ level: 'canh', text: `Số điều tương ứng được đối chiếu tự động (theo tên điều và khoản 1, độ khớp ${Math.round((m.diem || 0) * 100)}%)${m.gop ? '; bộ luật cũ gộp nhiều tội vào một điều' : ''} — kiểm tra nguyên văn trước khi trích dẫn.` });
    if (id === 'blhs-1985') notes.push({ level: 'goi', text: 'Dữ liệu Bộ luật 1985 là nguyên văn bản ban hành; các lần sửa đổi năm 1989, 1991, 1992, 1997 chưa được hợp nhất — điều bị sửa đổi cần đối chiếu văn bản sửa đổi.' });
  } else if (id === 'blhs-2026' && fam(fromId) === '2015' && ABOLISHED_2015.includes(String(so))) {
    notes.push({ level: 'canh', text: `BLHS 2026 đã bãi bỏ tội danh tại Điều ${so} BLHS 2015 (mục I.3.a Công văn 732/TANDTC-PC) — hành vi thực hiện từ 01/3/2027 không phải là tội phạm.` });
  } else {
    notes.push({ level: 'thieu', text: `Không tìm thấy điều tương ứng với Điều ${so} (${versionById(fromId)?.ngan || fromId}) trong ${v.ngan} — hành vi có thể chưa được quy định là tội phạm tại thời điểm đó hoặc nằm ở điều khác; tra mục lục ${v.ngan}.` });
  }
  return { version, law, article: art || null, so: art?.so || null, map: m, notes };
}

/**
 * Ghi chú quy định có lợi (Điều 7; Nghị quyết 54/2026/QH16) khi giải quyết vụ án tại ngày `xetXu` (mặc định hôm nay):
 * so khung hình phạt của điều áp dụng với điều tương ứng của các văn bản có hiệu lực sau đó.
 * → { applied (kết quả lawAt), compare: [{ version, article, so, cmp, text }], notes: [{ level, text }] }
 */
export async function favorableNotes(so, date, { fromId = 'blhs-2015', xetXu = '' } = {}) {
  const iso = isoDate(date);
  const ref = isoDate(xetXu) || todayIso();
  const applied = await lawAt(so, iso, { fromId });
  const out = { applied, compare: [], notes: [] };
  if (!applied.article) return out;
  const map = await loadMap();
  const so15 = fam(applied.version.id) === '2015' ? applied.article.so : mapNumber(map, applied.version.id, applied.article.so, 'blhs-2015')?.so || '';
  const n15 = parseInt(so15, 10) || 0;
  const pre2026 = fam(applied.version.id) !== '2026';
  // Công văn 732: tội danh bị BLHS 2026 bãi bỏ — không xử lý hình sự kể từ 03/12/2026.
  if (pre2026 && ABOLISHED_2015.includes(so15) && ref >= CV732_FROM) {
    out.notes.push({ level: 'canh', text: `BLHS 2026 bãi bỏ tội danh này (Điều ${so15} BLHS 2015): kể từ 03/12/2026 không xử lý về hình sự; Tòa án đã thụ lý, đang xét xử thì đình chỉ vụ án hoặc đình chỉ vụ án đối với bị can, bị cáo; người đang chấp hành hình phạt được xem xét miễn chấp hành phần còn lại hoặc toàn bộ; đã chấp hành xong thì coi như không có án tích (điểm c, d khoản 11 Điều 1 Nghị quyết 54/2026/QH16; mục I.3.a, I.5, I.6 Công văn 732/TANDTC-PC).` });
  }
  // Nghị quyết 37/2026/QH16 — vi phạm liên quan đến kinh tế vì lợi ích chung.
  if (pre2026 || applied.version.id === 'blhs-2026') {
    if (ref >= NQ37_FROM && ref <= NQ37_TO && NQ37_SCOPE(n15)) out.notes.push({ level: 'goi', text: 'Vi phạm liên quan đến kinh tế nhà nước, kinh tế tư nhân, ứng dụng khoa học, công nghệ, đổi mới sáng tạo, chuyển đổi số: nếu vì lợi ích chung và không tham nhũng thì xem xét Nghị quyết 37/2026/QH16 — không truy cứu khi đủ 5 điều kiện (hoạt động đã hoàn thành, mang lại hiệu quả kinh tế - xã hội; không còn khiếu nại, tố cáo; đã khắc phục toàn bộ thiệt hại — Điều 5); tạm hoãn truy cứu tối đa 02 năm để khắc phục hậu quả (Điều 7, 9); đã có bản án thì hoãn, tạm đình chỉ, miễn, giảm chấp hành hình phạt (Điều 10). Không dùng để xem xét lại bản án đã có hiệu lực (khoản 5 Điều 3); vi phạm về đất đai áp dụng Nghị quyết 29/2026/QH16.' });
    else if (ref >= NQ37_FROM && ref <= NQ37_TO && CORRUPTION_2015(n15)) out.notes.push({ level: 'goi', text: 'Tội phạm tham nhũng (Mục 1 Chương XXIII BLHS 2015): không thuộc cơ chế đặc thù của Nghị quyết 37/2026/QH16 — nghị quyết chỉ áp dụng khi “không tham nhũng” (khoản 1 Điều 4, Điều 5).' });
  }
  const idx = LAW_VERSIONS.findIndex((v) => v.id === applied.version.id);
  // Mỗi bộ luật về sau lấy một bản: bản mới nhất đã có hiệu lực tại ngày giải quyết (2015: bản 2017 hoặc bản 2025).
  const later = LAW_VERSIONS.slice(idx + 1).filter((v) => {
    if (fam(v.id) === fam(applied.version.id)) return false;
    const same = LAW_VERSIONS.filter((x) => fam(x.id) === fam(v.id) && x.tu <= ref);
    return same.length ? same[same.length - 1].id === v.id : v === LAW_VERSIONS.filter((x) => fam(x.id) === fam(v.id))[0];
  });
  for (const v of later) {
    const pending = v.tu > ref; // chưa có hiệu lực tại ngày giải quyết
    const is2026 = v.id === 'blhs-2026';
    if (pending && !(is2026 && ref >= NQ54_FROM)) continue;
    const m = mapNumber(map, applied.version.id, applied.article.so, v.id);
    const law = await loadVersion(v.id);
    const art = m ? law.articles.find((a) => a.so === m.so) : null;
    if (!art) {
      out.compare.push({ version: v, article: null, so: null, cmp: null, text: `${v.ngan}: không tìm thấy điều tương ứng bằng đối chiếu tự động.` });
      if (is2026 && fam(applied.version.id) === '2015' && applied.article.so === '113') {
        out.notes.push({ level: 'canh', text: 'BLHS 2026 không quy định tội khủng bố nhằm chống chính quyền nhân dân: vụ án đang điều tra, truy tố, xét xử tiếp tục áp dụng Điều 113 BLHS 2015; đã có bản án thì không được căn cứ vào đó để kháng cáo, kháng nghị theo hướng không phạm tội; hành vi xảy ra trước 01/3/2027 mà sau đó mới bị phát hiện thì áp dụng tội danh tương ứng của BLHS 2026 (khoản 7 Điều 1 Nghị quyết 54/2026/QH16).' });
        continue;
      }
      if (is2026 && ABOLISHED_2015.includes(so15)) continue; // đã ghi chú theo Công văn 732 ở trên
      if (is2026) out.notes.push({ level: 'canh', text: `Chưa tìm thấy điều tương ứng trong BLHS 2026 — nếu BLHS 2026 không còn quy định hành vi này là tội phạm thì không xử lý hình sự (điểm c khoản 11 Điều 1 Nghị quyết 54/2026/QH16, áp dụng từ ngày công bố Bộ luật). Tra mục lục BLHS 2026 để chắc chắn.` });
      continue;
    }
    const cmp = compareSeverity(applied.article, art);
    const label = `${v.ngan} Điều ${art.so}`;
    const desc = cmp.known ? `khung cao nhất ${penaltyText(cmp.B.max.p)} (so với ${penaltyText(cmp.A.max.p)}); khoản 1 ${penaltyText(cmp.B.k1.p)} (so với ${penaltyText(cmp.A.k1.p)})` : 'chưa so sánh được khung hình phạt tự động';
    const verdict = !cmp.known ? '' : cmp.diff < 0 ? ' → nhẹ hơn' : cmp.diff > 0 ? ' → nặng hơn' : ' → khung hình phạt như nhau';
    out.compare.push({ version: v, article: art, so: art.so, map: m, cmp, pending, text: `${label}: ${desc}${verdict}.` });
    if (is2026) {
      // Danh sách chính thức (mục I.1 Công văn 732) — không suy từ so sánh khung.
      if (DEATH_REMOVED_2026.includes(art.so) && ref >= CV732_FROM && cmp.A?.frames?.some((f) => f.p.tuHinh)) out.notes.push({ level: 'canh', text: `BLHS 2026 bỏ hình phạt tử hình đối với tội này (Điều ${art.so} BLHS 2026): kể từ 03/12/2026 không áp dụng hình phạt tử hình khi xét xử; án tử hình đã tuyên trước ngày đó mà chưa thi hành thì không thi hành, Tòa án lập danh sách để Chánh án TANDTC chuyển thành tù chung thân (điểm a, b khoản 11 Điều 1 Nghị quyết 54/2026/QH16; mục I.1, I.2 Công văn 732/TANDTC-PC; Nghị quyết 03/2025/NQ-HĐTP).` });
      if (iso < BLHS_2026_FROM && ref >= CV732_FROM) {
        for (const it of await cv732Items(art.so).catch(() => [])) {
          const trich = it.trich.join(' ').replace(/\s+/g, ' ');
          out.notes.push(
            it.pl === 'II'
              ? { level: 'canh', text: `Phụ lục II Công văn 732/TANDTC-PC (mục ${it.stt}): BLHS 2026 thay đổi yếu tố cấu thành — ${it.dan}: ${trich.length > 420 ? `${trich.slice(0, 420)}…` : trich} Nếu theo quy định mới hành vi không còn cấu thành tội phạm thì không xử lý hình sự kể từ 03/12/2026 (mục I.3.c, I.4, I.5 Công văn 732).`, cv: it }
              : { level: 'canh', text: `Phụ lục I Công văn 732/TANDTC-PC: BLHS 2026 bổ sung trường hợp loại trừ trách nhiệm hình sự — ${it.ten} (${it.dan}) — áp dụng ngay từ 03/12/2026 (mục I.3.b).`, cv: it },
          );
        }
      }
      if (iso < BLHS_2026_FROM) {
        if (cmp.known && cmp.diff < 0) out.notes.push({ level: 'canh', text: `BLHS 2026 (Điều ${art.so}) có khung hình phạt nhẹ hơn: quy định có lợi được áp dụng cho hành vi trước 01/3/2027 mà sau đó mới bị phát hiện hoặc đang giải quyết (khoản 2, 6 Điều 1 Nghị quyết 54/2026/QH16).${pending ? ' Riêng quy định này áp dụng kể từ 01/3/2027 — trước đó chỉ áp dụng các trường hợp tại mục I.1–I.4 Công văn 732/TANDTC-PC (mục I.7).' : ''}` });
        else if (cmp.known && cmp.diff > 0) out.notes.push({ level: 'goi', text: `BLHS 2026 (Điều ${art.so}) nặng hơn — không áp dụng cho hành vi trước 01/3/2027; tiếp tục áp dụng văn bản trước đó (khoản 3, 6 Điều 1 Nghị quyết 54/2026/QH16).` });
      }
    } else if (cmp.known && cmp.diff < 0) {
      out.notes.push({ level: 'canh', text: `${label} có khung hình phạt nhẹ hơn điều đang áp dụng — quy định có lợi được áp dụng hồi tố (khoản 3 Điều 7 BLHS); đối chiếu cả định lượng, tình tiết định khung trước khi kết luận.` });
    }
  }
  if (fam(applied.version.id) === '2015' && iso < BLHS_2026_FROM && NQ54_K8.includes(applied.article.so)) {
    out.notes.push({ level: 'goi', text: `Điều ${applied.article.so} BLHS 2015 thuộc khoản 8 Điều 1 Nghị quyết 54/2026/QH16: vụ án đã khởi tố mà đến 01/3/2027 chưa kết thúc thì tiếp tục áp dụng BLHS 2015; hành vi trước 01/3/2027 nhưng sau đó mới bị phát hiện thì áp dụng BLHS 2026, trừ khi BLHS 2015 có lợi hơn.` });
  }
  if (applied.version.id !== 'blhs-2026' && iso < BLHS_2026_FROM && ref >= BLHS_2026_FROM) out.notes.push({ level: 'goi', text: 'Hành vi trước 01/3/2027, giải quyết sau ngày đó: áp dụng văn bản có hiệu lực khi thực hiện hành vi; quy định của BLHS 2026 có lợi thì áp dụng BLHS 2026 (khoản 6 Điều 1 Nghị quyết 54/2026/QH16). Hành vi liên tục, kéo dài qua 01/3/2027 thì áp dụng BLHS 2026, trừ quy định không có lợi (khoản 4).' });
  if (out.compare.length) out.notes.push({ level: 'goi', text: 'So sánh tự động chỉ dựa vào khung hình phạt (khoản 1 và khung cao nhất). Quy định có lợi còn gồm định lượng truy cứu, tình tiết định khung, miễn, giảm — đối chiếu nguyên văn trước khi kết luận.' });
  return out;
}
