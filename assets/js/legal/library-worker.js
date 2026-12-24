// Worker của Thư viện pháp luật: giữ nguyên văn đã tải và quét ở luồng riêng (xem library-search.js).
import { LibrarySearcher } from './library-search.js';

const s = new LibrarySearcher();
self.onmessage = (e) => {
  const { n, q, docs } = e.data;
  s.search(q, docs, (u) => self.postMessage({ n, u }));
};
