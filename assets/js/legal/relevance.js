// Điều luật có thực sự liên quan không? — bộ lọc dùng chung cho phân tích trên máy và cho kết quả AI.
// Một điều chỉ được đưa ra khi có CĂN CỨ trong lời khai / tài liệu:
//   1. Tài liệu viện dẫn điều đó, hoặc đó là điều đang xét của hồ sơ; hoặc
//   2. Có câu khớp NHIỀU cụm từ đặc trưng của tội danh / hành vi (cụm càng hiếm trong Bộ luật càng nặng điểm — nên
//      “lập hồ sơ giả” không kéo theo tội gian lận bảo hiểm, “sử dụng lao động dưới 16 tuổi”…); và
//   3. Chủ thể phù hợp (tội về chức vụ phải có người có chức vụ, quyền hạn trong nội dung).
// Điều không đủ căn cứ không được tự thêm vào sơ đồ; hành vi đó ghi “chưa xác định điều luật”.
import { ALL_CRIMES, findCrime } from './engine.js';
import { termsOf, norm } from './terms.js';
import { splitSentences } from '../lib/summarize.js';
import { RECOGNIZER_OF, recognize, explain, JOB_CUE } from './recognizers.js';
// Tội của quân nhân (Chương XXV, Điều 392–414, chủ thể “Quân nhân tại ngũ…”): chỉ xét khi nội dung có bối cảnh quân đội.
const MIL_CUE = /quân nhân|quân đội|bộ đội|sĩ quan|hạ sĩ quan|binh sĩ|chiến sĩ|đơn vị quân|tiểu đội|trung đội|đại đội|tiểu đoàn|trung đoàn|sư đoàn|quân khu|quân chủng|binh chủng|doanh trại|chiến đấu|tù binh|cho địch|quân kỳ|vũ khí quân dụng|tại ngũ|nhập ngũ|xuất ngũ|đào ngũ/iu;
import { LAW_PHRASES } from './law-phrases-generated.js';
import { edHas, edKeyOf } from './edition.js';
import { namePhrases } from './law-phrases.js';
import { findPhrase, rx as rxl } from './lexicon.js';
import { parseAct, actRegex, ILLEGAL_CUE, ACT_LABEL, needsCue, VERB_CLASSES, CLASS_RE } from './verbs.js';

/* ---------------- Cụm định tội rút từ nguyên văn Bộ luật (law-phrases.js) ----------------
 * Điều chưa có bộ nhận diện chi tiết được xét bằng CỤM định tội của chính điều đó (khoản 1 + tên điều), khớp theo cụm có
 * loại trừ cụm vô hại (lexicon.js). Đủ căn cứ khi: có cụm tự đủ (tên điều, cụm dài chỉ điều này dùng) hoặc ≥ 2 cụm đặc
 * trưng khác nhau trong cùng cảnh (3 câu liền nhau). */
const PH = new Map();
// Cụm định tội của các tội chỉ có ở bộ luật đang chọn (khóa "blhs-2026:190"), rút từ nguyên văn bộ luật đó khi đổi bộ luật.
const EXTRA_PH = {};
export function setExtraPhrases(o = {}) {
  for (const k of Object.keys(EXTRA_PH)) delete EXTRA_PH[k];
  Object.assign(EXTRA_PH, o);
  PH.clear();
}
export function lawPhrasesOf(d) {
  const k = String(d);
  if (PH.has(k)) return PH.get(k);
  // Điều chưa có trong gói sinh sẵn (điều mới bổ sung): dùng tên điều làm cụm định danh — tên phải xuất hiện nguyên cụm.
  const src = LAW_PHRASES[k] || EXTRA_PH[k] || namePhrases(findCrime(k)?.ten || '').map((n) => [n, 3, 1]);
  const tenNorm = norm(findCrime(k)?.ten || '');
  const list = src.map(([ph, w, solo, nguon]) => {
    const act = parseAct(ph); // động từ + đối tượng → khớp tương đương ("chỉnh sửa dữ liệu" ≈ "làm giả tài liệu")
    // Khớp tương đương chỉ là căn cứ đặc trưng khi đối tượng của cụm có trong TÊN tội (Điều 341: "tài liệu"); cụm phụ của điều khác
    // ("giả mạo giấy tờ" trong Điều 161 bầu cử) chỉ là căn cứ yếu.
    // … và tên tội cũng phải có động từ cùng nhóm (Điều 255 “tổ chức sử dụng … ma túy” không nhận khớp tương đương của nhóm mua bán).
    const actCore = act ? VERB_CLASSES[act.v].some((v) => tenNorm.includes(v)) && (tenNorm.includes(act.obj) || (act.literal ? tenNorm.includes(act.literal) : false)) : false;
    // Lọc nhanh bằng includes (chữ thường) trước khi chạy biểu thức Unicode (đắt: 2.500 cụm × từng cảnh); biểu thức biên dịch lười.
    const key = ph.toLocaleLowerCase('vi-VN');
    let re = null;
    return {
      ph,
      w,
      solo: !!solo,
      bl: nguon === 'bl',
      key,
      get re() {
        return (re ??= rxl(`(?<![\\p{L}\\p{M}])${ph.replace(/ /g, '\\s+')}(?![\\p{L}\\p{M}])`, 'iu'));
      },
      act,
      actCore,
      actRe: act ? actRegex(act) : null,
    };
  });
  PH.set(k, list);
  return list;
}
const LOW_CACHE = new Map();
const lowerOf = (text) => {
  let v = LOW_CACHE.get(text);
  if (v == null) {
    if (LOW_CACHE.size > 200) LOW_CACHE.clear();
    v = text.toLocaleLowerCase('vi-VN');
    LOW_CACHE.set(text, v);
  }
  return v;
};
const CLASS_CACHE = new Map();
/** Nhóm động từ / đối tượng xuất hiện trong một đoạn (nhớ theo đoạn — cùng cảnh được hỏi cho 320 điều). */
function actClassesIn(text) {
  let r = CLASS_CACHE.get(text);
  if (r) return r;
  r = { v: new Set(), o: new Set() };
  for (const [id, re] of Object.entries(CLASS_RE.v)) if (re.test(text)) r.v.add(id);
  for (const [id, re] of Object.entries(CLASS_RE.o)) if (re.test(text)) r.o.add(id);
  if (CLASS_CACHE.size > 200) CLASS_CACHE.clear();
  CLASS_CACHE.set(text, r);
  return r;
}
/** Căn cứ theo cụm định tội: cảnh tốt nhất { hits: [{ph, w, solo, khop}], score, strong, quote } hoặc null. */
export function phraseEvidence(d, sents) {
  const P = lawPhrasesOf(d);
  if (!P.length || !sents.length) return null;
  let best = null;
  for (let i = 0; i < sents.length; i++) {
    const win = sents.slice(i, i + 3);
    const text = win.map((x) => x.t).join(' ');
    const hits = [];
    const seenAct = new Set();
    const present = actClassesIn(text); // nhóm động từ / đối tượng có trong cảnh → chỉ chạy khớp tương đương khi có cả hai
    const low = lowerOf(text);
    for (const p of P) {
      const m = low.includes(p.key) ? findPhrase(text, p.re) : null;
      if (m) {
        hits.push({ ph: p.ph, w: p.w, solo: p.solo, bl: p.bl, khop: p.bl ? `${m.khop} (theo bình luận)` : m.khop });
        continue;
      }
      if (!p.actRe || !present.v.has(p.act.v) || !(p.act.literal ? true : present.o.has(p.act.o))) continue;
      const key = `${p.act.v}|${p.act.literal || p.act.o}`;
      if (seenAct.has(key)) continue;
      const em = text.match(p.actRe);
      if (!em) continue;
      // Động từ yếu (sửa, điều chỉnh, thay đổi…) chỉ tính khi cảnh có dấu hiệu trái pháp luật.
      if (needsCue(p.act.v, em[0]) && !ILLEGAL_CUE.test(text)) continue;
      seenAct.add(key);
      // Khớp theo động từ: căn cứ phụ (w ≤ 2, không tự đủ), ghi rõ là tương đương để người dùng kiểm tra.
      hits.push({ ph: p.ph, w: p.actCore ? Math.min(2, p.w) : 1, solo: false, bl: p.bl, eq: p.act.v, eqCore: p.actCore, khop: `${em[0].replace(/\s+/g, ' ')} ≈ “${p.ph}” (cùng nhóm hành vi ${ACT_LABEL[p.act.v]})` });
    }
    if (!hits.length) continue;
    const spec = hits.filter((h) => h.w >= 2);
    const score = hits.reduce((n, h) => n + h.w, 0);
    // Hành vi nhóm làm giả / làm sai lệch khớp theo động từ + có dấu hiệu trái pháp luật trong cùng cảnh → đủ để đưa ra xem xét.
    const falsify = hits.some((h) => h.eq === 'lam_gia' && h.eqCore) && ILLEGAL_CUE.test(text);
    const strong = hits.some((h) => h.solo) || spec.length >= 2 || (spec.length >= 1 && hits.length >= 3) || (falsify && spec.length >= 1);
    const quote = win.find((x) => hits.some((h) => (h.eq ? P.find((p) => p.ph === h.ph).actRe.test(x.t) : findPhrase(x.t, P.find((p) => p.ph === h.ph).re))))?.t || win[0].t;
    const cand = { hits, score, strong, quote };
    if (!best || (cand.strong && !best.strong) || (cand.strong === best.strong && cand.score > best.score)) best = cand;
  }
  return best;
}

// Các tội “biến thể” khác tội cơ bản bởi một tình tiết trong tên (vô ý, kích động mạnh, vượt quá phòng vệ…):
// chỉ xét khi nội dung có nhắc tình tiết đó.
const QUALIFIERS = [['vô ý'], ['thi hành công vụ'], ['kích động'], ['phòng vệ', 'bắt giữ'], ['quy tắc nghề nghiệp', 'quy tắc hành chính'], ['con mới đẻ']];
const missingQualifier = (name, textNorm) => QUALIFIERS.some((ws) => ws.some((w) => norm(name).includes(w)) && !ws.some((w) => textNorm.includes(w)));


// Tình huống điển hình → điều thường gặp. Dùng (a) gợi ý ứng viên cho AI, (b) xác nhận điều AI chọn khi cụm từ trong
// danh mục khó khớp từng chữ (“nhận 50 triệu để làm thủ tục” ≠ chữ “hối lộ”). Số điều được kiểm tra với Bộ luật trong phần mềm.
const NUM = '\\d[\\d.,]*\\s*(?:nghìn|ngàn|triệu|tỷ|tỉ|đồng)';
const SEEDS = [
  { d: ['354'], re: new RegExp(`nhận\\b.{0,60}(?:tiền|quà|lợi ích|tài sản|${NUM})|đòi (?:tiền|hối lộ)|hối lộ|lại quả`, 'iu') },
  { d: ['364'], re: new RegExp(`(?:đưa|biếu|tặng)\\b.{0,60}(?:tiền|quà|lợi ích|tài sản|${NUM})|đưa hối lộ|hối lộ`, 'iu') },
  { d: ['365'], re: /môi giới|làm trung gian|trung gian (?:đưa|nhận)/iu },
  { d: ['353'], re: /chi khống|kê khống|khai khống|nâng khống|rút tiền|không nhập quỹ|không hạch toán|chiếm đoạt (?:tiền|tài sản)|tham ô/iu },
  { d: ['355'], re: /lợi dụng chức vụ.{0,50}chiếm đoạt|chiếm đoạt.{0,50}lợi dụng chức vụ/iu },
  { d: ['174'], re: /gian dối|lừa (?:dối|đảo)|thủ đoạn gian/iu },
  { d: ['341'], re: /làm giả (?:con dấu|giấy|tài liệu|chứng từ)|giả (?:con dấu|chữ ký)/iu },
  { d: ['359'], re: /giả mạo|sửa (?:chữa|đổi).{0,30}(?:giấy|chứng từ|hồ sơ|tài liệu)|hợp thức hóa/iu },
  { d: ['222'], re: /đấu thầu|chỉ định thầu|nhà thầu|trúng thầu|hồ sơ dự thầu/iu },
];

// Các điều dễ nhầm nhau: gửi kèm khi ≥ 2 điều trong nhóm cùng là ứng viên, để AI phân biệt đúng.
const CONFUSABLE = [
  { d: ['353', '355', '174', '175'], t: 'Tham ô (353): người có chức vụ chiếm đoạt tài sản MÌNH có trách nhiệm quản lý. Lạm dụng chức vụ chiếm đoạt (355): lợi dụng chức vụ, quyền hạn chiếm đoạt tài sản mình KHÔNG có trách nhiệm quản lý. Lừa đảo (174): dùng thủ đoạn gian dối để người khác giao tài sản. Lạm dụng tín nhiệm (175): nhận tài sản hợp pháp (vay, mượn, thuê, hợp đồng) rồi chiếm đoạt hoặc không trả.' },
  { d: ['354', '364', '365'], t: 'Nhận hối lộ (354): người có chức vụ nhận / sẽ nhận lợi ích để làm hoặc không làm việc vì người đưa. Đưa hối lộ (364): người đưa lợi ích. Môi giới hối lộ (365): người trung gian, không phải người nhận hay đưa.' },
  { d: ['356', '357', '358', '360'], t: 'Lợi dụng chức vụ khi thi hành công vụ (356): làm trái công vụ vì vụ lợi / động cơ cá nhân. Lạm quyền (357): vượt quá quyền hạn làm trái công vụ. Thiếu trách nhiệm (360): vô ý, không làm / làm không đúng nhiệm vụ gây hậu quả nghiêm trọng.' },
  { d: ['341', '359'], t: 'Làm giả con dấu, tài liệu của cơ quan, tổ chức (341): tạo ra giấy tờ giả. Giả mạo trong công tác (359): người có chức vụ sửa chữa, làm sai lệch nội dung giấy tờ vì vụ lợi / động cơ cá nhân.' },
];

let IDX = null;
function index() {
  if (IDX) return IDX;
  const N = ALL_CRIMES.length;
  const df = new Map();
  const dfName = new Map();
  const prof = new Map();
  for (const c of ALL_CRIMES) {
    const nameBi = termsOf(c.ten.replace(/^Tội\s+/i, '')).bi;
    const all = new Set(nameBi);
    c.hanhVi.forEach((h) => termsOf(h.ten).bi.forEach((t) => all.add(t)));
    all.forEach((t) => df.set(t, (df.get(t) || 0) + 1));
    nameBi.forEach((t) => dfName.set(t, (dfName.get(t) || 0) + 1));
    // Vế đầu của tên (trước “hoặc” / “và” / dấu phẩy) là phần định danh tội: “cố ý gây thương tích” trong “… hoặc gây tổn hại sức khỏe…”.
    const head = c.ten.replace(/^Tội\s+/i, '').split(/\s+(?:hoặc|và)\s+|[,;]/)[0];
    prof.set(c.dieu, { ten: c.ten, nameBi, headBi: termsOf(head).bi, nameCore: null, all, thin: c.hanhVi.length <= 1, needJob: /^Người có chức vụ/i.test(c.chuThe || ''), needMil: /^Quân nhân/i.test(c.chuThe || '') });
  }
  // Cụm đặc trưng của tên tội danh: bỏ cụm chung chung xuất hiện ở nhiều tên (“quy định”, “sử dụng”, “tài sản”…).
  prof.forEach((p) => (p.nameCore = new Set([...p.headBi].filter((t) => (dfName.get(t) || 0) < 15))));
  IDX = { prof, idf: (t) => Math.log(N / (df.get(t) || 1)), nidf: (t) => Math.log(N / (dfName.get(t) || 1)) };
  return IDX;
}

const sentencesOf = (text) =>
  splitSentences(String(text || ''))
    .map((t) => t.replace(/\s+/g, ' ').trim())
    .filter((t) => t.length >= 8)
    .map((t) => ({ t, bi: termsOf(t).bi }));

const seedHit = (dieu, text) => SEEDS.some((s) => s.d.includes(String(dieu)) && s.re.test(text));

/**
 * Căn cứ của một điều với nội dung: câu khớp tốt nhất (số cụm đặc trưng, điểm), tên tội danh có xuất hiện không,
 * chủ thể có phù hợp không, và kết luận show (đủ để tự đưa ra) / candidate (đáng để AI xem xét).
 */
export function keywordEvidence(dieu, text, { sentences = null, primary = null, cited = null } = {}) {
  const ix = index();
  const d = String(dieu);
  const p = ix.prof.get(d);
  if (!p) return null;
  const sents = sentences || sentencesOf(text);
  const isCited0 = !!cited?.has(d);
  const isPrimary0 = primary != null && String(primary) === d;
  // Có cụm định tội rút từ Bộ luật → xét theo cụm (chính xác hơn cụm 2 âm tiết thống kê).
  const pe = phraseEvidence(d, sents);
  if (lawPhrasesOf(d).length) {
    const subjectOk = (!p.needJob || JOB_CUE.test(text || '')) && (!p.needMil || MIL_CUE.test(text || ''));
    const seed = seedHit(d, text || '');
    const qualOk = !missingQualifier(p.ten, norm(text || ''));
    const strong = !!pe?.strong;
    const show = isCited0 || isPrimary0 || (subjectOk && qualOk && strong);
    const candidate = show || (!!pe && pe.hits.some((h) => h.w >= 2) && qualOk) || (seed && subjectOk);
    const why = isCited0 ? `Tài liệu viện dẫn Điều ${d}` : isPrimary0 ? 'Điều đang xét của hồ sơ' : pe ? `Khớp cụm định tội của Điều ${d}: ${pe.hits.slice(0, 4).map((h) => `“${h.khop}”`).join(', ')}` : '';
    return { dieu: d, ev: pe ? pe.score * 4 : 0, n: pe?.hits.length || 0, trich: pe?.quote || '', nameHit: !!pe?.hits.some((h) => h.solo), subjectOk, thin: p.thin, seed, isCited: isCited0, isPrimary: isPrimary0, show, candidate, strong, why, khop: pe?.hits.map((h) => h.khop) || [] };
  }
  let best = { ev: 0, n: 0, s: '' };
  const union = new Set();
  for (const s of sents) {
    let ev = 0;
    let n = 0;
    p.all.forEach((t) => {
      if (s.bi.has(t)) {
        ev += ix.idf(t);
        n++;
      }
    });
    if (ev > best.ev) best = { ev, n, s: s.t };
    s.bi.forEach((t) => union.add(t));
  }
  // Tên tội danh “có mặt” trong nội dung: ≥ một nửa cụm đặc trưng của tên xuất hiện (và ít nhất một cụm).
  let hit = 0;
  p.nameCore.forEach((t) => union.has(t) && hit++);
  const nameHit = hit >= 1 && p.nameCore.size > 0 && hit / p.nameCore.size >= 0.4;
  const isCited = !!cited?.has(d);
  const isPrimary = primary != null && String(primary) === d;
  const subjectOk = !p.needJob || JOB_CUE.test(text || '');
  const seed = seedHit(d, text || '');
  const qualOk = !missingQualifier(p.ten, norm(text || ''));
  const strong = (nameHit && best.ev >= 4) || (!p.thin && best.n >= 3 && best.ev >= 12);
  const show = isCited || isPrimary || (subjectOk && qualOk && strong);
  const candidate = show || (nameHit && qualOk) || (seed && subjectOk) || (!p.thin && best.n >= 3 && best.ev >= 8);
  const why = isCited ? `Tài liệu viện dẫn Điều ${d}` : isPrimary ? 'Điều đang xét của hồ sơ' : nameHit ? 'Nội dung nêu đúng tên tội danh' : strong ? `Câu khớp ${best.n} cụm từ đặc trưng của hành vi trong điều này` : '';
  return { dieu: d, ev: Math.round(best.ev * 10) / 10, n: best.n, trich: best.s, nameHit, subjectOk, thin: p.thin, seed, isCited, isPrimary, show, candidate, strong, why, khop: [] };
}

/**
 * Đánh giá một điều với nội dung. Điều có BỘ NHẬN DIỆN (recognizers.js) → xét từng yếu tố cấu thành (đủ yếu tố bắt buộc
 * trong cùng đoạn mới chọn; nêu yếu tố đã có kèm câu trích, yếu tố còn thiếu kèm câu hỏi); điều chưa có → khớp từ khóa
 * (keywordEvidence), độ chắc chắn thấp hơn và ghi rõ. ctxText: ngữ cảnh rộng (toàn bộ lời khai) cho yếu tố chủ thể / giá trị.
 * Trả về { dieu, ten, nguon ('bo-nhan-dien' | 'tu-khoa'), muc ('cao' | 'vua' | 'thap' | 'khong'), show, candidate, ev,
 * yeuTo[], thieu[], trich, why, vs, isCited, isPrimary }.
 */
export function assessCrime(dieu, text, { sentences = null, primary = null, cited = null, ctxText = null, jobNames: extraJob = [] } = {}) {
  const d = String(dieu);
  const crime = findCrime(d);
  if (!crime || !edHas(d)) return null; // tội không có trong bộ luật đang chọn: không đề xuất
  const isCited = !!cited?.has(d);
  const isPrimary = primary != null && String(primary) === d;
  const pinWhy = isCited ? `Tài liệu viện dẫn Điều ${d}` : isPrimary ? 'Điều đang xét của hồ sơ' : '';
  const rec = RECOGNIZER_OF.get(d);
  const base = { dieu: d, ten: crime.ten, isCited, isPrimary, vs: rec?.vs || '' };
  if (rec) {
    const sents = (sentences || sentencesOf(text)).map((x) => ({ t: x.t, src: x.src }));
    const ctx = ctxText != null ? sentencesOf(ctxText).map((x) => ({ t: x.t })) : sents;
    const r = recognize(rec, sents, ctx, extraJob);
    // Bộ nhận diện đã mô tả đúng tình tiết của từng điều → không áp quy tắc “biến thể” (chỉ dành cho điều khớp từ khóa).
    const qualOk = true;
    const ok = !!r?.ok;
    const show = isCited || isPrimary || ok;
    const seed = seedHit(d, text || '');
    // Gần đủ: hành vi đã có nhưng chỉ thiếu CHỦ THỂ (chưa rõ người đó có chức vụ, quyền hạn) hoặc MỤC ĐÍCH nhận / đưa lợi ích → không đưa vào sơ đồ, báo cần làm rõ.
    const reqMissing = (r?.yeuTo || []).filter((y) => y.req && !y.ok);
    const gan = !show && !!r && reqMissing.length === 1 && ['chu-the', 'vi-viec', 'nguoi-nhan'].includes(reqMissing[0].id) && (r.yeuTo || []).some((y) => y.req && y.ok && y.w >= 3);
    return {
      ...base,
      nguon: 'bo-nhan-dien',
      muc: ok ? r.muc : isCited || isPrimary ? 'thap' : gan ? 'gan' : 'khong',
      show,
      candidate: show || gan || (seed && (!rec.el.some((e) => e.job) || JOB_CUE.test(ctxText ?? text ?? ''))),
      ev: ok ? r.diem * 3 : 0,
      yeuTo: r?.yeuTo || [],
      thieu: r?.thieu || [],
      trich: r?.trich || '',
      why: [pinWhy, r ? (qualOk ? explain(r) : 'Thiếu tình tiết đặc thù của tội này') : ''].filter(Boolean).join('; '),
    };
  }
  const e = keywordEvidence(d, text, { sentences, primary, cited });
  const show = !!e?.show;
  return {
    ...base,
    nguon: 'tu-khoa',
    muc: show ? (e.isCited || e.isPrimary ? 'thap' : 'vua') : 'khong',
    show,
    candidate: !!e?.candidate,
    ev: e?.ev || 0,
    yeuTo: show && e.trich ? [{ id: 'tu-khoa', label: 'Cụm định tội của điều luật khớp nội dung', ok: true, quote: e.trich, khop: (e.khop || []).join('”, “'), req: false }] : [],
    thieu: [],
    trich: e?.trich || '',
    why: [pinWhy, e?.why && !pinWhy ? `${e.why} (khớp cụm định tội — chưa có bộ nhận diện yếu tố cấu thành cho điều này, cần kiểm tra kỹ)` : ''].filter(Boolean).join('; '),
    seed: e?.seed,
    n: e?.n,
    nameHit: e?.nameHit,
    thin: e?.thin,
  };
}

/**
 * Chọn điều đưa ra: điều được viện dẫn / đang xét; các điều đủ yếu tố theo bộ nhận diện (cao điểm trước); điều khớp từ
 * khóa chỉ lấy tối đa 2 điều và ≥ 35% điểm của điều cao nhất. Tối đa 5 điều.
 */
export function pickShown(list) {
  const pinned = list.filter((e) => e.isCited || e.isPrimary);
  const rest = list.filter((e) => !e.isCited && !e.isPrimary && e.show);
  const recs = rest.filter((e) => e.nguon === 'bo-nhan-dien').sort((a, b) => b.ev - a.ev);
  const kws = rest.filter((e) => e.nguon === 'tu-khoa').sort((a, b) => b.ev - a.ev);
  // Điều khớp từ khóa cùng nhóm với điều đã có bộ nhận diện (vd. ma túy) chỉ gây nhiễu → bỏ.
  const fam = new Set([...pinned, ...recs].map((e) => findCrime(e.dieu)?.nhom).filter(Boolean));
  const kw = kws.filter((e) => !fam.has(findCrime(e.dieu)?.nhom));
  const topKw = kw[0]?.ev || 0;
  return [...pinned, ...recs, ...kw.filter((e) => e.ev >= 0.35 * topKw).slice(0, recs.length ? 1 : 2)].slice(0, 5);
}

/** Điều đáng đưa cho AI xem xét (ưu tiên: viện dẫn, điều đang xét, đủ căn cứ, rồi theo điểm); tối đa limit. */
export function lawCandidates(text, { primary = null, cited = null, limit = 8 } = {}) {
  const sents = sentencesOf(text);
  const out = [];
  for (const c of ALL_CRIMES) {
    const e = assessCrime(c.dieu, text, { sentences: sents, primary, cited });
    if (e?.candidate) out.push({ ...e, rank: (e.isCited ? 100 : 0) + (e.isPrimary ? 90 : 0) + (e.show ? 50 + (e.muc === 'cao' ? 10 : 0) : 0) + (e.seed ? 8 : 0) + e.ev });
  }
  return out.sort((a, b) => b.rank - a.rank).slice(0, limit);
}

/**
 * Điều AI chọn cho một hành vi có đủ căn cứ không? Cần đoạn trích nguyên văn, và: điều được viện dẫn / đang xét, hoặc
 * đoạn trích khớp ≥ 2 cụm đặc trưng (hoặc tên tội danh, hoặc đúng tình huống điển hình), và chủ thể phù hợp.
 */
export function lawGate(dieu, { trich = '', source = '', primary = null, cited = null } = {}) {
  const d = String(dieu || '').replace(/\D+$/, '').replace(/^Điều\s*/i, '').trim();
  if (!d || !findCrime(d)) return { ok: false, why: 'Điều không có trong Bộ luật của phần mềm', yeuTo: [], thieu: [] };
  if (cited?.has(d) || (primary != null && String(primary) === d)) return { ok: true, why: cited?.has(d) ? `Tài liệu viện dẫn Điều ${d}` : 'Điều đang xét của hồ sơ', yeuTo: [], thieu: [], muc: 'thap', nguon: 'vien-dan' };
  if (!String(trich).trim()) return { ok: false, why: 'Không có đoạn trích nguyên văn làm căn cứ', yeuTo: [], thieu: [] };
  if (RECOGNIZER_OF.has(d)) {
    // Đoạn trích thường chỉ là một phần câu: xét cả câu chứa nó và hai câu liền kề trong nội dung gốc (để thấy chủ thể, mục đích).
    const all = source ? sentencesOf(source) : [];
    const tk = String(trich).normalize('NFC').toLocaleLowerCase('vi-VN').replace(/[^\p{L}\p{N}]+/gu, ' ').trim().slice(0, 60);
    const at = all.findIndex((x) => x.t.normalize('NFC').toLocaleLowerCase('vi-VN').replace(/[^\p{L}\p{N}]+/gu, ' ').trim().includes(tk));
    const scene = at >= 0 ? all.slice(Math.max(0, at - 1), at + 2).map((x) => x.t).join('\n') : trich;
    const a = assessCrime(d, scene, { primary, cited, ctxText: source || trich });
    return { ok: a.show, why: a.why || 'Đoạn trích chưa đủ yếu tố cấu thành', yeuTo: a.yeuTo, thieu: a.thieu, muc: a.muc, nguon: a.nguon, vs: a.vs };
  }
  // Điều chưa có bộ nhận diện: khớp từ khóa (nghiêm hơn — cần tên tội danh hoặc ≥ 3 cụm đặc trưng) + chủ thể.
  const e = keywordEvidence(d, trich, { primary, cited });
  if (/^Người có chức vụ/i.test(findCrime(d).chuThe || '') && !JOB_CUE.test(`${source} ${trich}`)) return { ok: false, why: 'Điều này cần chủ thể là người có chức vụ, quyền hạn — nội dung chưa nêu', yeuTo: [], thieu: [] };
  const lex = e.strong != null && lawPhrasesOf(d).length ? e.strong : (e.nameHit && e.ev >= 4) || (!e.thin && e.n >= 3 && e.ev >= 10);
  if (lex || (e.seed && (!e.thin || e.nameHit))) return { ok: true, why: `${e.why || 'Đoạn trích khớp dấu hiệu của điều này'} (khớp cụm định tội — chưa có bộ nhận diện chi tiết, cần kiểm tra kỹ)`, yeuTo: [{ id: 'tu-khoa', label: 'Cụm định tội của điều luật khớp đoạn trích', ok: true, quote: trich, khop: (e.khop || []).join('”, “'), req: false }], thieu: [], muc: 'thap', nguon: 'tu-khoa' };
  return { ok: false, why: 'Đoạn trích chưa đủ dấu hiệu của điều này', yeuTo: [], thieu: [] };
}

/** Điều được viện dẫn trong văn bản (“Điều 354”, “điểm a khoản 1 Điều 353 BLHS”). */
export function citedArticles(text) {
  const out = new Set();
  // Số điều viện dẫn đọc theo bộ luật đang chọn (vd hồ sơ năm 2016 viện dẫn Điều 194 BLHS 1999 → tội ma túy của kho).
  for (const m of String(text || '').matchAll(/Điều\s+(\d{1,3}[a-zđ]?)\b(?!\s*(?:Luật|Nghị|Thông))/giu)) {
    const k = edKeyOf(m[1]);
    if (k && findCrime(k)) out.add(findCrime(k).dieu);
  }
  return out;
}

/** Danh mục gọn gửi cho AI: số điều, tên, chủ thể, dấu hiệu chính — không kèm danh sách hành vi (tiết kiệm token). */
export function lawCatalog(cands) {
  const cut = (s, n) => {
    const t = String(s || '').replace(/\s+/g, ' ').trim();
    return t.length <= n ? t : `${t.slice(0, n).replace(/\s+\S*$/, '')}…`;
  };
  const lines = cands
    .map((x) => findCrime(x.dieu || x))
    .filter(Boolean)
    .map((c) => {
      const rec = RECOGNIZER_OF.get(c.dieu);
      // Điều có bộ nhận diện: gửi đúng các yếu tố cấu thành (bắt buộc đánh dấu *) để AI áp cùng tiêu chuẩn với máy.
      if (rec) return `Điều ${c.dieu} — ${c.ten.replace(/^Tội\s+/i, '')} | cấu thành: ${rec.el.map((e) => `${e.req ? '*' : ''}${e.label.replace(/\s*\([^)]*\)\s*$/, '')}`).join('; ')}`;
      return `Điều ${c.dieu} — ${c.ten.replace(/^Tội\s+/i, '')} | chủ thể: ${cut(c.chuThe, 70)} | dấu hiệu: ${(c.dauHieu || []).slice(0, 2).map((x) => cut(x, 90)).join('; ')}`;
    });
  return `${lines.join('\n')}${confusableHints(cands)}`;
}

/** Mục “PHÂN BIỆT” cho các điều dễ nhầm (chỉ khi ≥ 2 điều trong nhóm cùng là ứng viên); rỗng nếu không có. */
export function confusableHints(cands) {
  const have = new Set(cands.map((x) => String(x.dieu || x)));
  const hints = CONFUSABLE.filter((g) => g.d.filter((x) => have.has(x)).length >= 2).map((g) => `- ${g.t}`);
  return hints.length ? `\nPHÂN BIỆT CÁC ĐIỀU DỄ NHẦM:\n${hints.join('\n')}` : '';
}
