// Văn bản phối hợp với Viện kiểm sát (#bo-luat/vks): danh sách thông tư liên tịch, tìm trong toàn bộ nguyên văn,
// đọc từng văn bản (#bo-luat/<id>) hoặc từng điều (#bo-luat/<id>/<số điều>). Nguyên văn lấy từ bản Word chính thức trên
// Công báo (scripts/luat/build.mjs). Chữ "Điều N" trong các văn bản này là điều của chính thông tư hoặc của BLTTHS, nên
// cả trang tắt liên kết tự động sang BLHS (data-no-law-link).
import { $, icon, escapeHtml, debounce } from '../ui.js';
import { foldKeep, tokens, matchAt } from '../lib/universal-search.js';
import { VKS_DOCS, loadGuide, fmtIso } from '../legal/law-versions.js';

const href = (id, so) => `#bo-luat/${id}${so ? `/${encodeURIComponent(so)}` : ''}`;
const lineClass = (t) => (/^\d{1,2}\s*[.-]\s/.test(t) ? 'k' : /^[a-zđ]\)\s/.test(t) ? 'd' : '');
const NOTE_2027 = 'Các thông tư liên tịch này hướng dẫn Bộ luật Tố tụng hình sự 2015. Bộ luật Tố tụng hình sự số 50/2026/QH16 có hiệu lực từ 01/3/2027 — khi đó cần đối chiếu văn bản hướng dẫn mới.';

export const isVksRoute = (p0) => p0 === 'vks' || VKS_DOCS.some((d) => d.id === p0);

function articleHtml(a) {
  return `<article class="bl-article bluat-article" data-bluat-article="${escapeHtml(a.so)}" id="vks-dieu-${escapeHtml(a.so)}">
    ${a.chuong ? `<p class="bl-crumbs"><span>Chương ${escapeHtml(a.chuong)}. ${escapeHtml(a.chuongTen)}</span></p>` : ''}
    <h2 class="bl-title">Điều ${escapeHtml(a.so)}. ${escapeHtml(a.ten)}</h2>
    <section class="bl-vb" aria-label="Nội dung điều">${a.vb.map((l) => `<p${lineClass(l) ? ` class="${lineClass(l)}"` : ''}>${escapeHtml(l)}</p>`).join('') || '<p class="bl-none">(Không có nội dung)</p>'}</section>
  </article>`;
}

function tocHtml(d, cur) {
  const groups = [];
  for (const a of d.articles) {
    const key = a.chuong ? `Chương ${a.chuong}. ${a.chuongTen}` : '';
    if (!groups.length || groups[groups.length - 1].key !== key) groups.push({ key, items: [] });
    groups[groups.length - 1].items.push(a);
  }
  const li = (a) => `<li><a href="${href(d.id, a.so)}" data-so="${escapeHtml(a.so)}"${a.so === cur ? ' aria-current="true"' : ''}><b>Điều ${escapeHtml(a.so)}.</b> ${escapeHtml(a.ten)}</a></li>`;
  return groups.map((g) => (g.key ? `<p class="vks-toc-h">${escapeHtml(g.key)}</p>` : '') + `<ul>${g.items.map(li).join('')}</ul>`).join('');
}

/** Tìm trong nguyên văn mọi văn bản: tên điều trước, rồi nội dung. → [{ doc, a, line }] */
export function searchDocs(docs, q, limit = 120) {
  const toks = tokens(q);
  if (!toks.length) return [];
  const hit = (s) => {
    const f = foldKeep(s);
    return toks.every((k) => matchAt(f, k).length);
  };
  const named = [];
  const inText = [];
  for (const { doc, d } of docs)
    for (const a of d.articles) {
      if (hit(a.ten)) named.push({ doc, a, line: '' });
      else {
        const line = a.vb.find(hit);
        if (line) inText.push({ doc, a, line });
      }
    }
  return [...named, ...inText].slice(0, limit);
}

export function drawVks(ctx, root, params) {
  if (params[0] === 'vks') return drawList(root);
  const doc = VKS_DOCS.find((d) => d.id === params[0]);
  return drawDoc(root, doc, params[1] ? decodeURIComponent(params[1]) : '');
}

function head(title, sub, back) {
  return `<div class="page-head"><div><h1 class="page-title">${escapeHtml(title)}</h1><p class="page-sub">${sub}</p></div>${back}</div>`;
}

function drawList(root) {
  root.innerHTML = `<div class="page bl-page bluat-page vks-page" data-no-law-link data-vks-page="vks">
    ${head('Văn bản phối hợp với Viện kiểm sát', `Nguyên văn ${VKS_DOCS.length} thông tư liên tịch đang có hiệu lực về khởi tố, điều tra, truy tố, giám định, tạm giữ, tạm giam — bản chính thức đăng trên Công báo.`, `<a class="btn" href="#bo-luat">${icon('chevron-left', 'ic-sm')}BLHS các thời kỳ</a>`)}
    <label class="bl-search vks-search">${icon('search', 'ic-sm')}<input class="input" type="search" placeholder="Tìm trong ${VKS_DOCS.length} văn bản: phê chuẩn, bảo lĩnh, trưng cầu giám định…" data-vks-q aria-label="Tìm trong các văn bản phối hợp với Viện kiểm sát" /></label>
    <div data-vks-results></div>
    <div class="tt-table-wrap"><table class="cf-table vks-table">
      <thead><tr><th>Văn bản</th><th>Nội dung</th><th class="num">Ngày ký</th><th class="num">Hiệu lực</th><th class="num">Số điều</th></tr></thead>
      <tbody>${VKS_DOCS.map(
        (d) => `<tr><td><a href="${href(d.id)}" data-vks-doc="${d.id}">${escapeHtml(d.ngan)}</a>${d.thayThe ? `<small class="muted">Thay thế ${escapeHtml(d.thayThe)}</small>` : ''}</td><td>${escapeHtml(d.moTa)}</td><td class="num">${fmtIso(d.ky)}</td><td class="num">${fmtIso(d.tu)}</td><td class="num">${d.soDieu}</td></tr>`,
      ).join('')}</tbody>
    </table></div>
    <p class="hint">${escapeHtml(NOTE_2027)}</p>
  </div>`;
  const input = $('[data-vks-q]', root);
  const out = $('[data-vks-results]', root);
  let n = 0;
  const run = async () => {
    const q = input.value.trim();
    const my = ++n;
    if (q.length < 2) {
      out.innerHTML = '';
      return;
    }
    out.innerHTML = '<p class="hint">Đang tìm…</p>';
    let docs;
    try {
      docs = await Promise.all(VKS_DOCS.map(async (doc) => ({ doc, d: await loadGuide(doc.id) })));
    } catch (e) {
      if (my === n) out.innerHTML = `<p class="note warn">${icon('alert', 'ic-sm')}<span>Không tải được nguyên văn (${escapeHtml(e.message)}) — kiểm tra kết nối hoặc cập nhật ứng dụng, rồi tìm lại.</span></p>`;
      return;
    }
    if (my !== n) return;
    const res = searchDocs(docs, q);
    out.innerHTML = `<div class="bl-results vks-results"><h2>${res.length ? `${res.length >= 120 ? 'Hơn 120' : res.length} điều có “${escapeHtml(q)}”` : `Không thấy “${escapeHtml(q)}” trong ${VKS_DOCS.length} văn bản — thử từ khác hoặc gõ không dấu.`}</h2>
      ${res.length ? `<ul>${res.map((r) => `<li><a href="${href(r.doc.id, r.a.so)}"><b>Điều ${escapeHtml(r.a.so)}.</b> ${escapeHtml(r.a.ten)}</a><small class="muted">${escapeHtml(r.doc.ngan)}</small>${r.line ? `<p>${escapeHtml(r.line.slice(0, 220))}</p>` : ''}</li>`).join('')}</ul>` : ''}</div>`;
  };
  input.addEventListener('input', debounce(run, 250));
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') run();
  });
}

async function drawDoc(root, doc, so) {
  const mark = `${doc.id}/${so}`;
  root.innerHTML = `<div class="page bl-page bluat-page vks-page" data-no-law-link data-vks-page="${escapeHtml(mark)}">
    ${head(doc.ngan, `${escapeHtml(doc.moTa)}.`, `<a class="btn" href="#bo-luat/vks">${icon('chevron-left', 'ic-sm')}Văn bản phối hợp VKS</a>`)}
    <div class="bl-layout">
      <details class="bl-toc-wrap" ${matchMedia('(max-width: 900px)').matches && so ? '' : 'open'}><summary class="bl-toc-head">${icon('layers', 'ic-sm')}Mục lục (${doc.soDieu} điều)</summary>
        <nav class="bl-toc vks-toc" aria-label="Mục lục" data-vks-toc><p class="hint">Đang tải…</p></nav>
      </details>
      <div class="bl-main" data-vks-main><p class="hint">Đang tải nguyên văn ${escapeHtml(doc.ngan)}…</p></div>
    </div>
  </div>`;
  const alive = () => root.isConnected && root.querySelector(`[data-vks-page="${CSS.escape(mark)}"]`);
  let d;
  try {
    d = await loadGuide(doc.id);
  } catch (e) {
    if (alive()) $('[data-vks-main]', root).innerHTML = `<div class="empty"><div class="empty-icon">${icon('alert', 'ic-lg')}</div><h3>Không tải được ${escapeHtml(doc.ngan)}</h3><p>${escapeHtml(e.message)} — kiểm tra kết nối hoặc cập nhật ứng dụng, rồi tải lại trang.</p></div>`;
    return;
  }
  if (!alive()) return;
  const art = so ? d.articles.find((a) => a.so === so) : null;
  $('[data-vks-toc]', root).innerHTML = tocHtml(d, art?.so);
  const info = `<section class="bluat-info"><h2>${escapeHtml(d.ten)}</h2><p>${escapeHtml(d.so)}</p><p>Hiệu lực từ ${fmtIso(d.tu)}. ${d.articles.length} điều.</p>${d.ghiChu ? `<p class="hint">${escapeHtml(d.ghiChu)}</p>` : ''}<p class="hint">Nguồn: ${escapeHtml(d.nguon)}.</p></section>`;
  const main = $('[data-vks-main]', root);
  if (!art) {
    main.innerHTML = `${info}${so ? `<p class="note warn">${icon('alert', 'ic-sm')}<span>Văn bản không có Điều ${escapeHtml(so)} — chọn điều trong mục lục.</span></p>` : ''}${d.articles.map(articleHtml).join('')}`;
    return;
  }
  const i = d.articles.indexOf(art);
  const link = (x, prev) => (x ? `<a class="btn btn-sm" href="${href(d.id, x.so)}">${prev ? `${icon('chevron-left', 'ic-sm')}Điều ${escapeHtml(x.so)}` : `Điều ${escapeHtml(x.so)}${icon('arrow-right', 'ic-sm')}`}</a>` : '<span></span>');
  const nav = `<nav class="bl-nav" aria-label="Chuyển điều">${link(d.articles[i - 1], true)}${link(d.articles[i + 1], false)}</nav>`;
  main.innerHTML = `${nav}${articleHtml(art)}<p class="hint"><a href="${href(d.id)}">Đọc toàn văn ${escapeHtml(doc.ngan)}</a></p>${nav}`;
  $('[data-vks-toc] [aria-current="true"]', root)?.scrollIntoView({ block: 'nearest' });
}
