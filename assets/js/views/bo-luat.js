// Mục "Bộ luật Hình sự các thời kỳ": nguyên văn BLHS 1985, 1999, 2015 (bản 2017, bản 2025), BLHS 2026; nhập ngày thực hiện
// hành vi → mở đúng bộ luật có hiệu lực và điều tương ứng; bảng đối chiếu điều giữa các bộ luật; quy định có lợi theo Điều 7 và
// Nghị quyết 54/2026/QH16. Trạng thái trên URL: #bo-luat/<văn bản>/<số điều>; ngày lưu theo tài khoản.
import { $, $$, icon, toast, escapeHtml, debounce } from '../ui.js';
import { store } from '../lib/store.js';
import { foldKeep, tokens, matchAt } from '../lib/universal-search.js';
import { isVksRoute, drawVks } from './vks-docs.js';
import { LAW_VERSIONS, GUIDE_DOCS, VKS_DOCS, DEATH_REMOVED_2026, versionById, versionAt, loadVersion, loadMap, loadGuide, cv732Items, mapNumber, lawAt, favorableNotes, frameSummary, penaltyText, fmtIso, isoDate } from '../legal/law-versions.js';

export const DATE_KEY = 'bo-luat-ngay-hanh-vi';
const XX_KEY = 'bo-luat-ngay-giai-quyet';
const LAST_KEY = 'bo-luat-last';
const LEVEL = { dung: ['check-circle', 'Áp dụng'], goi: ['info', 'Lưu ý'], canh: ['alert', 'Cần đối chiếu'], thieu: ['help', 'Chưa đủ thông tin'] };

const verHref = (id, so) => `#bo-luat/${id}${so ? `/${encodeURIComponent(so)}` : ''}`;
const lineClass = (t) => (/^\d{1,2}\s*[.-]\s/.test(t) ? 'k' : /^[a-zđ]\)\s/.test(t) ? 'd' : '');

function tocHtml(law, cur) {
  const parts = [];
  let p = null;
  let c = null;
  for (const a of law.articles) {
    if (!p || p.phan !== a.phan) parts.push((p = { phan: a.phan, chuongs: [] }));
    const ck = `${a.chuong}|${a.chuongTen}`;
    if (!c || c.key !== ck || !p.chuongs.includes(c)) p.chuongs.push((c = { key: ck, ten: a.chuong ? `Chương ${a.chuong}. ${a.chuongTen}` : a.chuongTen || '—', items: [] }));
    c.items.push(a);
  }
  const curA = law.articles.find((a) => a.so === cur);
  return parts
    .map(
      (pp) => `<details class="bl-toc-p" ${!curA || curA.phan === pp.phan ? 'open' : ''}><summary>${escapeHtml(pp.phan || 'Phần mở đầu')}</summary>
      ${pp.chuongs
        .map(
          (cc) => `<details class="bl-toc-c" ${curA && cc.items.includes(curA) ? 'open' : ''}><summary>${escapeHtml(cc.ten)}</summary><ul>${cc.items
            .map((a) => `<li><a href="${verHref(law.id, a.so)}" data-so="${escapeHtml(a.so)}" ${a.so === cur ? 'aria-current="true"' : ''}><b>Điều ${escapeHtml(a.so)}.</b> ${escapeHtml(a.ten)}</a></li>`)
            .join('')}</ul></details>`,
        )
        .join('')}</details>`,
    )
    .join('');
}

function articleHtml(law, a) {
  const crumbs = [a.phan, a.chuong ? `Chương ${a.chuong}. ${a.chuongTen}` : '', a.muc].filter(Boolean);
  const sd = (a.suaDoi || []).map((x) => `<span class="badge badge-warning">Sửa đổi bởi ${escapeHtml(x.luat)} (hiệu lực ${fmtIso(x.tu)})</span>`).join(' ');
  return `<article class="bl-article bluat-article" data-bluat-article="${escapeHtml(a.so)}">
    ${crumbs.length ? `<p class="bl-crumbs">${crumbs.map((c) => `<span>${escapeHtml(c)}</span>`).join('<span aria-hidden="true">›</span>')}</p>` : ''}
    <h2 class="bl-title" data-no-law-link>Điều ${escapeHtml(a.so)}. ${escapeHtml(a.ten)}</h2>
    ${sd ? `<p class="bluat-badges">${sd}</p>` : ''}
    <section class="bl-vb" aria-label="Nội dung điều luật">${a.vb.map((l) => `<p${lineClass(l) ? ` class="${lineClass(l)}"` : ''}>${escapeHtml(l)}</p>`).join('') || '<p class="bl-none">(Không có nội dung)</p>'}</section>
    ${a.chuThich?.length ? `<details class="bluat-notes"><summary>Chú thích hợp nhất (${a.chuThich.length})</summary><ol>${a.chuThich.map((n) => `<li>${escapeHtml(n)}</li>`).join('')}</ol></details>` : ''}
  </article>`;
}

export function render(ctx, params = []) {
  const root = ctx.view;
  let date = isoDate(store.get(DATE_KEY, ''));
  let xetXu = isoDate(store.get(XX_KEY, ''));
  let token = 0;

  const want = () => {
    const id = versionById(params[0]) ? params[0] : (date && versionAt(date)?.id) || store.get(LAST_KEY, {})?.id || 'blhs-2015';
    const so = params[1] ? decodeURIComponent(params[1]) : '';
    return { id, so };
  };

  async function draw() {
    if (isVksRoute(params[0])) return drawVks(ctx, root, params);
    if (params[0] === 'vb') return drawGuide(GUIDE_DOCS.find((d) => d.id === params[1]) || GUIDE_DOCS[0]);
    const my = ++token;
    const { id, so } = want();
    const v = versionById(id);
    const applied = date ? versionAt(date) : null;
    root.innerHTML = `<div class="page bl-page bluat-page">
      <div class="page-head"><div><h1 class="page-title">Bộ luật Hình sự <em>các thời kỳ</em></h1>
        <p class="page-sub">Nguyên văn BLHS 1985, 1999, 2015 và BLHS 2026 — nhập ngày thực hiện hành vi để mở đúng bộ luật có hiệu lực và điều tương ứng.</p></div>
      </div>
      <form class="bluat-bar panel" data-bluat-form onsubmit="return false">
        <label class="field"><span class="label">Ngày thực hiện hành vi</span><input class="input" type="date" data-bluat-date value="${date}" min="1986-01-01" /></label>
        <label class="field"><span class="label">Ngày giải quyết (để trống: hôm nay)</span><input class="input" type="date" data-bluat-xx value="${xetXu}" /></label>
        <p class="bluat-applied" data-bluat-applied>${
          date
            ? applied
              ? `Áp dụng: <strong>${escapeHtml(applied.ten)}</strong>`
              : `<span class="muted">Trước ngày 01/01/1986 — chưa có văn bản trong phần mềm.</span>`
            : '<span class="muted">Chưa nhập ngày — đang xem theo bộ luật bạn chọn.</span>'
        }</p>
      </form>
      <div class="bluat-vers seg" role="group" aria-label="Chọn bộ luật">${LAW_VERSIONS.map(
        (x) => `<a class="bluat-ver" href="${verHref(x.id, '')}" data-bluat-ver="${x.id}" aria-pressed="${x.id === id}"><strong>${escapeHtml(x.ngan)}</strong><small>${fmtIso(x.tu)} – ${x.den ? fmtIso(x.den) : 'nay'}</small>${applied?.id === x.id ? '<span class="badge badge-accent">Theo ngày</span>' : ''}</a>`,
      ).join('')}</div>
      ${guideLinksHtml('')}
      <div class="bl-layout">
        <details class="bl-toc-wrap" ${matchMedia('(max-width: 900px)').matches && so ? '' : 'open'}><summary class="bl-toc-head">${icon('layers', 'ic-sm')}Mục lục ${escapeHtml(v.ngan)}</summary>
          <label class="bl-search">${icon('search', 'ic-sm')}<input class="input input-sm" type="search" placeholder="Số điều hoặc từ khóa (không dấu được)…" data-bluat-q aria-label="Tìm trong ${escapeHtml(v.ngan)}" /></label>
          <nav class="bl-toc" aria-label="Mục lục" data-bluat-toc><p class="hint">Đang tải ${escapeHtml(v.ngan)}…</p></nav>
        </details>
        <div class="bl-main" data-bluat-main><p class="hint">Đang tải nguyên văn ${escapeHtml(v.ten)}…</p></div>
      </div>
    </div>`;
    bindTop();
    let law;
    try {
      law = await loadVersion(id);
    } catch (e) {
      if (my !== token) return;
      $('[data-bluat-main]', root).innerHTML = `<div class="empty"><div class="empty-icon">${icon('alert', 'ic-lg')}</div><h3>Không tải được ${escapeHtml(v.ngan)}</h3><p>${escapeHtml(e.message)} — kiểm tra kết nối hoặc cập nhật ứng dụng, rồi tải lại trang.</p></div>`;
      return;
    }
    if (my !== token) return;
    const art = law.articles.find((a) => a.so === so) || null;
    $('[data-bluat-toc]', root).innerHTML = tocHtml(law, art?.so);
    const main = $('[data-bluat-main]', root);
    if (!art) {
      main.innerHTML = `${lawInfoHtml(law)}${so ? `<p class="note warn">${icon('alert', 'ic-sm')}<span>${escapeHtml(v.ngan)} không có Điều ${escapeHtml(so)}${law.baiBo?.length ? ' (có thể thuộc chương đã bị bãi bỏ)' : ''} — chọn điều trong mục lục.</span></p>` : '<p class="hint">Chọn một điều trong mục lục, hoặc gõ số điều vào ô tìm.</p>'}`;
      return;
    }
    store.set(LAST_KEY, { id, so: art.so });
    main.innerHTML = `${navHtml(law, art)}${articleHtml(law, art)}<div data-bluat-cv></div><div data-bluat-time></div><div data-bluat-map></div>${navHtml(law, art)}`;
    $('[data-bluat-toc] [aria-current="true"]', root)?.scrollIntoView({ block: 'center' });
    if (law.id === 'blhs-2026') fillCv(art, my);
    fillTime(law, art, my);
    fillMap(law, art, my);
  }

  function guideLinksHtml(cur) {
    return `<nav class="bluat-guides" aria-label="Văn bản thi hành, hướng dẫn"><span class="muted">Văn bản thi hành, hướng dẫn:</span>${GUIDE_DOCS.map(
      (d) => `<a href="#bo-luat/vb/${d.id}" data-bluat-guide="${d.id}"${d.id === cur ? ' aria-current="page"' : ''}>${escapeHtml(d.ngan)}</a>`,
    ).join('')}<a href="#bo-luat/vks" data-bluat-vks>Phối hợp với Viện kiểm sát (${VKS_DOCS.length} văn bản)</a></nav>`;
  }

  /** Điều BLHS 2026 nằm trong danh sách của Công văn 732/TANDTC-PC (áp dụng từ 03/12/2026). */
  async function fillCv(art, my) {
    const items = await cv732Items(art.so).catch(() => []);
    const death = DEATH_REMOVED_2026.includes(art.so);
    const box = $('[data-bluat-cv]', root);
    if (my !== token || !box || (!items.length && !death)) return;
    const li = [];
    if (death) li.push(`Tội có hình phạt tử hình bị bỏ (mục I.1, I.2): kể từ 03/12/2026 không áp dụng hình phạt tử hình; án tử hình đã tuyên chưa thi hành được chuyển thành tù chung thân.`);
    for (const it of items) li.push(it.pl === 'I' ? `Phụ lục I, mục ${it.stt} — ${it.ten}: ${it.dan} bổ sung trường hợp loại trừ trách nhiệm hình sự, áp dụng từ 03/12/2026.` : `Phụ lục II, mục ${it.stt} — ${it.ten}: ${it.dan} thay đổi yếu tố cấu thành tội phạm; hành vi trước 01/3/2027 không còn cấu thành tội phạm theo quy định này thì không xử lý hình sự từ 03/12/2026.`);
    box.innerHTML = `<section class="bluat-time bluat-cv"><h3>Công văn 732/TANDTC-PC</h3><ul class="bluat-notes-list">${li.map((t) => `<li class="lv-canh">${icon('alert', 'ic-sm')}<span>${escapeHtml(t)}</span></li>`).join('')}</ul><p class="hint"><a href="#bo-luat/vb/cv-732-2026">Đọc nguyên văn công văn và phụ lục</a></p></section>`;
  }

  /** #bo-luat/vb/<id>: nghị quyết thi hành, công văn hướng dẫn. */
  async function drawGuide(doc) {
    const my = ++token;
    root.innerHTML = `<div class="page bl-page bluat-page">
      <div class="page-head"><div><h1 class="page-title">${escapeHtml(doc.ngan)}</h1><p class="page-sub">${escapeHtml(doc.moTa)}.</p></div>
        <a class="btn" href="#bo-luat">${icon('chevron-left', 'ic-sm')}BLHS các thời kỳ</a></div>
      ${guideLinksHtml(doc.id)}
      <div class="bluat-doc" data-bluat-doc><p class="hint">Đang tải ${escapeHtml(doc.ngan)}…</p></div>
    </div>`;
    let d;
    try {
      d = await loadGuide(doc.id);
    } catch (e) {
      if (my === token) $('[data-bluat-doc]', root).innerHTML = `<div class="empty"><div class="empty-icon">${icon('alert', 'ic-lg')}</div><h3>Không tải được ${escapeHtml(doc.ngan)}</h3><p>${escapeHtml(e.message)} — kiểm tra kết nối hoặc cập nhật ứng dụng, rồi tải lại trang.</p></div>`;
      return;
    }
    if (my !== token) return;
    const head = `<section class="bluat-info"><h2>${escapeHtml(d.ten)}</h2><p>${escapeHtml(d.so)}</p><p>Hiệu lực: ${fmtIso(d.tu)}${d.den ? ` – ${fmtIso(d.den)}` : ''}.</p>${d.ghiChu ? `<p class="hint">${escapeHtml(d.ghiChu)}</p>` : ''}<p class="hint">Nguồn: ${escapeHtml(d.nguon)}.</p></section>`;
    const art2026 = (so) => `<a href="${verHref('blhs-2026', so)}">${escapeHtml(so)}</a>`;
    const linkCite = (t) => escapeHtml(t).replace(/(Điều\s+)(\d{1,3})/gu, (m, a, n) => `${a}<a href="${verHref('blhs-2026', n)}">${n}</a>`);
    let body;
    if (d.loai === 'cong-van') {
      body = `<article class="bl-article bluat-article"><section class="bl-vb">${d.vb.map((l) => `<p${lineClass(l) ? ` class="${lineClass(l)}"` : ''}>${escapeHtml(l)}</p>`).join('')}</section>
        <p class="bluat-sign">${d.ky.map(escapeHtml).join('<br>')}</p></article>
        ${d.phuLuc
          .map(
            (p, i) => `<section class="bluat-map bluat-pl"><h3>Phụ lục ${i ? 'II' : 'I'}. ${escapeHtml((p.ten.charAt(0) + p.ten.slice(1).toLowerCase()).replace(/bộ luật hình sự/g, 'Bộ luật Hình sự'))}</h3><p class="hint">${escapeHtml(p.moTa.replace(/TỐI CAO/g, 'tối cao'))} — ${p.items.length} mục.</p>
            <div class="tt-table-wrap"><table class="cf-table"><thead><tr><th class="num">Số</th><th>Tội danh, quy định</th><th>Điều BLHS 2026</th><th>Nội dung</th></tr></thead><tbody>${p.items
              .map((it) => `<tr><td class="num">${it.stt}</td><td>${escapeHtml(it.ten)}</td><td>${linkCite(it.dan)}${it.dieu.length > 1 ? ` <span class="muted">(${it.dieu.map(art2026).join(', ')})</span>` : ''}</td><td><details><summary>Xem trích dẫn</summary>${it.trich.map((t) => `<p>${escapeHtml(t)}</p>`).join('')}</details></td></tr>`)
              .join('')}</tbody></table></div></section>`,
          )
          .join('')}`;
    } else body = d.articles.map((a) => articleHtml(d, a)).join('');
    $('[data-bluat-doc]', root).innerHTML = head + body;
  }

  function lawInfoHtml(law) {
    return `<section class="bluat-info"><h2>${escapeHtml(law.ten)}</h2><p>${escapeHtml(law.so)}</p><p>Hiệu lực: ${fmtIso(law.tu)} – ${law.den ? fmtIso(law.den) : 'nay'}. ${law.soDieu} điều.</p>${law.ghiChu ? `<p class="hint">${escapeHtml(law.ghiChu)}</p>` : ''}<p class="hint">Nguồn: ${escapeHtml(law.nguon)}.</p></section>`;
  }

  function navHtml(law, a) {
    const i = law.articles.indexOf(a);
    const prev = law.articles[i - 1];
    const next = law.articles[i + 1];
    const link = (x, dir) => (x ? `<a class="btn btn-sm" href="${verHref(law.id, x.so)}">${dir === 'prev' ? `${icon('chevron-left', 'ic-sm')}Điều ${escapeHtml(x.so)}` : `Điều ${escapeHtml(x.so)}${icon('arrow-right', 'ic-sm')}`}</a>` : '<span></span>');
    return `<nav class="bl-nav" aria-label="Chuyển điều">${link(prev, 'prev')}${link(next, 'next')}</nav>`;
  }

  /** "Áp dụng theo thời điểm": điều áp dụng tại ngày hành vi + quy định có lợi tại ngày giải quyết. */
  async function fillTime(law, art, my) {
    const box = $('[data-bluat-time]', root);
    if (!box) return;
    if (!date) {
      box.innerHTML = `<section class="bluat-time"><h3>Áp dụng theo thời điểm</h3><p class="hint">Nhập <strong>ngày thực hiện hành vi</strong> ở trên để biết bộ luật và điều áp dụng, các sửa đổi phát sinh sau hành vi và quy định có lợi (Điều 7; Nghị quyết 54/2026/QH16).</p></section>`;
      return;
    }
    box.innerHTML = '<section class="bluat-time"><h3>Áp dụng theo thời điểm</h3><p class="hint">Đang đối chiếu…</p></section>';
    try {
      const f = await favorableNotes(art.so, date, { fromId: law.id, xetXu });
      if (my !== token) return;
      const ap = f.applied;
      const other = ap.article && ap.version && ap.version.id !== law.id;
      const notes = [...ap.notes, ...f.notes];
      box.innerHTML = `<section class="bluat-time"><h3>Áp dụng theo thời điểm</h3>
        ${other ? `<p class="note">${icon('arrow-right', 'ic-sm')}<span>Ngày ${fmtIso(date)} thuộc thời kỳ <strong>${escapeHtml(ap.version.ngan)}</strong>: điều tương ứng là <a href="${verHref(ap.version.id, ap.so)}" data-bluat-open><strong>Điều ${escapeHtml(ap.so)}. ${escapeHtml(ap.article.ten)}</strong></a>.</span></p>` : ''}
        <ul class="bluat-notes-list">${notes
          .map((n) => `<li class="lv-${n.level}">${icon(LEVEL[n.level]?.[0] || 'info', 'ic-sm')}<span><span class="badge ${n.level === 'canh' ? 'badge-warning' : n.level === 'dung' ? 'badge-success' : ''}">${LEVEL[n.level]?.[1] || ''}</span> ${escapeHtml(n.text)}${n.alt ? ` <a href="${verHref(n.alt.id, n.alt.so)}">Xem nội dung trước sửa đổi</a>` : ''}</span></li>`)
          .join('')}</ul>
        ${f.compare.length ? `<h4>So sánh khung hình phạt với văn bản có hiệu lực sau</h4><ul class="bluat-cmp">${f.compare.map((c) => `<li>${c.so ? `<a href="${verHref(c.version.id, c.so)}">${escapeHtml(c.version.ngan)} Điều ${escapeHtml(c.so)}</a>` : escapeHtml(c.version.ngan)}: ${escapeHtml(c.text.replace(/^[^:]+:\s*/, ''))}${c.pending ? ' <span class="badge">Chưa có hiệu lực</span>' : ''}</li>`).join('')}</ul>` : ''}
      </section>`;
    } catch (e) {
      if (my === token) box.innerHTML = `<section class="bluat-time"><h3>Áp dụng theo thời điểm</h3><p class="note warn">${escapeHtml(e.message)}</p></section>`;
    }
  }

  /** Bảng đối chiếu: điều tương ứng trong từng bộ luật. */
  async function fillMap(law, art, my) {
    const box = $('[data-bluat-map]', root);
    if (!box) return;
    try {
      const map = await loadMap();
      const rows = [];
      for (const x of LAW_VERSIONS) {
        const m = mapNumber(map, law.id, art.so, x.id);
        let a = null;
        if (m) {
          const L = await loadVersion(x.id);
          a = L.articles.find((y) => y.so === m.so) || null;
        }
        rows.push({ x, m, a });
      }
      if (my !== token) return;
      box.innerHTML = `<section class="bluat-map"><h3>Đối chiếu các bộ luật</h3>
        <div class="tt-table-wrap"><table class="cf-table"><thead><tr><th>Bộ luật</th><th>Hiệu lực</th><th>Điều tương ứng</th><th>Khung cao nhất</th></tr></thead><tbody>${rows
          .map(({ x, m, a }) => {
            const cur = x.id === law.id;
            const fs = a ? frameSummary(a) : null;
            return `<tr${cur ? ' aria-current="true" class="cur"' : ''}><td>${escapeHtml(x.ngan)}${date && versionAt(date)?.id === x.id ? ' <span class="badge badge-accent">Theo ngày</span>' : ''}</td><td class="num">${fmtIso(x.tu)} – ${x.den ? fmtIso(x.den) : 'nay'}</td><td>${
              a ? `${cur ? `<strong>Điều ${escapeHtml(a.so)}</strong>` : `<a href="${verHref(x.id, a.so)}">Điều ${escapeHtml(a.so)}</a>`}. ${escapeHtml(a.ten)}${m.kiemTra ? ` <span class="badge badge-warning" title="Đối chiếu tự động, độ khớp ${Math.round(m.diem * 100)}%">Kiểm tra</span>` : ''}${m.gop ? ' <span class="badge">Gộp nhiều tội</span>' : ''}` : '<span class="muted">—</span>'
            }</td><td>${fs?.max ? escapeHtml(penaltyText(fs.max.p)) : '<span class="muted">—</span>'}</td></tr>`;
          })
          .join('')}</tbody></table></div>
        <p class="hint">Đối chiếu tự động theo tên điều và khoản 1; điều đánh dấu “Kiểm tra” cần đối chiếu nguyên văn trước khi trích dẫn.</p></section>`;
    } catch (e) {
      if (my === token) box.innerHTML = `<p class="note warn">${escapeHtml(e.message)}</p>`;
    }
  }

  function search(law, q) {
    const main = $('[data-bluat-main]', root);
    const t = q.trim();
    if (!t) return draw();
    const num = /^(?:điều\s*)?(\d{1,3}[a-zđ]?)$/iu.exec(t);
    if (num) {
      const a = law.articles.find((x) => x.so === num[1].toLowerCase());
      if (a) return ctx.navigate(verHref(law.id, a.so));
    }
    const toks = tokens(t);
    const res = [];
    for (const a of law.articles) {
      const ft = foldKeep(a.ten);
      const inName = toks.every((k) => matchAt(ft, k).length);
      const line = inName ? '' : a.vb.find((l) => toks.every((k) => matchAt(foldKeep(l), k).length));
      if (inName || line) res.push({ a, line, rank: inName ? 0 : 1 });
      if (res.length >= 120) break;
    }
    res.sort((x, y) => x.rank - y.rank);
    main.innerHTML = `<div class="bl-results"><h2>${res.length ? `${res.length >= 120 ? 'Hơn 120' : res.length} điều có “${escapeHtml(t)}” trong ${escapeHtml(versionById(law.id).ngan)}` : `Không thấy “${escapeHtml(t)}” trong ${escapeHtml(versionById(law.id).ngan)}`}</h2>
      <ul>${res.map((r) => `<li><a href="${verHref(law.id, r.a.so)}"><b>Điều ${escapeHtml(r.a.so)}.</b> ${escapeHtml(r.a.ten)}</a>${r.line ? `<p>${escapeHtml(r.line.slice(0, 220))}</p>` : ''}</li>`).join('')}</ul></div>`;
  }

  function bindTop() {
    const onDate = () => {
      date = isoDate($('[data-bluat-date]', root).value);
      xetXu = isoDate($('[data-bluat-xx]', root).value);
      store.set(DATE_KEY, date);
      store.set(XX_KEY, xetXu);
      const { id, so } = want();
      const ap = date ? versionAt(date) : null;
      // Đổi sang bộ luật (và bản) áp dụng tại ngày đã nhập, mở điều tương ứng — kể cả nguyên văn trước khi bị bãi bỏ.
      if (ap && so) {
        lawAt(so, date, { fromId: id })
          .then((r) => {
            if (r.article) return r.version.id === id && r.so === so ? draw() : ctx.navigate(verHref(r.version.id, r.so));
            if (ap.id !== id) ctx.navigate(verHref(ap.id, ''));
            else draw();
            toast(`${ap.ngan} không có điều tương ứng với Điều ${so} (${versionById(id).ngan}) — chọn trong mục lục`, { type: 'info', timeout: 6000 });
          })
          .catch((e) => toast(e.message, { type: 'error' }));
      } else if (ap && ap.id !== id) ctx.navigate(verHref(ap.id, ''));
      else draw();
    };
    $('[data-bluat-date]', root).addEventListener('change', onDate);
    $('[data-bluat-xx]', root).addEventListener('change', onDate);
    const q = $('[data-bluat-q]', root);
    q.addEventListener(
      'input',
      debounce(async () => {
        const law = await loadVersion(want().id).catch(() => null);
        if (law) search(law, q.value);
      }, 250),
    );
    q.addEventListener('keydown', async (e) => {
      if (e.key !== 'Enter') return;
      const law = await loadVersion(want().id).catch(() => null);
      if (law) search(law, q.value);
    });
  }

  draw();
}
