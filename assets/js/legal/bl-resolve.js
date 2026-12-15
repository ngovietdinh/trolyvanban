// "Điều N" (đánh số theo bộ luật đang chọn) → sách bình luận nên mở. Có sách của bộ luật đó thì mở đúng sách; chưa có thì
// mở bình luận của điều tương ứng trong sách BLHS 2015 và ghi rõ đang đọc bình luận của bộ luật nào.
import { edition, edKeyOf, BASE } from './edition.js';
import { bookFor, bookEdOf } from './binh-luan-store.js';
import { versionById } from './law-versions.js';

/** → { book, so, ed, fallback?: { ed, so, ngan }, missing?: { ed, so, ngan } } */
export function blTarget(so, ed = edition()) {
  const n = String(so).toLowerCase();
  const fam = bookEdOf(ed);
  const own = bookFor(fam);
  if (own) return { book: own, so: n, ed: fam };
  const b15 = bookFor(BASE);
  if (fam === BASE) return { book: b15, so: n, ed: BASE };
  const ngan = versionById(ed)?.ngan || ed;
  const k = edKeyOf(n, ed);
  if (!k || k.includes(':')) return { book: b15, so: null, ed: BASE, missing: { ed, so: n, ngan } };
  return { book: b15, so: k, ed: BASE, fallback: { ed, so: n, ngan } };
}

/** Có bình luận để mở cho "Điều N" không (dùng cho liên kết điều luật trong nội dung). */
export function blHas(so) {
  const t = blTarget(so);
  return !!(t.book && t.so && t.book.articles.some((a) => a.so === t.so));
}
