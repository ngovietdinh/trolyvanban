// Thư viện pháp luật (#thu-vien): toàn bộ văn bản phục vụ điều tra, chia theo chuyên ngành, đọc nguyên văn từng điều.
//   #thu-vien                     bảng chuyên ngành, ô tìm cả thư viện
//   #thu-vien/<chuyên ngành>      văn bản của một chuyên ngành; ?muc=toi tội danh, ?muc=viec việc cần làm và mẫu
//   #thu-vien/vb/<mã>[/<điều>]    đọc văn bản hoặc một điều
//   #thu-vien/toi[/<điều BLHS>]   văn bản nên xem theo tội danh
// Tìm: gõ là ra ngay văn bản, điều (theo tên) và tội danh; Enter / nút Tìm quét thêm trong nguyên văn (library-search.js).
import { $, $$, icon, toast, escapeHtml, copyText } from '../ui.js';
import { hashQuery, setHashQuery, withQuery, lineOfRef, searchArticles } from '../legal/law-search.js';
import { searchBarHtml, bindSearchBar, resultsHtml, markIn } from './law-search-bar.js';
import { loadCatalog, loadTitles, loadDoc, dataUrl, statusOf, matchDocs, splitRef, weightOf, unitLabel, citation } from '../legal/library.js';
import { VIEC, loadSuggest } from '../legal/suggest.js';
import { searchLibrary } from '../legal/library-search.js';
import { rank, prepare, parseQuery, markQuery } from '../legal/library-rank.js';
import { loadVersion, fmtIso } from '../legal/law-versions.js';
import { findCrime } from '../legal/engine.js';
import { fillGuide, fillMauOfDieu, fieldPanelHtml, fieldCount } from './apply-guide.js';

const LOAI = [
  ['bo-luat', 'Bộ luật'],
  ['luat', 'Luật'],
  ['phap-lenh', 'Pháp lệnh'],
  ['nghi-quyet', 'Nghị quyết'],
  ['nghi-dinh', 'Nghị định'],
  ['ttlt', 'Thông tư liên tịch'],
  ['thong-tu', 'Thông tư'],
  ['cong-van', 'Công văn'],
];
const enc = encodeURIComponent;

/** Đường dẫn đọc một văn bản / một điều. Văn bản đã có trang riêng (BLHS, nghị quyết, TTLT phối hợp VKS) mở ở trang đó. */
export function docHref(doc, so = '', q = '', extra = {}) {
  const tail = so ? `/${enc(so)}` : '';
  if (doc.kho !== 'luat') return withQuery(`#thu-vien/vb/${doc.id}${tail}`, q, extra);
  if (/^(blhs|ttlt)-/.test(doc.id)) return withQuery(`#bo-luat/${doc.id}${tail}`, q, extra);
  return withQuery(`#bo-luat/vb/${doc.id}`, q, { a: so, ...extra });
}
const toiHref = (so = '') => `#thu-vien/toi${so ? `/${enc(so)}` : ''}`;
const lineClass = (t) => (/^\d{1,2}[a-zđ]?\s*[.-]\s/.test(t) ? 'k' : /^[a-zđ]\d?\)\s/.test(t) ? 'd' : '');

export function statusHtml(doc, { quiet = false } = {}) {
  const s = statusOf(doc);
  if (s.k === 'dang') return quiet ? '' : `<span class="tv-st">${s.nhan}</span>`;
  const cls = s.k === 'het' || s.k === 'ngung' ? 'badge-danger' : s.k === 'chua' ? 'badge-warning' : '';
  return `<span class="badge ${cls}">${escapeHtml(s.nhan)}</span>`;
}

function head(title, sub, back = '') {
  return `<div class="page-head"><div><h1 class="page-title">${title}</h1><p class="page-sub">${sub}</p></div>${back}</div>`;
}
const shell = (key, inner) => `<div class="page bl-page bluat-page tv-page" data-no-law-link data-tv="${escapeHtml(key)}">${inner}</div>`;
const errorHtml = (what, e) => `<div class="empty"><div class="empty-icon">${icon('alert', 'ic-lg')}</div><h3>Không tải được ${escapeHtml(what)}</h3><p>${escapeHtml(e.message)} — kiểm tra kết nối hoặc cập nhật ứng dụng, rồi tải lại trang.</p></div>`;
const backTo = (href, label) => `<a class="btn" href="${href}">${icon('chevron-left', 'ic-sm')}${escapeHtml(label)}</a>`;

export function render(ctx, params = []) {
  const root = ctx.view;
  let dead = false;
  const alive = () => !dead && root.isConnected;
  const stops = [];
  const at = { ctx, root, alive, stops };
  (async () => {
    root.innerHTML = shell('dang-tai', `${head('Thư viện pháp luật', 'Đang tải danh mục văn bản…')}`);
    let cat;
    try {
      cat = await loadCatalog();
    } catch (e) {
      if (alive()) root.innerHTML = shell('loi', `${head('Thư viện pháp luật', 'Nguyên văn các văn bản phục vụ điều tra, chia theo chuyên ngành.')}${errorHtml('danh mục văn bản', e)}`);
      return;
    }
    if (!alive()) return;
    const p = params.map((x) => decodeURIComponent(x));
    if (p[0] === 'vb') return drawDoc(at, cat, p[1], p[2] || '');
    if (p[0] === 'toi') return drawToi(at, cat, p[1] || '');
    const lv = cat.linhVuc.find((x) => x.id === p[0]);
    return lv ? drawField(at, cat, lv) : drawHome(at, cat);
  })();
  return () => {
    dead = true;
    stops.forEach((f) => f());
  };
}

/* ---------------- Trang đầu, trang chuyên ngành ---------------- */

const only = (docs, id) => docs.filter((d) => d.lv === id);
const HINT = 'Gõ tên hoặc số văn bản (luật đất đai, 168/2024), điều luật (điều 228 luật đất đai) hay nội dung (xả thải, hóa đơn khống) — không dấu được. Bấm Tìm để quét cả nguyên văn.';

function drawHome(at, cat) {
  const { root } = at;
  const n = cat.docs.length;
  const arts = cat.docs.reduce((s, d) => s + d.soDieu, 0);
  root.innerHTML = shell(
    'home',
    `${head('Thư viện pháp luật', `Nguyên văn ${n} văn bản, ${arts.toLocaleString('vi-VN')} điều, chia theo ${cat.linhVuc.length} chuyên ngành. Cập nhật đến ${fmtIso(cat.capNhat)}.`, `<a class="btn" href="${toiHref()}">${icon('gavel', 'ic-sm')}Xem theo tội danh</a>`)}
    ${searchBarHtml({ placeholder: 'Tìm trong cả thư viện…', value: hashQuery().get('q') || '', label: 'Tìm trong Thư viện pháp luật', hint: HINT })}
    <div class="ls-res-box" data-tv-res></div>
    <div class="tt-table-wrap" data-tv-fields><table class="cf-table tv-fields">
      <thead><tr><th>Chuyên ngành</th><th>Gồm có</th><th class="num-r">Văn bản</th></tr></thead>
      <tbody>${cat.linhVuc
        .map((v) => `<tr><td><a href="#thu-vien/${v.id}" data-tv-lv="${v.id}">${escapeHtml(v.ten)}</a></td><td>${escapeHtml(v.moTa)}</td><td class="num">${only(cat.docs, v.id).length}</td></tr>`)
        .join('')}</tbody></table></div>`,
  );
  bindLibrarySearch(at, cat, null);
}

function docRow(d) {
  const small = d.moTa ? `<small>${escapeHtml(d.moTa)}</small>` : '';
  const so = d.so && !d.ten.includes(d.so) ? `<span class="tv-so">${escapeHtml(d.so)}</span>` : '';
  return `<tr data-tv-doc="${escapeHtml(d.id)}"><td><a href="${docHref(d)}">${escapeHtml(d.ten)}</a> ${so}${small}${d.quet ? '<small class="tv-quet">Nhận dạng từ bản quét, cần đối chiếu bản gốc</small>' : ''}</td><td class="num">${d.tu ? fmtIso(d.tu) : '—'}</td><td>${statusHtml(d)}</td><td class="num">${d.soDieu || '—'}</td></tr>`;
}

export function docsTable(docs) {
  const rank = { dang: 0, sap: 0, chua: 1, ngung: 2, het: 2 };
  return `<div class="tt-table-wrap"><table class="cf-table tv-docs"><thead><tr><th>Văn bản</th><th class="num-r">Hiệu lực từ</th><th>Tình trạng</th><th class="num-r">Số điều</th></tr></thead><tbody>${LOAI.map(([id, ten]) => {
    const g = docs.filter((d) => d.loai === id);
    if (!g.length) return '';
    g.sort((a, b) => rank[statusOf(a).k] - rank[statusOf(b).k]);
    return `<tr class="cf-cap"><th colspan="4" scope="colgroup">${ten} (${g.length})</th></tr>${g.map(docRow).join('')}`;
  }).join('')}</tbody></table></div>`;
}

function drawField(at, cat, lv) {
  const { root } = at;
  const docs = only(cat.docs, lv.id);
  const n = fieldCount(lv.id);
  const mucs = [['', 'Văn bản', docs.length], ['toi', 'Tội danh', n.toi], ['viec', 'Việc và mẫu', n.viec]];
  const xin = hashQuery().get('muc') || '';
  const muc = xin === 'toi' || xin === 'viec' ? xin : '';
  root.innerHTML = shell(
    lv.id,
    `${head(escapeHtml(lv.ten), `${escapeHtml(lv.moTa)}. ${docs.length} văn bản.`, backTo('#thu-vien', 'Thư viện pháp luật'))}
    ${searchBarHtml({ placeholder: `Tìm trong ${docs.length} văn bản của chuyên ngành…`, value: hashQuery().get('q') || '', label: `Tìm trong chuyên ngành ${lv.ten}`, hint: '', extra: `<a class="btn btn-ghost" href="#thu-vien" data-tv-all>Tìm cả thư viện</a>` })}
    <div class="ls-res-box" data-tv-res></div>
    <div class="bl-layout tv-layout">
      <details class="bl-toc-wrap" ${matchMedia('(max-width: 900px)').matches ? '' : 'open'}><summary class="bl-toc-head">${icon('layers', 'ic-sm')}Chuyên ngành</summary>
        <nav class="bl-toc" aria-label="Chuyên ngành"><ul class="tv-lv">${cat.linhVuc.map((v) => `<li><a href="#thu-vien/${v.id}${muc ? `?muc=${muc}` : ''}"${v.id === lv.id ? ' aria-current="true"' : ''}><span>${escapeHtml(v.ten)}</span><span class="num">${only(cat.docs, v.id).length}</span></a></li>`).join('')}</ul></nav>
      </details>
      <div class="bl-main">
        <nav class="tv-mucs" aria-label="Nội dung chuyên ngành">${mucs.map(([id, ten, so]) => `<a href="#thu-vien/${lv.id}${id ? `?muc=${id}` : ''}"${id === muc ? ' aria-current="page"' : ''}>${ten} <span class="num">${so}</span></a>`).join('')}</nav>
        <div data-tv-muc>${muc ? '<p class="hint">Đang tải…</p>' : docsTable(docs)}</div>
      </div>
    </div>`,
  );
  if (muc) {
    const box = $('[data-tv-muc]', root);
    fieldPanelHtml(lv, muc).then(
      (html) => box.isConnected && (box.innerHTML = html),
      (e) => box.isConnected && (box.innerHTML = errorHtml(muc === 'toi' ? 'danh sách tội danh' : 'việc cần làm', e)),
    );
  }
  bindLibrarySearch(at, cat, lv);
}

/* ---------------- Tìm ---------------- */

const crimesOf = (blhs, rel, q) => {
  const r = rank(blhs.articles.filter((a) => rel[a.so]).map((a) => prepare(a.ten, [], { so: a.so })), q);
  return r.loose ? [] : r.results.slice(0, 3).map((x) => x.a);
};
/** Đoạn trích quanh chỗ khớp đầu tiên của một dòng dài. */
function snippet(s, Q, span = 260) {
  if (s.length <= span) return s;
  const i = markQuery(s, Q, (x) => x).indexOf('<mark>');
  const from = i < span * 0.6 ? 0 : s.lastIndexOf(' ', i - 80) + 1;
  return `${from ? '… ' : ''}${s.slice(from, from + span)}…`;
}

function bindLibrarySearch(at, cat, lv) {
  const { root, alive, stops, ctx } = at;
  const out = $('[data-tv-res]', root);
  const muc = (lv && hashQuery().get('muc')) || ''; // mục đang mở của chuyên ngành: giữ trên URL khi tìm
  const scope = lv ? only(cat.docs, lv.id) : cat.docs;
  const scopeName = lv ? `chuyên ngành ${lv.ten}` : 'cả thư viện';
  const readable = scope.filter((d) => d.soDieu);
  const mb = Math.max(1, Math.round((readable.reduce((s, d) => s + (d.kb || 150), 0) / 1024) * 0.22));
  let titles = null;
  let names = null; // tên mọi điều trong phạm vi, đã bỏ dấu sẵn
  let rel = null;
  let blhs = null;
  let n = 0;
  let stop = null;
  stops.push(() => stop?.());

  const quickHtml = (q, full = false) => {
    const top = full ? 4 : 8;
    const Q = parseQuery(q);
    const mk = (s) => markQuery(s, Q, escapeHtml);
    const ref = splitRef(q);
    const parts = [];
    const byName = matchDocs(scope, ref ? ref.rest : q);
    if (ref?.rest && titles) {
      // "điều 228 luật đất đai" → mở thẳng điều đó ở các văn bản khớp tên.
      const hits = byName
        .map(({ doc }) => ({ doc, t: (titles[doc.id] || []).find((x) => x[0].toLowerCase() === ref.so) }))
        .filter((x) => x.t)
        .slice(0, 6);
      if (hits.length)
        parts.push(
          `<h3>Điều luật</h3><ul>${hits.map(({ doc, t }) => `<li><a href="${docHref(doc, t[0], '', { k: ref.khoan, d: ref.diem })}" data-tv-hit><b>Điều ${escapeHtml(t[0])}.</b> ${escapeHtml(t[1])}</a><small>${escapeHtml(doc.ten)} ${statusHtml(doc, { quiet: true })}</small></li>`).join('')}</ul>`,
        );
    } else if (!ref) {
      if (byName.length)
        parts.push(
          `<h3>Văn bản</h3><ul>${byName
            .slice(0, top)
            .map(({ doc }) => `<li><a href="${docHref(doc)}" data-tv-hit><b>${mk(doc.ten)}</b>${doc.moTa ? ` ${mk(doc.moTa)}` : ''}</a><small>${doc.so && !doc.ten.includes(doc.so) ? `${escapeHtml(doc.so)} ` : ''}${statusHtml(doc, { quiet: true })}</small></li>`)
            .join('')}</ul>${byName.length > top ? `<p class="hint">Còn ${byName.length - top} văn bản khác có tên khớp.</p>` : ''}`,
        );
      const cr = !lv && rel && blhs ? crimesOf(blhs, rel, q) : [];
      if (cr.length)
        parts.push(`<h3>Theo tội danh</h3><ul>${cr.map((a) => `<li><a href="${toiHref(a.so)}"><b>Điều ${escapeHtml(a.so)} BLHS 2015.</b> ${mk(a.ten)}</a><small>${rel[a.so].length} điều nên xem</small></li>`).join('')}</ul>`);
      if (titles && !full) {
        names ||= scope.flatMap((d) => (titles[d.id] || []).map(([so, ten, nhan]) => prepare(ten, [], { so, nhan, doc: d, w: weightOf(d) * (nhan ? 0.7 : 1) })));
        const r = rank(names, q, { weight: (a) => a.w });
        const res = r.loose ? [] : r.results;
        if (res.length)
          parts.push(
            `<h3>Điều có tên khớp</h3>${r.also.length ? `<p class="ls-also">Hiểu là: ${r.also.map((x) => `<b>${escapeHtml(x)}</b>`).join(', ')}</p>` : ''}<ul>${res
              .slice(0, 8)
              .map(({ a }) => `<li><a href="${docHref(a.doc, a.so)}"><b>${escapeHtml(unitLabel(a))}.</b> ${mk(a.ten)}</a><small>${escapeHtml(a.doc.ten)} ${statusHtml(a.doc, { quiet: true })}</small></li>`)
              .join('')}</ul>${res.length > 8 ? `<p class="hint">Còn ${res.length - 8} điều khác có tên khớp — bấm Tìm để xem xếp theo từng văn bản.</p>` : ''}`,
          );
      }
    }
    return parts;
  };

  const fullHtml = (q, u) => {
    const Q = parseQuery(q);
    const mk = (s) => markQuery(snippet(s, Q), Q, escapeHtml);
    const { res } = u;
    const pct = Math.round((u.done / u.of) * 100);
    const prog = u.end ? '' : `<p class="tv-prog" role="status">Đang đọc nguyên văn: ${u.done}/${u.of} văn bản <progress max="100" value="${pct}">${pct}%</progress></p>`;
    const fail = u.end && u.failed.length ? `<p class="note warn">${icon('alert', 'ic-sm')}<span>Chưa tải được ${u.failed.length} văn bản nên kết quả chưa đủ — kiểm tra kết nối rồi bấm Tìm lại.</span></p>` : '';
    const count = res.total ? `${res.total.toLocaleString('vi-VN')} điều trong ${res.docs} văn bản` : u.end ? `Không thấy “${escapeHtml(q)}” trong nguyên văn` : '';
    const more = res.docs > res.groups.length ? `<p class="hint">Hiện ${res.groups.length} văn bản liên quan nhất. Thêm từ khóa hoặc chọn một chuyên ngành để thu hẹp.</p>` : '';
    return `<h3>Trong nguyên văn${count ? `: ${count}` : ''}</h3>${prog}${fail}${res.also?.length ? `<p class="ls-also">Hiểu là: ${res.also.map((x) => `<b>${escapeHtml(x)}</b>`).join(', ')}</p>` : ''}${res.loose ? '<p class="ls-also">Không có điều nào chứa đủ mọi từ đã gõ — dưới đây là kết quả gần đúng nhất.</p>' : ''}${res.groups
      .map((g) => {
        const d = cat.byId.get(g.id);
        return `<section class="tv-grp"><h4><a href="${docHref(d, '', q)}">${escapeHtml(d.ten)}</a> <small>${g.n} điều ${statusHtml(d, { quiet: true })}</small></h4>${d.moTa ? `<p class="hint">${escapeHtml(d.moTa)}</p>` : ''}<ul>${g.items
          .map((x) => `<li><a href="${docHref(d, x.so, q)}"><b>${escapeHtml(unitLabel(x))}.</b> ${mk(x.ten)}</a>${x.line ? `<p>${mk(x.line.replace(/^\| /, ''))}</p>` : ''}</li>`)
          .join('')}</ul></section>`;
      })
      .join('')}${more}`;
  };

  const paint = (q, quick, full, ask) => {
    const none = !quick.length && !full;
    out.innerHTML = `<section class="bl-results ls-results tv-results" aria-live="polite"><h2>“${escapeHtml(q)}” trong ${escapeHtml(scopeName)}</h2>
      ${none ? '<p class="hint">Không có văn bản, điều nào có tên khớp.</p>' : ''}${quick.join('')}
      ${ask ? `<p class="tv-ask"><button class="btn" type="button" data-tv-full>${icon('search', 'ic-sm')}Tìm trong nguyên văn ${readable.length} văn bản</button><span class="hint">Lần đầu tải khoảng ${mb} MB, sau đó dùng lại.</span></p>` : ''}
      <div data-tv-full-out>${full}</div></section>`;
    $('[data-tv-full]', out)?.addEventListener('click', () => run(q, { submit: true }));
  };

  async function run(q, { submit = false } = {}) {
    const my = ++n;
    stop?.();
    const all = $('[data-tv-all]', root);
    if (all) all.href = withQuery('#thu-vien', q);
    root.firstElementChild?.classList.toggle('tv-searching', q.length >= 2);
    if (q.length < 2) {
      out.innerHTML = '';
      if (!q) setHashQuery('', { muc });
      return;
    }
    if (!titles) {
      out.innerHTML = '<p class="hint">Đang tìm…</p>';
      try {
        [titles, rel, blhs] = await Promise.all([loadTitles(), loadSuggest().then((x) => x.map), lv ? null : loadVersion('blhs-2015')]);
      } catch (e) {
        if (my === n && alive()) out.innerHTML = `<p class="note warn">${icon('alert', 'ic-sm')}<span>Không tải được mục lục (${escapeHtml(e.message)}) — kiểm tra kết nối hoặc cập nhật ứng dụng, rồi tìm lại.</span></p>`;
        return;
      }
      if (my !== n || !alive()) return;
    }
    setHashQuery(q, submit ? { nv: '1', muc } : { muc });
    const ref = splitRef(q);
    const quick = quickHtml(q, submit);
    if (ref) {
      if (!ref.rest) quick.push(`<p class="hint">Gõ thêm tên văn bản để mở thẳng, vd. <b>điều ${escapeHtml(ref.so)} luật đất đai</b>.</p>`);
      const first = submit && quick.length && $('[data-tv-hit]', Object.assign(document.createElement('div'), { innerHTML: quick[0] }));
      if (first && at.typed) return ctx.navigate(first.getAttribute('href'));
      return paint(q, quick, '', false);
    }
    if (!submit) return paint(q, quick, '', true);
    paint(q, quick, `<h3>Trong nguyên văn</h3><p class="tv-prog" role="status">Đang đọc nguyên văn ${readable.length} văn bản…</p>`, false);
    const box = $('[data-tv-full-out]', out);
    stop = searchLibrary(q, readable.map((d) => ({ id: d.id, url: dataUrl(d), w: weightOf(d) })), (u) => {
      if (my !== n || !alive()) return;
      box.innerHTML = fullHtml(q, u);
    });
  }
  bindSearchBar(root, (q, o) => {
    at.typed = true;
    run(q, o);
  });
  const h = hashQuery();
  if (h.get('q')) run(h.get('q'), { submit: h.get('nv') === '1' });
}

/* ---------------- Đọc văn bản ---------------- */

/** Liên kết trong nguyên văn: "Điều 12 của Luật này" → điều của chính văn bản; "số 31/2024/QH15" → văn bản có trong thư viện. */
function linkify(html, doc, has, bySo) {
  return html
    .replace(/Điều (\d+[a-zđ]?)(?= (?:của )?(?:Bộ luật|Luật|Pháp lệnh|Nghị quyết|Nghị định|Thông tư liên tịch|Thông tư) này)/g, (m, so) => (has.has(so) ? `<a href="${docHref(doc, so)}">${m}</a>` : m))
    .replace(/(\d{1,4}\/\d{4}\/(?:QH\d+|N[ĐQ]-CP|TT-[A-ZĐ]+|TTLT-[A-ZĐ-]+))/g, (m) => {
      const d = bySo.get(m);
      return d && d.id !== doc.id ? `<a href="${docHref(d)}" title="${escapeHtml(d.ten)}">${m}</a>` : m;
    });
}

function linesHtml(vb, link) {
  const out = [];
  let rows = [];
  const flush = () => {
    if (!rows.length) return;
    const w = Math.max(...rows.map((r) => r.length));
    const cell = (c, tag) => `<${tag}>${link(escapeHtml(c)).replace(/\n/g, '<br>')}</${tag}>`;
    const [h, ...rest] = rows;
    const headLike = rest.length && h.length === w && h.every((c) => c && c.length < 90);
    const tr = (r, tag) => `<tr>${r.map((c, i) => (i === r.length - 1 && r.length < w ? `<${tag} colspan="${w - r.length + 1}">${link(escapeHtml(c)).replace(/\n/g, '<br>')}</${tag}>` : cell(c, tag))).join('')}</tr>`;
    out.push(`<div class="tv-tbl" tabindex="0" role="region" aria-label="Bảng"><table>${headLike ? `<thead>${tr(h, 'th')}</thead>` : ''}<tbody>${(headLike ? rest : rows).map((r) => tr(r, 'td')).join('')}</tbody></table></div>`);
    rows = [];
  };
  vb.forEach((l, i) => {
    if (l.startsWith('| ')) return rows.push(l.slice(2).split(' | '));
    flush();
    const c = lineClass(l);
    out.push(`<p data-l="${i}"${c ? ` class="${c}"` : ''}>${link(escapeHtml(l))}</p>`);
  });
  flush();
  return out.join('') || '<p class="bl-none">(Không có nội dung)</p>';
}

const crumbsOf = (a) => [a.phan, a.chuong ? `Chương ${a.chuong}. ${a.chuongTen}` : '', a.muc].filter(Boolean);
/** before: điều đứng ngay trước khi đọc toàn văn — cùng chương, mục thì không lặp lại dòng chương. */
function articleHtml(a, link, { crimes = '', before = null } = {}) {
  const crumbs = before && crumbsOf(before).join() === crumbsOf(a).join() ? [] : crumbsOf(a);
  const ct = a.ct || a.chuThich;
  return `<article class="bl-article bluat-article tv-article" data-tv-art="${escapeHtml(a.so)}">
    ${crumbs.length ? `<p class="bl-crumbs">${crumbs.map((c) => `<span>${escapeHtml(c)}</span>`).join('<span aria-hidden="true">›</span>')}</p>` : ''}
    <h2 class="bl-title">${escapeHtml(unitLabel(a))}${a.ten && a.ten !== a.nhan ? `. ${escapeHtml(a.ten)}` : ''}</h2>
    <section class="bl-vb" aria-label="Nội dung">${linesHtml(a.vb, link)}</section>
    ${ct?.length ? `<details class="bluat-notes" ${ct.length <= 3 ? 'open' : ''}><summary>Chú thích của bản hợp nhất (${ct.length})</summary><ol>${ct.map((x) => `<li>${link(escapeHtml(x)).replace(/\n/g, '<br>')}</li>`).join('')}</ol></details>` : ''}
    ${crimes}
  </article>`;
}

function tocHtml(doc, d, cur) {
  const groups = [];
  for (const a of d.articles) {
    const key = a.nhan ? 'Phụ lục, biểu mẫu' : a.chuong ? `Chương ${a.chuong}. ${a.chuongTen}` : a.phan || '';
    if (!groups.length || groups[groups.length - 1].key !== key) groups.push({ key, items: [] });
    groups[groups.length - 1].items.push(a);
  }
  const li = (a) => `<li><a href="${docHref(doc, a.so)}"${a.so === cur ? ' aria-current="true"' : ''}><b>${escapeHtml(unitLabel(a))}.</b> ${escapeHtml(a.ten === a.nhan ? '' : a.ten)}</a></li>`;
  const list = (g) => `<ul>${g.items.map(li).join('')}</ul>`;
  if (groups.length < 2) return groups.map(list).join('');
  const small = d.articles.length <= 40;
  return groups
    .map((g) => (g.key ? `<details class="bl-toc-c" ${small || g.items.some((a) => a.so === cur) ? 'open' : ''}><summary>${escapeHtml(g.key)}</summary>${list(g)}</details>` : list(g)))
    .join('');
}

/** Số điều bị khuyết giữa hai điều liền nhau: bản hợp nhất đã bãi bỏ, hoặc bản quét chưa nhận dạng được. */
function gapHtml(doc, a, b) {
  if (!a || a.nhan || b.nhan) return '';
  const x = parseInt(a.so, 10) + 1;
  const y = parseInt(b.so, 10) - 1;
  if (!(y >= x) || !(doc.hn || doc.quet)) return '';
  const so = x === y ? `Điều ${x}` : `Điều ${x} đến Điều ${y}`;
  return `<p class="note">${icon('info', 'ic-sm')}<span>${doc.quet ? `Bản quét chưa nhận dạng được ${so}. Xem trong bản gốc.` : `Bản hợp nhất không in ${so} vì đã được bãi bỏ.`}</span></p>`;
}

let SO = null;
const bySoOf = (cat) => (SO ||= new Map(cat.docs.filter((d) => d.so).map((d) => [d.so, d]).reverse()));

/** Các lần sửa đổi có trong thư viện mà nguyên văn đang đọc chưa ghép vào. */
function suaHtml(doc, cat) {
  const l = (doc.sua || []).map((i) => cat.byId.get(i)).filter(Boolean);
  if (!l.length) return '';
  const ds = l.map((x) => `<a href="${docHref(x)}">${escapeHtml(x.ten)}</a>${statusOf(x).k === 'chua' ? ` (có hiệu lực từ ${fmtIso(x.tu)})` : ''}`).join(', ');
  return `<p class="note warn">${icon('alert', 'ic-sm')}<span>Đã có sửa đổi, bổ sung: ${ds}. Nguyên văn dưới đây chưa ghép các sửa đổi này, cần đọc kèm.</span></p>`;
}

async function drawDoc(at, cat, id, so) {
  const { root, alive } = at;
  const doc = cat.byId.get(id);
  if (!doc) {
    root.innerHTML = shell('khong-co', `${head('Thư viện pháp luật', 'Không có văn bản này trong thư viện.', backTo('#thu-vien', 'Thư viện pháp luật'))}`);
    return;
  }
  if (doc.kho === 'luat') {
    location.replace(docHref(doc, so));
    return;
  }
  const lv = cat.linhVuc.find((x) => x.id === doc.lv);
  const q0 = hashQuery().get('q') || '';
  const sub = doc.moTa || `Số ${doc.so}, ban hành ngày ${fmtIso(doc.ky)}`;
  root.innerHTML = shell(
    `vb-${id}`,
    `${head(escapeHtml(doc.ten), escapeHtml(`${sub}.`), backTo(`#thu-vien/${lv.id}`, lv.ten))}
    ${searchBarHtml({ placeholder: 'Tìm trong văn bản này: số điều hoặc nội dung…', value: q0, label: `Tìm trong ${doc.ten}`, hint: '', extra: `<a class="btn btn-ghost" href="#thu-vien" data-tv-all>Tìm cả thư viện</a>` })}
    <div class="ls-res-box" data-tv-res></div>
    <div class="bl-layout">
      <details class="bl-toc-wrap" ${matchMedia('(max-width: 900px)').matches ? '' : 'open'}><summary class="bl-toc-head">${icon('layers', 'ic-sm')}Mục lục (${doc.soDieu} điều${doc.soPL ? `, ${doc.soPL} phụ lục` : ''})</summary><nav class="bl-toc vks-toc" aria-label="Mục lục" data-tv-toc><p class="hint">Đang tải…</p></nav></details>
      <div class="bl-main" data-tv-main><p class="hint">Đang tải nguyên văn ${escapeHtml(doc.ten)}…</p></div>
    </div>`,
  );
  const main = $('[data-tv-main]', root);
  let d;
  let rel;
  try {
    [d, rel] = await Promise.all([loadDoc(doc), loadSuggest().then((x) => x.map).catch(() => ({}))]);
  } catch (e) {
    if (alive()) main.innerHTML = errorHtml(doc.ten, e);
    return;
  }
  if (!alive()) return;
  const has = new Set(d.articles.map((a) => a.so));
  const bySo = bySoOf(cat);
  const link = (html) => linkify(html, doc, has, bySo);
  const art = so ? d.articles.find((a) => a.so === so) : null;
  $('[data-tv-toc]', root).innerHTML = tocHtml(doc, d, art?.so);
  bindDocSearch(at, doc, d, so);
  const crimes = Object.entries(rel).filter(([, l]) => l.some((x) => x.id === id));
  const warn = [
    doc.quet ? `<p class="note warn">${icon('alert', 'ic-sm')}<span>Nguyên văn được nhận dạng chữ từ bản quét nên có thể còn sai chữ, sai số. Đối chiếu ${doc.url ? `<a href="${escapeHtml(doc.url)}" target="_blank" rel="noopener">bản gốc</a>` : 'bản gốc'} trước khi trích dẫn.</span></p>` : '',
    doc.thay && cat.byId.get(doc.thay) ? `<p class="note ${statusOf(doc).k === 'het' ? 'warn' : ''}">${icon('info', 'ic-sm')}<span>${escapeHtml(statusOf(doc).nhan)}. Văn bản thay thế: <a href="${docHref(cat.byId.get(doc.thay))}">${escapeHtml(cat.byId.get(doc.thay).ten)}</a>.</span></p>` : '',
    statusOf(doc).k === 'chua' ? `<p class="note warn">${icon('info', 'ic-sm')}<span>${escapeHtml(statusOf(doc).nhan)}${doc.luuY ? `, ${escapeHtml(doc.luuY)}` : ''}${cat.docs.find((x) => x.thay === id) ? `. Trước ngày đó áp dụng <a href="${docHref(cat.docs.find((x) => x.thay === id))}">${escapeHtml(cat.docs.find((x) => x.thay === id).ten)}</a>` : ''}.</span></p>` : '',
    suaHtml(doc, cat),
    doc.ghiChu ? `<p class="note${statusOf(doc).k === 'ngung' ? ' warn' : ''}">${icon('info', 'ic-sm')}<span>${escapeHtml(doc.ghiChu)}</span></p>` : '',
  ].join('');

  if (!art) {
    const info = `<section class="bluat-info tv-info">
      <p>Số ${escapeHtml(doc.so)}${doc.ky ? `, ngày ${fmtIso(doc.ky)}` : ''}. ${doc.tu ? `Hiệu lực từ ${fmtIso(doc.tu)}. ` : ''}${statusHtml(doc)}</p>
      ${doc.hn ? `<p>Đọc theo ${escapeHtml(doc.hn.replace(/^V/, 'v'))}.</p>` : ''}
      <p class="hint">Nguồn: ${doc.url ? `<a href="${escapeHtml(doc.url)}" target="_blank" rel="noopener">${escapeHtml(doc.nguon)}</a>` : escapeHtml(doc.nguon)}.</p>
      ${crimes.length ? `<p class="tv-crimes"><span>Dùng khi xem xét tội danh:</span> ${crimes.map(([c]) => `<a href="${toiHref(c)}">Điều ${escapeHtml(c)}</a>`).join(', ')} BLHS 2015.</p>` : ''}
      ${d.moDau?.length ? `<details class="tv-modau"><summary>Căn cứ ban hành${doc.hn ? ', các lần sửa đổi' : ''}</summary>${d.moDau.map((l) => `<p>${link(escapeHtml(l))}</p>`).join('')}</details>` : ''}</section>`;
    main.innerHTML = `${warn}${info}<div class="tv-full">${d.articles.map((a, k) => gapHtml(doc, d.articles[k - 1], a) + articleHtml(a, link, { before: d.articles[k - 1] })).join('')}</div>`;
    if (q0) markIn(main, q0);
    return;
  }
  const i = d.articles.indexOf(art);
  const go = (x, prev) => (x ? `<a class="btn btn-sm" href="${docHref(doc, x.so)}">${prev ? icon('chevron-left', 'ic-sm') : ''}${escapeHtml(unitLabel(x))}${prev ? '' : icon('arrow-right', 'ic-sm')}</a>` : '<span></span>');
  const nav = `<nav class="bl-nav" aria-label="Chuyển điều">${go(d.articles[i - 1], true)}<button class="btn btn-sm btn-ghost" type="button" data-tv-copy>${icon('copy', 'ic-sm')}Sao chép</button>${go(d.articles[i + 1], false)}</nav>`;
  const mine = crimes.filter(([, l]) => l.some((x) => x.id === id && x.so === art.so));
  const cr = mine.length ? `<p class="tv-crimes"><span>Gợi ý cho tội danh:</span> ${mine.map(([c]) => `<a href="${toiHref(c)}">Điều ${escapeHtml(c)}</a>`).join(', ')} BLHS 2015.</p>` : '';
  main.innerHTML = `${warn}${nav}${articleHtml(art, link, { crimes: cr })}<div class="tv-mau-box" data-tv-mau></div><p class="hint tv-end"><a href="${docHref(doc)}">Đọc toàn văn ${escapeHtml(doc.ten)}</a></p>${nav}`;
  fillMauOfDieu($('[data-tv-mau]', main), id, art.so, alive);
  $$('[data-tv-copy]', main).forEach((b) =>
    b.addEventListener('click', async () => {
      const text = `${citation(doc, art)}\n${unitLabel(art)}. ${art.ten}\n${art.vb.join('\n').replace(/⁽[⁰¹²³⁴-⁹]+⁾/g, '')}`;
      if (await copyText(text)) toast(`Đã sao chép ${unitLabel(art)} kèm trích dẫn`);
    }),
  );
  const cur = $('[data-tv-toc] [aria-current="true"]', root);
  if (cur) {
    const box = $('[data-tv-toc]', root);
    box.scrollTop = cur.offsetTop - box.clientHeight / 2;
  }
  const hq = hashQuery();
  const li = hq.get('k') ? lineOfRef(art.vb, hq.get('k'), hq.get('d') || '') : -1;
  if (li >= 0) $(`.bl-vb [data-l="${li}"]`, main)?.classList.add('bl-hit');
  if (q0) markIn(main, q0);
  ($('.bl-hit', main) || (q0 ? $('.bl-vb mark', main) : null))?.scrollIntoView({ block: 'center' });
}

function bindDocSearch(at, doc, d, so) {
  const { root, ctx } = at;
  const out = $('[data-tv-res]', root);
  const all = $('[data-tv-all]', root);
  const run = (q, { submit = false } = {}) => {
    all.href = withQuery('#thu-vien', q);
    if (!q) {
      out.innerHTML = '';
      setHashQuery('');
      return;
    }
    const res = searchArticles(d.articles, q);
    if (res.ref) {
      const a = res.results[0]?.a;
      const to = a && docHref(doc, a.so, '', { k: res.ref.khoan, d: res.ref.diem });
      if (a && submit) return ctx.navigate(to);
      out.innerHTML = a ? resultsHtml(res, q, { scope: doc.ten, hrefOf: () => to }) : `<p class="note warn">${icon('alert', 'ic-sm')}<span>${escapeHtml(doc.ten)} không có Điều ${escapeHtml(res.ref.so)}.</span></p>`;
      return;
    }
    if (q.length < 2) return;
    setHashQuery(q);
    out.innerHTML = resultsHtml(res, q, { scope: doc.ten, hrefOf: (r) => docHref(doc, r.a.so, q), labelOf: (r) => `${unitLabel(r.a)}.` });
  };
  bindSearchBar(root, (q, o) => run(q, o));
  const q0 = hashQuery().get('q');
  if (q0 && !so) run(q0);
  else if (q0) all.href = withQuery('#thu-vien', q0);
}

/* ---------------- Theo tội danh ---------------- */

/** Cách chọn điều, để người đọc biết mức tin cậy. */
export const soatHtml = (soat) =>
  `<p class="hint">${soat ? 'Từng điều chọn từ nguyên văn, có câu trích đối chiếu; chỉ xem điều đúng với tình tiết của vụ việc.' : 'Tội này chưa soát xong nên chỉ hiện văn bản nêu đích danh điều luật.'} Số điều BLHS ghi theo BLHS 2015. Đây là gợi ý để tra cứu, chưa phải căn cứ áp dụng.</p>`;

/** Điều của văn bản, kèm khoản, điểm: "Điểm b khoản 4 Điều 16". */
export const viTri = (nhan, so, k, d) => {
  const s = [d && `điểm ${d}`, k && `khoản ${k}`, nhan || `Điều ${so}`].filter(Boolean).join(' ');
  return s.charAt(0).toUpperCase() + s.slice(1);
};

/** Bảng "khi nào xem → điều cần xem". rows: suggestOf() hoặc kết quả AI đã đối chiếu ({ viec, id, so, k, d, trich, khi }). */
export function suggestTable(cat, titles, rows, { cot = 'Khi nào cần xem' } = {}) {
  const row = (x) => {
    const doc = cat.byId.get(x.id);
    const t = (titles[x.id] || []).find((y) => y[0] === x.so);
    if (!doc || !t) return '';
    const href = docHref(doc, x.so, '', { k: x.k, d: x.d });
    return `<tr><td>${x.khi ? escapeHtml(x.khi) : '<span class="muted">—</span>'}</td><td><a href="${href}">${escapeHtml(viTri(t[2], x.so, x.k, x.d))} ${escapeHtml(doc.ten)}</a>${x.trich ? `<q>${escapeHtml(x.trich)}</q>` : `<small>${escapeHtml(t[1])}</small>`}${statusHtml(doc, { quiet: true })}</td></tr>`;
  };
  const nhom = VIEC.map(([id, ten]) => [ten, rows.filter((x) => x.viec === id).map(row).join('')]).filter(([, h]) => h);
  return `<div class="tt-table-wrap"><table class="cf-table tv-rel"><thead><tr><th>${cot}</th><th>Điều cần xem</th></tr></thead><tbody>${nhom
    .map(([ten, h]) => `<tr class="cf-cap"><th colspan="2" scope="colgroup">${escapeHtml(ten)}</th></tr>${h}`)
    .join('')}</tbody></table></div>`;
}

async function drawToi(at, cat, so) {
  const { root, alive, ctx } = at;
  root.innerHTML = shell('toi', `${head('Văn bản theo tội danh', 'Đang tải…', backTo('#thu-vien', 'Thư viện pháp luật'))}`);
  let rel;
  let soat;
  let titles;
  let blhs;
  try {
    [{ map: rel, soat }, titles, blhs] = await Promise.all([loadSuggest(), loadTitles(), loadVersion('blhs-2015')]);
  } catch (e) {
    if (alive()) root.innerHTML = shell('toi', `${head('Văn bản theo tội danh', 'Văn bản chuyên ngành nên xem khi xem xét từng tội danh.', backTo('#thu-vien', 'Thư viện pháp luật'))}${errorHtml('danh sách tội danh', e)}`);
    return;
  }
  if (!alive()) return;
  const list = blhs.articles.filter((a) => rel[a.so]);
  const cur = so && blhs.articles.find((a) => a.so === so);
  const crime = cur && findCrime(so);
  if (cur && (rel[so] || crime)) {
    root.innerHTML = shell(
      `toi-${so}`,
      `${head(`Điều ${escapeHtml(so)}. ${escapeHtml(cur.ten)}`, 'Văn bản chuyên ngành, việc cần làm và mẫu khi xem xét tội danh này (số điều theo BLHS 2015).', backTo('#thu-vien/toi', 'Tội danh khác'))}
      <p class="tv-links"><a href="#bo-luat/blhs-2015/${enc(so)}">Đọc Điều ${escapeHtml(so)} BLHS 2015</a><a href="#legal${crime ? `/${enc(so)}` : ''}">Mở trong Cây hỏi đáp</a>${crime && rel[so] ? '<button type="button" data-tv-toi-viec>Tới việc cần làm, mẫu</button>' : ''}</p>
      ${rel[so] ? `${suggestTable(cat, titles, rel[so])}
      ${soatHtml(soat.has(so))}` : ''}
      <div data-tv-ad></div>`,
    );
    $('[data-tv-toi-viec]', root)?.addEventListener('click', () => $('[data-tv-ad]', root).scrollIntoView({ block: 'start' }));
    if (crime) fillGuide($('[data-tv-ad]', root), crime, { article: cur, title: `Điều ${so}`, alive, open: true });
    return;
  }
  const chap = [];
  for (const a of list) {
    const key = `Chương ${a.chuong}. ${a.chuongTen}`;
    if (!chap.length || chap[chap.length - 1].key !== key) chap.push({ key, items: [] });
    chap[chap.length - 1].items.push(a);
  }
  const rowsHtml = (q) => {
    const r = q ? searchArticles(list, q, { limit: Infinity }) : null;
    const pick = r && new Set(r.results.map((x) => x.a.so));
    const h = chap
      .map((g) => ({ ...g, items: g.items.filter((a) => !pick || pick.has(a.so)) }))
      .filter((g) => g.items.length)
      .map((g) => `<tr class="cf-cap"><th colspan="2" scope="colgroup">${escapeHtml(g.key)}</th></tr>${g.items.map((a) => `<tr><td><a href="${toiHref(a.so)}">Điều ${escapeHtml(a.so)}. ${escapeHtml(a.ten)}</a></td><td class="num">${rel[a.so].length}</td></tr>`).join('')}`)
      .join('');
    return h || `<tr><td colspan="2" class="muted">Không có tội danh nào khớp “${escapeHtml(q)}”. Thử tên tội khác hoặc số điều.</td></tr>`;
  };
  root.innerHTML = shell(
    'toi',
    `${head('Văn bản theo tội danh', `Chọn tội danh để xem điều luật, nghị định, thông tư chuyên ngành nên đọc. ${list.length} điều của BLHS 2015 có gợi ý.`, backTo('#thu-vien', 'Thư viện pháp luật'))}
    ${so ? `<p class="note warn">${icon('alert', 'ic-sm')}<span>Chưa có gợi ý văn bản cho Điều ${escapeHtml(so)}.</span></p>` : ''}
    ${searchBarHtml({ placeholder: 'Tìm tội danh: 235, hoặc “buôn lậu”, “trốn thuế”…', value: hashQuery().get('q') || '', label: 'Tìm tội danh', hint: '' })}
    <div class="tt-table-wrap"><table class="cf-table tv-toi"><thead><tr><th>Tội danh</th><th class="num-r">Điều nên xem</th></tr></thead><tbody data-tv-toi>${rowsHtml(hashQuery().get('q') || '')}</tbody></table></div>`,
  );
  bindSearchBar(root, (q, { submit }) => {
    const hit = /^\d+[a-z]?$/i.test(q) && rel[q];
    if (hit && submit) return ctx.navigate(toiHref(q));
    setHashQuery(q);
    $('[data-tv-toi]', root).innerHTML = rowsHtml(q);
  });
}
