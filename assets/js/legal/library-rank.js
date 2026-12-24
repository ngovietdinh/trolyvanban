// Xếp hạng khi tìm trong kho lớn (Thư viện pháp luật: hơn 250 văn bản, gần 20.000 điều). Khác law-search.js (một văn bản):
//  - gõ có dấu thì ưu tiên khớp đúng dấu ("nồng độ cồn" không ra "nông thôn"), gõ không dấu thì khớp bỏ dấu;
//  - câu tìm tách thành các ý; mỗi ý có thể có cách nói khác ("sổ đỏ" → "giấy chứng nhận quyền sử dụng đất");
//  - từ hiếm đáng giá hơn từ thường; các từ đi liền nhau và nằm cùng một dòng, trong tên điều được cộng điểm.
import { foldKeep } from '../lib/universal-search.js';
import { everydayOf, keyTokens, prepEveryday } from './law-search.js';

/** Lời thường của các chuyên ngành → cụm trong văn bản. Thêm dòng ở đây và một câu thử ở tests/unit/library.test.mjs. */
export const LIB_EVERYDAY = prepEveryday([
  [['so do', 'so hong'], 'giấy chứng nhận quyền sử dụng đất'],
  [['tien ao', 'tien ma hoa', 'tien dien tu', 'bitcoin', 'crypto', 'coin'], 'tài sản mã hóa'],
  [['cat tac', 'hut cat', 'trom cat'], 'khai thác cát'],
  [['lam tac', 'pha rung', 'chat pha rung'], 'khai thác rừng'],
  [['san thu', 'ban thu rung', 'dong vat hoang da', 'thu rung'], 'động vật rừng'],
  [['xa trom', 'do trom chat thai', 'xa ban'], 'chất thải'],
  [['hang nhai', 'hang fake', 'hang dom'], 'hàng giả'],
  [['thong thau', 'quan xanh quan do', 'dan xep thau'], 'thông thầu'],
  [['thuoc no'], 'vật liệu nổ'],
  [['lo thong tin', 'lo du lieu', 'ban thong tin ca nhan', 'mua ban du lieu'], 'dữ liệu cá nhân'],
  [['thoi gia', 'lam gia co phieu', 'doi lai'], 'thao túng thị trường chứng khoán'],
  [['xay khong phep', 'xay trai phep', 'xay dung trai phep'], 'giấy phép xây dựng'],
  [['ban than', 'mua ban noi tang', 'ban noi tang', 'ban tang'], 'bộ phận cơ thể người'],
  [['thuc pham ban', 'ngo doc thuc an'], 'an toàn thực phẩm'],
  [['qua tai', 'xe qua tai'], 'trọng tải'],
  [['cong ty ma', 'doanh nghiep ma'], 'thành lập doanh nghiệp'],
  [['vay online', 'cho vay qua app'], 'hoạt động cho vay'],
  [['tron dong bao hiem', 'no bao hiem'], 'trốn đóng bảo hiểm xã hội'],
  [['do tho', 'ban do'], 'đặt cược'],
  [['cam xuat canh'], 'tạm hoãn xuất cảnh'],
  [['ly lich', 'tien an tien su'], 'lý lịch tư pháp'],
  [['tang vat', 'do vat thu giu'], 'vật chứng'],
  [['lo mat'], 'bí mật nhà nước'],
]);

const isWord = (c) => (c >= 'a' && c <= 'z') || (c >= '0' && c <= '9');
/** Vị trí khớp đầu từ của t (đã bỏ dấu) trong f; whole: khớp trọn từ. -1 nếu không có. */
function at(f, t, from = 0, whole = false) {
  for (let i = f.indexOf(t, from); i >= 0; i = f.indexOf(t, i + 1)) if ((i === 0 || !isWord(f[i - 1])) && (!whole || !isWord(f[i + t.length] || ' '))) return i;
  return -1;
}
const hasMark = (s) => /[^\u0000-\u007f]/.test(s);

/** Câu tìm → các ý. { units: [{ alts: [{ f, o, legal }] }], pairs: [cụm hai từ liền nhau], also: [cụm pháp lý] } */
export function parseQuery(q) {
  const low = String(q || '').normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim();
  const f = foldKeep(low);
  const accent = hasMark(low);
  const words = [];
  for (const m of f.matchAll(/[a-z0-9]+(?:[/.-][a-z0-9]+)*/g)) words.push({ f: m[0], o: low.slice(m.index, m.index + m[0].length), at: m.index });
  const units = [];
  const used = new Set();
  const also = [];
  const ev = [...everydayOf(q, LIB_EVERYDAY), ...everydayOf(q)];
  for (const e of ev) {
    const w = e.way.split(' ');
    const i = words.findIndex((_, k) => w.every((x, j) => words[k + j]?.f === x && !used.has(k + j)));
    if (i < 0) continue;
    w.forEach((_, j) => used.add(i + j));
    const o = words.slice(i, i + w.length).map((x) => x.o).join(' ');
    // Cách nói thường trùng luôn cụm pháp lý ("ma túy" → "chất ma túy"): chỉ là một ý, không cần ghi "Hiểu là".
    if (e.lf.includes(e.way) || e.way.includes(e.lf)) {
      units.push({ i, alts: [{ f: e.lf.length < e.way.length ? e.lf : e.way, o: e.lf.length < e.way.length ? '' : o }] });
      continue;
    }
    units.push({ i, alts: [{ f: e.lf, o: e.legal.toLowerCase(), legal: true }, { f: e.way, o }] });
    also.push(e.legal);
  }
  const key = new Set(keyTokens(q));
  words.forEach((w, i) => {
    if (!used.has(i) && (key.has(w.f) || !key.size)) units.push({ i, alts: [{ f: w.f, o: w.o }] });
  });
  units.sort((a, b) => a.i - b.i);
  for (const u of units) for (const x of u.alts) if (!accent && !x.legal) x.o = '';
  const pairs = [];
  for (let i = 0; i + 1 < words.length; i++) pairs.push({ f: `${words[i].f} ${words[i + 1].f}`, o: accent ? `${words[i].o} ${words[i + 1].o}` : '' });
  return { units, pairs, also: [...new Set(also)], accent };
}

/** Khớp x trong văn bản (f: đã bỏ dấu, o: chữ thường có dấu, cùng độ dài). x.o rỗng: chấp nhận bỏ dấu. */
function hit(f, o, x) {
  const whole = x.f.length <= 3 || !!x.o;
  for (let i = at(f, x.f, 0, whole); i >= 0; i = at(f, x.f, i + 1, whole)) if (!x.o || o.startsWith(x.o, i)) return i;
  return -1;
}

/**
 * items: [{ T: "tên điều\ndòng 1\ndòng 2…", f: T đã bỏ dấu, n: độ dài tên, … }].
 * → { results: [{ a, score, line }], total, also, loose }. weight(a): hệ số của văn bản.
 */
export function rank(items, q, { weight = () => 1, max = 2500 } = {}) {
  const Q = parseQuery(q);
  if (!Q.units.length) return { results: [], total: 0, also: [], loose: false };
  const N = items.length || 1;
  // Bước 1: theo từng ý, điều nào có chứa (bỏ dấu) — vừa lọc vừa đếm độ hiếm.
  const cover = new Uint8Array(items.length);
  Q.units.forEach((u) => {
    u.df = 0;
    items.forEach((a, k) => {
      if (u.alts.some((x) => at(a.f, x.f, 0, x.f.length <= 3) >= 0)) {
        cover[k]++;
        u.df++;
      }
    });
    // Luật dùng đúng cách nói đã gõ ("trốn thuế") thì cụm hiểu thêm chỉ là phụ; không dùng ("sổ đỏ") thì cụm pháp lý thay hẳn.
    if (u.alts[0].legal) {
      const way = u.alts[1];
      let n = 0;
      for (const a of items) if (at(a.f, way.f) >= 0 && hit(a.f, a.T.toLowerCase(), way) >= 0 && ++n > 5) break;
      u.alts[0].k = n > 5 ? 0.35 : 1;
    }
    u.w = Math.log(1 + (N - u.df + 0.5) / (u.df + 0.5)) + 0.2;
  });
  const need = Q.units.length;
  let pick = [];
  for (let k = 0; k < items.length; k++) if (cover[k] === need) pick.push(items[k]);
  // Bước 2: gõ có dấu thì giữ các điều khớp đúng dấu; không điều nào đúng dấu mới quay lại cách khớp bỏ dấu.
  const strict = pick.filter((a) => Q.units.every((u) => u.alts.some((x) => hit(a.f, (a.o ||= a.T.toLowerCase()), x) >= 0)));
  let loose = false;
  if (strict.length) pick = strict;
  // Quá ít điều đủ ý thì thêm các điều gần đúng ở dưới (điểm thấp hơn).
  if (strict.length < 5 && (need > 1 || !strict.length) && (!pick.length || Q.accent)) {
    // Không điều nào có đủ ý: lấy các điều phủ được nhiều ý đáng giá nhất.
    if (need < 2) pick = Q.accent && pick.length ? pick : [];
    else {
      loose = !strict.length;
      const all = Q.units.reduce((s, u) => s + u.w, 0);
      const cand = [];
      for (let k = 0; k < items.length; k++) if (cover[k] >= Math.max(1, need - 2)) cand.push(items[k]);
      pick = cand.filter((a) => {
        a.o ||= a.T.toLowerCase();
        return Q.units.reduce((s, u) => s + (u.alts.some((x) => hit(a.f, a.o, x) >= 0) ? u.w : 0), 0) >= all * 0.55;
      });
    }
  }
  const total = pick.length;
  if (pick.length > max) {
    const cheap = (a) => {
      const o = (a.o ||= a.T.toLowerCase());
      let s = 0;
      for (const p of Q.pairs) if (hit(a.f, o, p) >= 0) s += 2;
      const nf = a.f.slice(0, a.n);
      for (const u of Q.units) if (u.alts.some((x) => at(nf, x.f) >= 0)) s += 2 * u.w;
      return s * weight(a);
    };
    pick = pick
      .map((a) => [cheap(a), a])
      .sort((x, y) => y[0] - x[0])
      .slice(0, max)
      .map((x) => x[1]);
  }
  // Bước 3: chấm điểm kỹ.
  const scoreLine = (f, o) => {
    let s = 0;
    let n = 0;
    for (const u of Q.units) {
      let b = 0;
      for (const x of u.alts) if (hit(f, o, x) >= 0) b = Math.max(b, (x.k ?? 1) * (x.f.includes(' ') ? 1.6 : 1));
      if (b) n++;
      s += u.w * b;
    }
    if (n) for (const p of Q.pairs) if (hit(f, o, p) >= 0) s += 1.6;
    return n === need && need > 1 ? s * 1.35 : s;
  };
  const results = pick.map((a) => {
    const o = (a.o ||= a.T.toLowerCase());
    const name = a.n ? scoreLine(a.f.slice(0, a.n), o.slice(0, a.n)) : 0;
    let best = 0;
    let line = -1;
    let rest = 0;
    for (let i = a.n + 1, k = 0; i <= a.f.length && i > 0; k++) {
      let e = a.f.indexOf('\n', i);
      if (e < 0) e = a.f.length;
      const s = scoreLine(a.f.slice(i, e), o.slice(i, e));
      if (s > best) {
        best = s;
        line = k;
      }
      if (s > 0) rest += s;
      i = e + 1;
    }
    a.o = undefined;
    const score = (name * 1.7 + best + Math.min(best, Math.log2(1 + rest / (best || 1)) * 1.2)) * weight(a);
    return { a, score, line };
  });
  results.sort((x, y) => y.score - x.score);
  return { results, total, also: Q.also, loose: loose && results.length > 0 };
}

/** Chuẩn bị một điều để xếp hạng. */
export function prepare(ten, vb, extra = {}) {
  const T = [ten, ...vb.map((l) => l.replace(/\n/g, ' '))].join('\n').normalize('NFC');
  return { ...extra, ten, T, n: ten.normalize('NFC').length, f: foldKeep(T) };
}

/** Tô sáng các từ, cụm khớp câu tìm trong s; esc: hàm thoát HTML. Gõ có dấu thì chỉ tô chữ đúng dấu. */
export function markQuery(s, q, esc) {
  const text = String(s ?? '').normalize('NFC');
  const Q = typeof q === 'string' ? parseQuery(q) : q;
  const f = foldKeep(text);
  const o = text.toLowerCase();
  if (f.length !== text.length || o.length !== text.length) return esc(text);
  const all = [];
  const scan = (x, need) => {
    const whole = x.f.length <= 3 || !!x.o;
    for (let i = at(f, x.f, 0, whole); i >= 0; i = at(f, x.f, i + 1, whole)) if (!need || o.startsWith(need, i)) all.push([i, i + x.f.length]);
  };
  for (const u of Q.units) for (const x of u.alts) scan(x, x.o);
  if (!all.length) for (const u of Q.units) for (const x of u.alts) scan({ f: x.f }, '');
  all.sort((a, b) => a[0] - b[0] || b[1] - a[1]);
  let out = '';
  let pos = 0;
  for (const [a, b] of all) {
    if (a < pos) continue;
    out += `${esc(text.slice(pos, a))}<mark>${esc(text.slice(a, b))}</mark>`;
    pos = b;
  }
  return out + esc(text.slice(pos));
}
