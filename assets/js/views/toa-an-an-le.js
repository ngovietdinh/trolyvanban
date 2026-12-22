// Trang "Án lệ": danh mục đủ 90 án lệ của Hội đồng Thẩm phán TANDTC kèm TOÀN VĂN (assets/data/an-le.json, lấy từ Cổng án
// lệ anle.toaan.gov.vn): lọc theo lĩnh vực / từ khóa / điều luật, xem tình huống – giải pháp pháp lý – quy định liên quan –
// toàn văn. Án lệ kèm phần mềm là dữ liệu hệ thống: không cần nạp vào kho, tự dùng ở Cây hỏi đáp, Hồ sơ vụ án, thẩm tra.
// Vẫn nạp được tệp / văn bản dán của người dùng cho án lệ mới chưa có trong gói.
import { $, $$, icon, toast, escapeHtml, warnMissing, copyText } from '../ui.js';
import { AN_LE, LINH_VUC, AN_LE_PORTAL, withKho, findAnLe } from '../legal/an-le-catalog.js';
import { loadAnLeData } from '../legal/an-le-data.js';
import { openAnLeView, exportAnLeWord } from './an-le-view.js';
import { courtBaDb } from '../legal/court-ba-db.js';
import { parseKhoDoc } from '../legal/court-similar.js';
import { readAll } from './acts-review.js';
import { foldKeep, tokens, matchAt } from '../lib/universal-search.js';
import { parseRef, scoreText, everydayOf, hashQuery, setHashQuery, highlightTokens, markHtml } from '../legal/law-search.js';
import { searchBarHtml, bindSearchBar } from './law-search-bar.js';

const hasAll = (text, toks) => {
  const f = foldKeep(text);
  return toks.every((t) => matchAt(f, t).length);
};
const cap1 = (s) => (s ? s[0].toUpperCase() + s.slice(1) : '');

export async function renderAnLe(ctx, params = []) {
  const root = ctx.view;
  const filter = { linhVuc: LINH_VUC[params[0]] ? params[0] : '', q: hashQuery().get('q') || '' };
  let [docs, data] = await Promise.all([courtBaDb.list().catch(() => []), loadAnLeData()]);
  if (!root.isConnected) return;
  const page = () => $('[data-al]', root);
  const coToanVan = AN_LE.filter((a) => data.get(a.so)?.text).length;

  root.innerHTML = `<div class="page ct-page" data-al>
    <a class="rd-back" href="#toa-an">${icon('chevron-left', 'ic-sm')}Tòa án</a>
    <div class="page-head"><div><h1 class="page-title">Án lệ</h1><p class="page-sub">${AN_LE.length} án lệ do Hội đồng Thẩm phán Tòa án nhân dân tối cao thông qua (01/2016/AL → ${AN_LE.at(-1).so}), ${coToanVan} án lệ có toàn văn kèm phần mềm lấy từ Cổng án lệ của Tòa án; ${AN_LE.filter((a) => a.linhVuc === 'hs').length} án lệ hình sự ghi điều luật liên quan. Có sẵn trong phần mềm, tự gợi ý ở Cây hỏi đáp, trang điều luật, Hồ sơ vụ án và thẩm tra — không cần nạp vào kho.</p></div>
      <div class="inline"><button class="btn" type="button" data-al-word-all title="Xuất các án lệ đang hiện trong danh sách thành một tệp Word, mỗi án lệ một phần">${icon('file', 'ic-sm')}Xuất Word danh sách</button><a class="btn btn-ghost" href="${AN_LE_PORTAL}" target="_blank" rel="noopener">${icon('link', 'ic-sm')}Cổng án lệ TANDTC</a><a class="btn btn-ghost" href="#toa-an/kho-ban-an">${icon('book', 'ic-sm')}Kho bản án, án lệ</a></div></div>
    ${searchBarHtml({ placeholder: 'Tìm án lệ: số án lệ, điều luật hoặc nội dung (vd. 47, điều 123, đâm vào vùng trọng yếu)…', value: filter.q, label: 'Tìm án lệ', hint: 'Gõ số án lệ (47), điều luật (điều 123, đ173) hoặc tình huống bằng lời thường (ăn trộm, đánh người) — không dấu được.' })}
    <section class="panel ct-sec">
      <div class="inline al-filters">
        <select class="select input-sm" data-al-lv aria-label="Lĩnh vực"><option value="">Tất cả lĩnh vực</option>${Object.entries(LINH_VUC).map(([k, v]) => `<option value="${k}" ${k === filter.linhVuc ? 'selected' : ''}>${v}</option>`).join('')}</select>
        <span class="hint" data-al-count></span>
      </div>
      <div data-al-list></div>
    </section>
  </div>`;

  function drawList() {
    const all = withKho(docs);
    const toks = tokens(filter.q);
    const q = filter.q.trim();
    // Số trơn ("47") khớp cả số án lệ lẫn số điều; "điều 123", "đ173" chỉ khớp điều luật án lệ viện dẫn.
    const num = /^\d{1,3}$/.test(q) ? +q : null;
    const ref = num ? null : parseRef(q);
    const score = new Map();
    const list = all.filter((a) => {
      if (filter.linhVuc && a.linhVuc !== filter.linhVuc) return false;
      if (!toks.length) return true;
      if (ref) return a.dieu.includes(ref.so);
      if (a.num === num || a.dieu.includes(q)) return score.set(a, 1000 - a.num), true;
      const d = data.get(a.so);
      const blob = `${a.so} ${a.ten} ${LINH_VUC[a.linhVuc]} ${a.dieu.map((x) => `dieu ${x}`).join(' ')} ${d?.tuKhoa || ''} ${d?.tinhHuong || ''} ${d?.giaiPhap || ''} ${d?.khaiQuat || ''}`;
      const sc = (hasAll(blob, toks) ? 50 : 0) + scoreText(`${a.ten} ${d?.tuKhoa || ''}`, q) * 2 + scoreText(blob, q);
      if (sc > 0) score.set(a, sc);
      return sc > 0;
    });
    if (toks.length && !ref) list.sort((x, y) => (score.get(y) || 0) - (score.get(x) || 0));
    shown = list;
    const also = toks.length && !ref && !num ? everydayOf(q).map((e) => e.legal) : [];
    const hl = toks.length ? highlightTokens(q) : [];
    $('[data-al-count]', page()).innerHTML = `${list.length}/${all.length} án lệ${also.length ? `. Hiểu là: ${also.map((x) => `<b>${escapeHtml(x)}</b>`).join(', ')}` : ''}`;
    $('[data-al-list]', page()).innerHTML = list.length
      ? `<div class="tt-table-wrap"><table class="cf-table al-table"><thead><tr><th>Số</th><th>Án lệ</th><th>Lĩnh vực</th><th>Áp dụng từ</th><th>Toàn văn</th><th></th></tr></thead><tbody>${list
          .map((a) => {
            const d = data.get(a.so);
            return `<tr data-al-row="${a.so}"><td class="al-so"><b>${escapeHtml(a.so)}</b></td><td>${hl.length ? markHtml(cap1(a.tenNgan), hl, escapeHtml) : escapeHtml(cap1(a.tenNgan))}${a.dieu.length ? `<small>Điều luật liên quan: ${a.dieu.map((x) => `<a href="#binh-luan/${x}" class="law-link">Điều ${x}</a>`).join(', ')} BLHS</small>` : ''}<small>Thông qua ${escapeHtml(a.thongQua || '—')}, Quyết định ${escapeHtml(a.qdCongBo || '—')} ngày ${escapeHtml(a.ngayCongBo || '—')}</small></td><td><span class="badge">${LINH_VUC[a.linhVuc]}</span></td><td class="num-r">${escapeHtml(a.apDung || '—')}</td><td>${
              d?.text ? `<span class="badge badge-success">Có sẵn</span>` : a.doc ? `<span class="badge badge-success">Trong kho</span>` : `<span class="badge">Chưa có</span>`
            }</td><td class="cf-row-act">${d?.text || a.doc ? `<button class="btn btn-sm btn-ghost btn-icon" type="button" data-al-view="${a.so}" aria-label="Xem án lệ ${escapeHtml(a.so)}" title="Xem">${icon('eye', 'ic-sm')}</button>` : ''}${d?.text ? `<button class="btn btn-sm btn-ghost btn-icon" type="button" data-al-word="${a.so}" aria-label="Xuất Word án lệ ${escapeHtml(a.so)}" title="Xuất Word">${icon('file', 'ic-sm')}</button>` : ''}${
              d?.text || a.doc ? '' : `<button class="btn btn-sm" type="button" data-al-upload="${a.so}">${icon('upload', 'ic-sm')}Nạp toàn văn</button>`
            }</td></tr>`;
          })
          .join('')}</tbody></table></div>`
      : `<p class="hint">Không có án lệ khớp bộ lọc. ${filter.q ? 'Thử gõ số án lệ (vd: 47), điều luật (vd: điều 174) hoặc một từ trong tên.' : ''}</p>`;
  }

  /** Hộp xem dùng chung (an-le-view.js). */
  function openView(a) {
    const doc = docs.find((x) => x.loai === 'an-le' && String(x.so).toUpperCase() === a.so);
    openAnLeView(ctx, a, data, { doc });
  }

  /** Hộp thoại nạp toàn văn do người dùng cung cấp (án lệ mới chưa có trong gói, hoặc thay bản khác). */
  function openUpload(a) {
    const m = ctx.modal(
      `<button class="btn btn-ghost btn-sm btn-icon modal-close" type="button" aria-label="Đóng" data-close>${icon('x')}</button>
      <h2 class="modal-title">Nạp toàn văn ${escapeHtml(a.so)}</h2>
      <p class="hint">${escapeHtml(cap1(a.tenNgan))}. Mở <a href="${AN_LE_PORTAL}" target="_blank" rel="noopener">Cổng án lệ TANDTC</a>, tìm số <b>${escapeHtml(a.so)}</b>, tải tệp Word/PDF hoặc chép toàn văn rồi dán vào đây. Văn bản lưu trên máy, riêng tài khoản của bạn.</p>
      <div class="field"><label>Tệp Word / PDF / ảnh / .txt</label><input class="input" type="file" multiple accept=".doc,.docx,.pdf,.txt,.png,.jpg,.jpeg" data-al-file /></div>
      <div class="field"><label>Hoặc dán toàn văn</label><textarea class="textarea" rows="8" data-al-paste placeholder="ÁN LỆ SỐ ${escapeHtml(a.so)}…"></textarea></div>
      <p class="hint" data-al-say aria-live="polite"></p>
      <div class="modal-actions"><button class="btn" type="button" data-close>Hủy</button><button class="btn btn-primary" type="button" data-al-save>${icon('check', 'ic-sm')}Lưu vào kho</button></div>`,
      { className: 'modal-wide', label: `Nạp toàn văn ${a.so}` },
    );
    const box = m.box;
    const say = (t) => ($('[data-al-say]', box).textContent = t);
    $('[data-al-save]', box).addEventListener('click', async () => {
      const files = [...($('[data-al-file]', box).files || [])];
      const ta = $('[data-al-paste]', box);
      if (!files.length && !ta.value.trim()) return warnMissing('Chưa có toàn văn: chọn tệp hoặc dán nội dung', ta);
      try {
        const text = await readAll(files, ta.value, say);
        const doc = parseKhoDoc(text, files[0]?.name || `Án lệ ${a.so}`);
        if (doc.loai !== 'an-le' || !doc.so) Object.assign(doc, { loai: 'an-le', so: a.so });
        if (!doc.ten || doc.ten === doc.name) doc.ten = cap1(a.tenNgan);
        if (!doc.dieu?.length) doc.dieu = [...a.dieu];
        const cat = findAnLe(doc.so);
        if (cat && cat.so !== a.so) toast(`Văn bản ghi số ${doc.so} — đã lưu theo số đó`, { type: 'info', timeout: 6000 });
        await courtBaDb.put(doc);
        docs = await courtBaDb.list();
        m.close();
        drawList();
        toast(`Đã nạp toàn văn ${doc.so} vào kho`);
      } catch (e) {
        toast(e.message, { type: 'error', timeout: 7000 });
      }
    });
  }

  const pg = page();
  bindSearchBar(pg, (q) => {
    filter.q = q;
    setHashQuery(q);
    drawList();
  }, { delay: 120 });
  pg.addEventListener('change', (e) => {
    if (e.target.matches('[data-al-lv]')) {
      filter.linhVuc = e.target.value;
      history.replaceState(null, '', `#toa-an/an-le${filter.linhVuc ? `/${filter.linhVuc}` : ''}${filter.q ? `?q=${encodeURIComponent(filter.q)}` : ''}`);
      drawList();
    }
  });
  const exportWord = (list) => exportAnLeWord(list, data);
  let shown = [];
  pg.addEventListener('click', async (e) => {
    const word = e.target.closest('[data-al-word]');
    const wordAll = e.target.closest('[data-al-word-all]');
    if (word) return exportWord([findAnLe(word.dataset.alWord)]);
    if (wordAll) return exportWord(shown);
    const up = e.target.closest('[data-al-upload]');
    const view = e.target.closest('[data-al-view]');
    const so = e.target.closest('.al-so');
    if (up) openUpload(findAnLe(up.dataset.alUpload));
    else if (view) openView(findAnLe(view.dataset.alView));
    else if (so) {
      await copyText(so.textContent.trim());
      toast(`Đã sao chép “${so.textContent.trim()}”`);
    }
  });
  $$('[data-ls-q]', pg).forEach((i) => i.focus());
  drawList();
}
