// Bộ tìm toàn văn của Thư viện pháp luật. Chạy trong Web Worker (library-worker.js) để màn hình không bị khựng khi quét
// hàng nghìn điều; trình duyệt không tạo được worker thì chạy ngay trong trang (cùng lớp này).
import { rank, prepare } from './library-rank.js';

const PER_DOC = 5;

export class LibrarySearcher {
  constructor(fetchJson = (u) => fetch(u).then((r) => (r.ok ? r.json() : Promise.reject(new Error(`${r.status}`))))) {
    this.fetchJson = fetchJson;
    this.docs = new Map(); // id → danh sách điều đã gắn mã văn bản
    this.run = 0;
  }

  async load({ id, url }) {
    if (this.docs.has(id)) return;
    const d = await this.fetchJson(url);
    this.docs.set(id, d.articles.map((a) => prepare(a.ten, a.vb, { so: a.so, nhan: a.nhan || '', id })));
  }

  /** Quét các văn bản đã có; gộp theo văn bản, xếp theo điểm × trọng số văn bản. */
  scan(q, docs, { limit = 24 } = {}) {
    const weight = new Map(docs.map((d) => [d.id, d.w ?? 1]));
    const res = rank(docs.flatMap((d) => this.docs.get(d.id) || []), q, { weight: (a) => weight.get(a.id) * (a.nhan ? 0.7 : 1) });
    const groups = new Map();
    for (const { a, score, line } of res.results) {
      let g = groups.get(a.id);
      if (!g) groups.set(a.id, (g = { id: a.id, score: score, n: 0, items: [] }));
      g.n++;
      if (g.items.length < PER_DOC) g.items.push({ so: a.so, ten: a.ten, nhan: a.nhan, line: line >= 0 ? a.T.slice(a.n + 1).split('\n')[line] : '', score });
    }
    const list = [...groups.values()];
    for (const g of list) g.score += Math.min(4, Math.log2(g.n)) * 0.5;
    list.sort((a, b) => b.score - a.score);
    return { total: res.total, docs: list.length, groups: list.slice(0, limit), also: res.also, loose: res.loose };
  }

  /**
   * Tìm; nạp dần các văn bản chưa có và báo kết quả tạm qua onUpdate({ done, of, failed, res, end }).
   * Lần tìm sau hủy lần trước.
   */
  async search(q, docs, onUpdate) {
    const my = ++this.run;
    const alive = () => my === this.run;
    const need = docs.filter((d) => !this.docs.has(d.id));
    const failed = [];
    let done = docs.length - need.length;
    if (done && need.length) onUpdate({ done, of: docs.length, failed, res: this.scan(q, docs), end: false });
    let shown = done;
    let i = 0;
    const step = Math.max(12, Math.ceil(docs.length / 5));
    const worker = async () => {
      while (i < need.length && alive()) {
        const d = need[i++];
        try {
          await this.load(d);
        } catch {
          failed.push(d.id);
        }
        done++;
        if (!alive()) return;
        if (done - shown >= step && done < docs.length) {
          shown = done;
          onUpdate({ done, of: docs.length, failed, res: this.scan(q, docs), end: false });
        }
      }
    };
    await Promise.all(Array.from({ length: 6 }, worker));
    if (alive()) onUpdate({ done, of: docs.length, failed, res: this.scan(q, docs), end: true });
  }
}

let engine = null;
let seq = 0;
const waiting = new Map();

function startEngine() {
  if (engine) return engine;
  const local = () => {
    const s = new LibrarySearcher();
    engine = { post: (m) => s.search(m.q, m.docs, (u) => waiting.get(m.n)?.(u)) };
    return engine;
  };
  try {
    const w = new Worker(new URL('./library-worker.js', import.meta.url), { type: 'module' });
    let pending = null;
    w.onmessage = (e) => {
      pending = null;
      waiting.get(e.data.n)?.(e.data.u);
    };
    w.onerror = () => {
      w.terminate();
      local();
      if (pending) engine.post(pending);
    };
    engine = {
      post: (m) => {
        pending = m;
        w.postMessage(m);
      },
    };
  } catch {
    local();
  }
  return engine;
}

/** Tìm toàn văn. docs: [{ id, url, w }]. onUpdate nhận kết quả tạm rồi kết quả cuối; trả về hàm hủy. */
export function searchLibrary(q, docs, onUpdate) {
  const n = ++seq;
  waiting.clear();
  waiting.set(n, onUpdate);
  startEngine().post({ n, q, docs });
  return () => waiting.delete(n);
}
