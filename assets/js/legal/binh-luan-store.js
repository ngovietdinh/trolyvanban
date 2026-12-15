// Lưu sách Bình luận khoa học BLHS trên máy này (IndexedDB) — nạp một lần, dùng chung cho mọi tài khoản trên máy; mỗi bộ
// luật (BLHS 2015, BLHS 2026, BLHS 1999) một sách riêng.
// Sách là tài liệu tham khảo có bản quyền: KHÔNG nằm trong mã nguồn phần mềm, người dùng tự nạp tệp của mình.
import { parseBinhLuan, verify, findArticle, rebuild } from './binh-luan.js';

const DB = 'tlvb-binh-luan';
const STORE = 'book';
/** Sách theo từng bộ luật: BLHS 2015 (khóa cũ 'book'), BLHS 2026, BLHS 1999. */
export const BOOK_EDS = [
  { id: 'blhs-2015', ngan: 'BLHS 2015' },
  { id: 'blhs-2026', ngan: 'BLHS 2026' },
  { id: 'blhs-1999', ngan: 'BLHS 1999' },
];
const keyOf = (ed) => (ed === 'blhs-2015' ? 'book' : `book:${ed}`);
/** Bộ luật → sách tương ứng (hai bản BLHS 2015 dùng chung một sách). */
export const bookEdOf = (edId = 'blhs-2015') => (String(edId).startsWith('blhs-2015') ? 'blhs-2015' : String(edId));
const hasIDB = () => typeof indexedDB !== 'undefined';
const mem = new Map(); // dùng khi không có IndexedDB (kiểm thử)
const books = new Map(); // ed → sách đã nạp (trong bộ nhớ)
let book = null; // sách BLHS 2015 (giữ tương thích)
let loading = null;
const listeners = new Set();

function open() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function idb(mode, fn) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const req = fn(t.objectStore(STORE));
    t.oncomplete = () => resolve(req?.result);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error || new Error('Không lưu được sách (trình duyệt hết dung lượng?)'));
  });
}

export const bookReady = () => books.size > 0;
/** Sách BLHS 2015 (các màn hình cũ dùng). */
export const currentBook = () => book;
/** Sách của bộ luật edId (null nếu chưa nạp). */
export const bookFor = (edId) => books.get(bookEdOf(edId)) || null;
export const allBooks = () => BOOK_EDS.map((e) => ({ ...e, book: books.get(e.id) || null }));
export const onBookChange = (fn) => (listeners.add(fn), () => listeners.delete(fn));
const emit = () => listeners.forEach((fn) => fn(book, books));
const put = (ed, rec) => {
  if (rec?.book) {
    const b = { ...rec.book, meta: rec.meta, ed };
    books.set(ed, b);
  } else books.delete(ed);
  book = books.get('blhs-2015') || null;
};

/** Nạp các sách đã lưu trên máy vào bộ nhớ (gọi khi mở ứng dụng). */
export function loadBook() {
  loading ??= (async () => {
    for (const e of BOOK_EDS) {
      try {
        put(e.id, hasIDB() ? await idb('readonly', (s) => s.get(keyOf(e.id))) : mem.get(e.id));
      } catch {
        put(e.id, null);
      }
    }
    emit();
    return book;
  })();
  return loading;
}

/** Từ văn bản sách (đã trích từ tệp) → tách, đối chiếu 100% với bản gốc, lưu cho bộ luật ed. Ném lỗi nếu không đạt. */
export async function importBookText(text, notes, meta = {}, ed = 'blhs-2015') {
  ed = bookEdOf(ed);
  if (!BOOK_EDS.some((e) => e.id === ed)) throw new Error('Bộ luật này chưa hỗ trợ nạp sách bình luận.');
  const parsed = parseBinhLuan(text, notes);
  if (parsed.articles.length < 50) throw new Error(`Không nhận ra cấu trúc sách Bình luận Bộ luật Hình sự (chỉ thấy ${parsed.articles.length} điều). Cần tệp có các dòng “Điều N. Tên điều” và “Bình luận”.`);
  const check = verify(text, parsed);
  if (!check.ok) throw new Error(`Không nạp: kiểm tra giữ nguyên nội dung không đạt — ${check.reason}.`);
  const withBl = parsed.articles.filter((a) => a.bl.length).length;
  const rec = { meta: { ...meta, ed, at: Date.now(), articles: parsed.articles.length, withBl, lines: check.lines, notes: parsed.notes.length, tocSkipped: parsed.skipped.toc }, book: parsed };
  if (hasIDB()) await idb('readwrite', (s) => s.put(rec, keyOf(ed)));
  else mem.set(ed, rec);
  put(ed, rec);
  loading = Promise.resolve(book);
  emit();
  return rec.meta;
}

/** Đọc tệp người dùng chọn (.doc, .docx, .txt) rồi nạp cho bộ luật ed. */
export async function importBookFile(file, ed = 'blhs-2015') {
  const name = file.name || 'tệp';
  const buf = new Uint8Array(await file.arrayBuffer());
  let text;
  let notes = [];
  if (/\.json$/i.test(name)) {
    // Tệp xuất từ nút “Tải sách về” (exportBook): nội dung + chú thích, nạp lại qua đúng bước đối chiếu như tệp Word.
    let j = null;
    try {
      j = JSON.parse(new TextDecoder().decode(buf));
    } catch {
      /* xử lý dưới */
    }
    if (j?.kind !== BOOK_KIND || typeof j.text !== 'string') throw new Error('Tệp .json này không phải sách bình luận xuất từ phần mềm.');
    const fileEd = BOOK_EDS.some((e) => e.id === j.ed) ? j.ed : ed;
    return importBookText(j.text, Array.isArray(j.notes) ? j.notes : [], { file: j.meta?.file || name, size: j.meta?.size || file.size }, fileEd);
  }
  if (/\.(txt|md)$/i.test(name)) text = new TextDecoder().decode(buf);
  else {
    const { docToTextWithNotes } = await import('../lib/doc.js');
    ({ text, notes } = await docToTextWithNotes(buf, name));
  }
  return importBookText(text, notes, { file: name, size: file.size }, ed);
}

const BOOK_KIND = 'tlvb-binh-luan';
/**
 * Sách đang lưu trên máy → tệp .json (nội dung từng dòng theo thứ tự gốc + chú thích) để chuyển sang máy / trang khác.
 * Tệp chỉ dành cho chính người dùng (sách có bản quyền), nạp lại bằng nút Nạp sách.
 */
export function exportBook(ed = 'blhs-2015') {
  ed = bookEdOf(ed);
  const b = books.get(ed);
  if (!b) throw new Error('Chưa nạp sách của bộ luật này trên máy.');
  const ngan = BOOK_EDS.find((e) => e.id === ed)?.ngan || ed;
  const data = JSON.stringify({ kind: BOOK_KIND, v: 1, ed, meta: { file: b.meta?.file || '', size: b.meta?.size || 0 }, text: rebuild(b).join('\n'), notes: b.notes || [] });
  return { name: `Binh-luan-${ngan.replace(/\s+/g, '-')}.json`, data };
}

export async function removeBook(ed = 'blhs-2015') {
  ed = bookEdOf(ed);
  if (hasIDB()) await idb('readwrite', (s) => s.delete(keyOf(ed)));
  else mem.delete(ed);
  put(ed, null);
  loading = Promise.resolve(book);
  emit();
}

export const article = (so) => findArticle(book, so);
