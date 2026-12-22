// Văn bản phối hợp với Viện kiểm sát (#bo-luat/vks): danh sách thông tư liên tịch, tìm trong toàn bộ nguyên văn,
// đọc từng văn bản (#bo-luat/<id>) hoặc từng điều (#bo-luat/<id>/<số điều>). Nguyên văn lấy từ bản Word chính thức trên
// Công báo (scripts/luat/build.mjs). Chữ "Điều N" trong các văn bản này là điều của chính thông tư hoặc của BLTTHS, nên
// cả trang tắt liên kết tự động sang BLHS (data-no-law-link).
import { $, icon, escapeHtml } from '../ui.js';
import { searchArticles, hashQuery, setHashQuery, withQuery, lineOfRef } from '../legal/law-search.js';
import { searchBarHtml, bindSearchBar, resultsHtml, markIn } from './law-search-bar.js';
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

/** Tìm trong nguyên văn nhiều văn bản ([{ doc, d }]), xếp theo mức liên quan, hiểu lời thường (law-search.js). */
const WRAP = new WeakMap();
function wrapped(doc, d) {
  let w = WRAP.get(d);
  if (!w) WRAP.set(d, (w = d.articles.map((a) => ({ so: a.so, ten: a.ten, vb: a.vb, doc, art: a }))));
  return w;
}
export function searchDocs(docs, q, limit = 120) {
  const res = searchArticles(docs.flatMap(({ doc, d }) => wrapped(doc, d)), q, { limit });
  return { ...res, results: res.ref ? [] : res.results, total: res.ref ? 0 : res.total };
}

export function drawVks(ctx, root, params) {
  if (params[0] === 'vks') return drawList(ctx, root);
  const doc = VKS_DOCS.find((d) => d.id === params[0]);
  return drawDoc(ctx, root, doc, params[1] ? decodeURIComponent(params[1]) : '');
}

function head(title, sub, back) {
  return `<div class="page-head"><div><h1 class="page-title">${escapeHtml(title)}</h1><p class="page-sub">${sub}</p></div>${back}</div>`;
}

function drawList(ctx, root) {
  root.innerHTML = `<div class="page bl-page bluat-page vks-page" data-no-law-link data-vks-page="vks">
    ${head('Văn bản phối hợp với Viện kiểm sát', `Nguyên văn ${VKS_DOCS.length} thông tư liên tịch đang có hiệu lực về khởi tố, điều tra, truy tố, giám định, tạm giữ, tạm giam — bản chính thức đăng trên Công báo.`, `<a class="btn" href="#bo-luat">${icon('chevron-left', 'ic-sm')}BLHS các thời kỳ</a>`)}
    ${searchBarHtml({ placeholder: `Tìm trong ${VKS_DOCS.length} văn bản: phê chuẩn, tại ngoại, trưng cầu giám định…`, value: hashQuery().get('q') || '', label: 'Tìm trong các văn bản phối hợp với Viện kiểm sát', hint: 'Gõ nội dung hoặc lời thường (tại ngoại, bắt khẩn cấp, trả hồ sơ) — không dấu được. Muốn tìm số điều, mở từng văn bản.' })}
    <div data-vks-results></div>
    <div class="tt-table-wrap"><table class="cf-table vks-table">
      <thead><tr><th>Văn bản</th><th>Nội dung</th><th class="num">Ngày ký</th><th class="num">Hiệu lực</th><th class="num">Số điều</th></tr></thead>
      <tbody>${VKS_DOCS.map(
        (d) => `<tr><td><a href="${href(d.id)}" data-vks-doc="${d.id}">${escapeHtml(d.ngan)}</a>${d.thayThe ? `<small class="muted">Thay thế ${escapeHtml(d.thayThe)}</small>` : ''}</td><td>${escapeHtml(d.moTa)}</td><td class="num">${fmtIso(d.ky)}</td><td class="num">${fmtIso(d.tu)}</td><td class="num">${d.soDieu}</td></tr>`,
      ).join('')}</tbody>
    </table></div>
    <p class="hint">${escapeHtml(NOTE_2027)}</p>
  </div>`;
  const out = $('[data-vks-results]', root);
  let n = 0;
  const run = async (q) => {
    const my = ++n;
    if (q.length < 2) {
      out.innerHTML = '';
      if (!q) setHashQuery('');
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
    if (my !== n || !root.isConnected) return;
    setHashQuery(q);
    const res = searchDocs(docs, q);
    out.innerHTML = resultsHtml(res, q, { scope: `${VKS_DOCS.length} văn bản`, hrefOf: (r) => withQuery(href(r.a.doc.id, r.a.so), q), docOf: (r) => r.a.doc.ngan });
    out.querySelector('.ls-results')?.classList.add('vks-results');
  };
  bindSearchBar(root, (q) => run(q));
  const q0 = hashQuery().get('q');
  if (q0) run(q0);
}

async function drawDoc(ctx, root, doc, so) {
  const mark = `${doc.id}/${so}`;
  root.innerHTML = `<div class="page bl-page bluat-page vks-page" data-no-law-link data-vks-page="${escapeHtml(mark)}">
    ${head(doc.ngan, `${escapeHtml(doc.moTa)}.`, `<a class="btn" href="#bo-luat/vks">${icon('chevron-left', 'ic-sm')}Văn bản phối hợp VKS</a>`)}
    ${searchBarHtml({ placeholder: `Tìm trong ${doc.ngan}: số điều hoặc nội dung…`, value: hashQuery().get('q') || '', label: `Tìm trong ${doc.ngan}`, extra: `<a class="btn btn-ghost" href="#bo-luat/vks" data-vks-all>Tìm cả ${VKS_DOCS.length} văn bản</a>` })}
    <div data-vks-res></div>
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
  bindDocSearch(ctx, root, doc, d, so);
  const hq = hashQuery();
  const q0 = hq.get('q') || '';
  if (!art) {
    main.innerHTML = `${info}${so ? `<p class="note warn">${icon('alert', 'ic-sm')}<span>Văn bản không có Điều ${escapeHtml(so)} — chọn điều trong mục lục.</span></p>` : ''}${d.articles.map(articleHtml).join('')}`;
    if (q0) markIn(main, q0);
    return;
  }
  const i = d.articles.indexOf(art);
  const link = (x, prev) => (x ? `<a class="btn btn-sm" href="${href(d.id, x.so)}">${prev ? `${icon('chevron-left', 'ic-sm')}Điều ${escapeHtml(x.so)}` : `Điều ${escapeHtml(x.so)}${icon('arrow-right', 'ic-sm')}`}</a>` : '<span></span>');
  const nav = `<nav class="bl-nav" aria-label="Chuyển điều">${link(d.articles[i - 1], true)}${link(d.articles[i + 1], false)}</nav>`;
  main.innerHTML = `${nav}${articleHtml(art)}<p class="hint"><a href="${href(d.id)}">Đọc toàn văn ${escapeHtml(doc.ngan)}</a></p>${nav}`;
  $('[data-vks-toc] [aria-current="true"]', root)?.scrollIntoView({ block: 'nearest' });
  const li = hq.get('k') ? lineOfRef(art.vb, hq.get('k'), hq.get('d') || '') : -1;
  if (li >= 0) main.querySelectorAll('.bl-vb p')[li]?.classList.add('bl-hit');
  if (q0) markIn(main, q0);
  (main.querySelector('.bl-hit') || (q0 ? main.querySelector('.bl-vb mark') : null))?.scrollIntoView({ block: 'center' });
}

/** Ô tìm trong một thông tư: số điều / khoản → mở điều; chữ → danh sách điều của văn bản này. */
function bindDocSearch(ctx, root, doc, d, so) {
  const out = $('[data-vks-res]', root);
  const all = root.querySelector('[data-vks-all]');
  const run = (q, { submit = false } = {}) => {
    all.href = withQuery('#bo-luat/vks', q);
    if (!q) {
      out.innerHTML = '';
      setHashQuery('');
      return;
    }
    const res = searchArticles(d.articles, q);
    if (res.ref) {
      const a = res.results[0]?.a;
      const to = a && withQuery(href(d.id, a.so), '', { k: res.ref.khoan, d: res.ref.diem });
      if (a && submit) return ctx.navigate(to);
      out.innerHTML = a ? resultsHtml(res, q, { scope: doc.ngan, hrefOf: () => to }) : `<p class="note warn">${icon('alert', 'ic-sm')}<span>${escapeHtml(doc.ngan)} không có Điều ${escapeHtml(res.ref.so)}.</span></p>`;
      return;
    }
    if (q.length < 2) return;
    setHashQuery(q);
    out.innerHTML = resultsHtml(res, q, { scope: doc.ngan, hrefOf: (r) => withQuery(href(d.id, r.a.so), q) });
  };
  bindSearchBar(root, (q, o) => run(q, o));
  const q0 = hashQuery().get('q');
  if (q0 && !so) run(q0);
  else if (q0) all.href = withQuery('#bo-luat/vks', q0);
}
