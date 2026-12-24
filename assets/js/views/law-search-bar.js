// Ô tìm dùng chung cho mọi trang trong nhóm Pháp luật: cùng vị trí (ngay dưới tiêu đề trang), cùng cách gõ
// (số điều, khoản, điểm, lời thường), cùng kiểu kết quả. Phím "/" đưa con trỏ vào ô tìm của trang đang mở.
import { $, icon, escapeHtml, debounce } from '../ui.js';
import { markHtml, highlightTokens } from '../legal/law-search.js';

export const SEARCH_HINT = 'Gõ số điều (173), khoản (k2 đ134) hoặc lời thường (ăn trộm xe máy, tại ngoại) — không dấu được.';

/** HTML ô tìm. scope: chữ ngắn chỉ phạm vi ("BLHS 2015 (bản 2025)", "văn bản này"). */
export function searchBarHtml({ placeholder, value = '', label, hint = SEARCH_HINT, extra = '' }) {
  return `<form class="ls-bar" role="search" data-ls-form onsubmit="return false">
    <label class="ls-field">${icon('search', 'ic-sm')}<input class="input" type="search" data-ls-q value="${escapeHtml(value)}" placeholder="${escapeHtml(placeholder)}" aria-label="${escapeHtml(label || placeholder)}" autocomplete="off" enterkeyhint="search" /></label>
    <button class="btn btn-primary" type="submit" data-ls-go>Tìm</button>${extra}
  </form>${hint ? `<p class="ls-hint">${escapeHtml(hint)}</p>` : ''}`;
}

/** Gắn sự kiện: gõ (chờ 250 ms), Enter / nút Tìm (ngay), Esc (xóa). onSearch(q, { submit }). */
export function bindSearchBar(root, onSearch, { delay = 250 } = {}) {
  const input = $('[data-ls-q]', root);
  if (!input) return null;
  let sent = null; // câu vừa bấm Tìm: lượt tìm trễ của chính câu đó không được chạy đè lên
  const page = () => location.hash.split('?')[0];
  let at = page(); // trang lúc gõ: đã bấm sang trang khác thì lượt tìm trễ không được ghi câu tìm vào trang mới
  const later = debounce(() => {
    if (input.isConnected && page() === at && input.value.trim() !== sent) onSearch(input.value.trim(), { submit: false });
  }, delay);
  input.addEventListener('input', () => {
    sent = null;
    at = page();
    later();
  });
  $('[data-ls-form]', root).addEventListener('submit', (e) => {
    e.preventDefault();
    sent = input.value.trim();
    onSearch(input.value.trim(), { submit: true });
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && input.value) {
      e.stopPropagation();
      input.value = '';
      onSearch('', { submit: true });
    }
  });
  return input;
}

/**
 * Danh sách kết quả (từ searchArticles). hrefOf(r) → đường dẫn mở điều; scope: tên văn bản; docOf(r) → tên văn bản
 * của kết quả (khi tìm nhiều văn bản); more: HTML thêm dưới tiêu đề (vd. "Tìm ở bản khác").
 */
export function resultsHtml(res, q, { scope, hrefOf, docOf = null, labelOf = (r) => `Điều ${r.a.so}.`, more = '', limitNote = 120 }) {
  const toks = highlightTokens(q);
  const n = res.total ?? res.results.length;
  const head = n
    ? `${n > limitNote ? `Hơn ${limitNote}` : n} kết quả cho “${escapeHtml(q)}” trong ${escapeHtml(scope)}`
    : `Không thấy “${escapeHtml(q)}” trong ${escapeHtml(scope)}`;
  const also = res.also?.length ? `<p class="ls-also">Hiểu là: ${res.also.map((x) => `<b>${escapeHtml(x)}</b>`).join(', ')}</p>` : '';
  const loose = res.loose ? `<p class="ls-also">Không có kết quả chứa đủ mọi từ đã gõ — dưới đây là kết quả gần đúng nhất.</p>` : '';
  const empty = n ? '' : `<p class="hint">Thử bớt từ, gõ số điều, hoặc dùng từ trong văn bản (vd. “chiếm đoạt”, “tạm giam”).</p>`;
  const li = (r) => {
    const line = r.line >= 0 ? r.a.vb[r.line] : '';
    const snip = line ? (line.length > 260 ? `${line.slice(0, 260)}…` : line) : '';
    return `<li><a href="${hrefOf(r)}"${r.attrs || ''}><b>${escapeHtml(labelOf(r))}</b> ${markHtml(r.a.ten, toks, escapeHtml)}</a>${docOf ? `<small class="muted">${escapeHtml(docOf(r))}</small>` : ''}${snip ? `<p>${markHtml(snip, toks, escapeHtml)}</p>` : ''}</li>`;
  };
  return `<section class="bl-results ls-results" aria-live="polite"><h2>${head}</h2>${also}${loose}${more}${empty}${n ? `<ul>${res.results.map(li).join('')}</ul>` : ''}</section>`;
}

/** Tô sáng từ khóa trong các dòng nguyên văn của một vùng đã vẽ (giữ nguyên chữ, chỉ thêm <mark>). */
export function markIn(box, q) {
  const toks = highlightTokens(q);
  if (!box || !toks.length) return 0;
  let n = 0;
  box.querySelectorAll('.bl-vb p, .bl-title').forEach((p) => {
    const html = markHtml(p.textContent, toks, escapeHtml);
    if (html.includes('<mark>')) {
      p.innerHTML = html;
      n++;
    }
  });
  return n;
}

// Phím "/" (không đang gõ trong ô nhập): đưa con trỏ vào ô tìm của trang.
if (typeof document !== 'undefined' && !window.__lsSlash) {
  window.__lsSlash = true;
  document.addEventListener('keydown', (e) => {
    if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
    const t = e.target;
    if (t.closest?.('input, textarea, select, [contenteditable="true"]')) return;
    const q = document.querySelector('#view [data-ls-q]');
    if (!q) return;
    e.preventDefault();
    q.focus();
    q.select();
  });
}
