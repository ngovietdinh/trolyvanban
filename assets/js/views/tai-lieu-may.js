// Tài liệu trên máy (bản cài): người dùng chọn thư mục trên máy tính; phần mềm liệt kê, tìm, mở tệp, gắn tệp vào hồ sơ
// vụ án (chỉ ghi đường dẫn) và nạp tệp vào Kho hồ sơ. Chỉ đọc: không sửa, xóa, đổi tên hay di chuyển tệp.
// Đường dẫn: #tai-lieu-may/<số thứ tự thư mục>. Danh sách thư mục, tệp đã gắn lưu theo tài khoản (store).
import { $, $$, icon, toast, escapeHtml, debounce } from '../ui.js';
import { store } from '../lib/store.js';
import { desktop } from '../lib/platform.js';
import { currentAgency } from '../lib/agency.js';
import { casesRepo, courtRepo } from '../legal/repo.js';
import { audit } from '../lib/accounts.js';
import { foldKeep, tokens, matchAt } from '../lib/universal-search.js';

const FOLDERS_KEY = 'tai-lieu-may';
const LINKS_KEY = 'tai-lieu-may-gan';
const CASE_KEY = 'tai-lieu-may-ho-so';
const PAGE = 300;

export const TYPES = [
  ['', 'Tất cả'],
  ['word', 'Word', ['doc', 'docx', 'rtf', 'odt']],
  ['pdf', 'PDF', ['pdf']],
  ['anh', 'Ảnh', ['jpg', 'jpeg', 'png', 'tif', 'tiff', 'bmp', 'gif', 'webp', 'heic']],
  ['excel', 'Excel', ['xls', 'xlsx', 'csv', 'ods']],
  ['khac', 'Khác'],
];
const KNOWN = new Map(TYPES.filter((t) => t[2]).flatMap(([id, , exts]) => exts.map((e) => [e, id])));
export const typeOf = (ext) => KNOWN.get(String(ext || '').toLowerCase()) || 'khac';
const TYPE_LABEL = Object.fromEntries(TYPES.map(([id, ten]) => [id, ten]));
const KHO_EXT = new Set(['doc', 'docx', 'pdf', 'txt', 'jpg', 'jpeg', 'png', 'tif', 'tiff', 'bmp', 'webp']);

export function fmtSize(n) {
  if (!Number.isFinite(n)) return '—';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(n < 10240 ? 1 : 0).replace('.', ',')} KB`;
  return `${(n / 1024 / 1024).toFixed(1).replace('.', ',')} MB`;
}
const fmtDate = (ms) => {
  const d = new Date(ms);
  return Number.isNaN(+d) ? '—' : `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
};

/** Lọc tệp theo từ khóa (tên, thư mục con, không dấu) và loại; mới sửa trước. */
export function filterFiles(files, { q = '', type = '', only = null } = {}) {
  const toks = tokens(q);
  return files
    .filter((f) => (!type || typeOf(f.ext) === type) && (!only || only.has(f.rel)))
    .filter((f) => {
      if (!toks.length) return true;
      const s = foldKeep(f.rel);
      return toks.every((k) => matchAt(s, k).length);
    })
    .sort((a, b) => b.mtime - a.mtime);
}

const folders = () => store.get(FOLDERS_KEY, []);
const links = () => store.get(LINKS_KEY, []);
const caseList = (ag) =>
  ag === 'toa-an'
    ? courtRepo.list().map((c) => ({ id: c.id, ten: c.ten || (c.thuLy?.so ? `Thụ lý số ${c.thuLy.so}` : 'Hồ sơ xét xử') }))
    : casesRepo.list().map((c) => ({ id: c.id, ten: c.ten || 'Hồ sơ chưa đặt tên' }));

export function render(ctx, params = []) {
  const root = ctx.view;
  const ag = currentAgency() || 'cqdt';
  const api = desktop?.files;
  const head = (btn = '') => `<div class="page-head"><div><h1 class="page-title">Tài liệu trên máy</h1><p class="page-sub">Thư mục trên máy tính này: tìm, mở tệp, gắn tệp vào hồ sơ vụ án. Phần mềm chỉ đọc — không sửa, xóa, đổi tên hay di chuyển tệp.</p></div>${btn}</div>`;

  if (!desktop) {
    root.innerHTML = `<div class="page tlm-page">${head()}<div class="empty"><div class="empty-icon">${icon('hard-drive', 'ic-lg')}</div><h3>Chỉ có ở bản cài trên máy tính</h3><p>Trình duyệt không được phép đọc thư mục trên máy. Cài ứng dụng Trợ Lý Văn Bản cho Windows hoặc macOS để quản lý tài liệu theo thư mục.</p><button class="btn btn-primary" type="button" data-tlm-download>${icon('download', 'ic-sm')}Tải ứng dụng máy tính</button></div></div>`;
    $('[data-tlm-download]', root).addEventListener('click', () => $('.sidebar [data-download-app]')?.click());
    return;
  }
  if (!api) {
    root.innerHTML = `<div class="page tlm-page">${head()}<div class="empty"><div class="empty-icon">${icon('alert', 'ic-lg')}</div><h3>Cần cài lại ứng dụng bản mới</h3><p>Bản cài trên máy này có trước khi có mục Tài liệu trên máy. Tải bộ cài mới và cài đè lên — dữ liệu, tài khoản giữ nguyên.</p><button class="btn btn-primary" type="button" data-tlm-download>${icon('download', 'ic-sm')}Tải bộ cài mới</button></div></div>`;
    $('[data-tlm-download]', root).addEventListener('click', () => $('.sidebar [data-download-app]')?.click());
    return;
  }

  let list = folders();
  const idx = Math.min(Math.max(parseInt(params[0], 10) || 0, 0), Math.max(list.length - 1, 0));
  const cur = list[idx] || null;
  let files = [];
  let q = '';
  let type = '';
  let onlyLinked = false;
  let shown = PAGE;
  let caseId = store.get(CASE_KEY, '');
  const cases = caseList(ag);
  if (caseId && !cases.some((c) => c.id === caseId)) caseId = '';

  async function addFolder() {
    let r;
    try {
      r = await api.pick();
    } catch (e) {
      return toast(`Không chọn được thư mục: ${e.message}`, { type: 'error' });
    }
    if (!r) return;
    list = folders();
    let i = list.findIndex((f) => f.root === r.root);
    if (i < 0) {
      list.push({ root: r.root, name: r.name });
      store.set(FOLDERS_KEY, list);
      i = list.length - 1;
      audit('Thêm thư mục tài liệu trên máy', r.root);
    }
    ctx.navigate(`#tai-lieu-may/${i}`);
  }

  if (!cur) {
    root.innerHTML = `<div class="page tlm-page">${head(`<button class="btn btn-primary" type="button" data-tlm-add>${icon('plus', 'ic-sm')}Chọn thư mục</button>`)}
      <div class="empty"><div class="empty-icon">${icon('hard-drive', 'ic-lg')}</div><h3>Chưa có thư mục nào</h3><p>Chọn thư mục đang lưu hồ sơ, tài liệu (ví dụ D:\\HoSo) để xem và tìm tệp ngay trong phần mềm.</p><button class="btn btn-primary" type="button" data-tlm-add>${icon('plus', 'ic-sm')}Chọn thư mục</button></div></div>`;
    $$('[data-tlm-add]', root).forEach((b) => b.addEventListener('click', addFolder));
    return;
  }

  root.innerHTML = `<div class="page tlm-page">${head(`<button class="btn btn-primary" type="button" data-tlm-add>${icon('plus', 'ic-sm')}Thêm thư mục</button>`)}
    <nav class="tlm-folders seg" aria-label="Thư mục">${list
      .map((f, i) => `<a href="#tai-lieu-may/${i}" class="tlm-folder" aria-current="${i === idx ? 'page' : 'false'}" title="${escapeHtml(f.root)}">${icon('folder', 'ic-sm')}<span>${escapeHtml(f.name)}</span></a>`)
      .join('')}</nav>
    <div class="tlm-path"><code class="tlm-root">${escapeHtml(cur.root)}</code>
      <button class="btn btn-sm" type="button" data-tlm-rescan>${icon('refresh', 'ic-sm')}Quét lại</button>
      <button class="btn btn-sm btn-ghost" type="button" data-tlm-forget>Bỏ thư mục khỏi danh sách</button></div>
    <div class="tlm-bar">
      <label class="bl-search">${icon('search', 'ic-sm')}<input class="input" type="search" placeholder="Tìm theo tên tệp, thư mục con (không dấu được)…" data-tlm-q aria-label="Tìm tệp" /></label>
      <div class="seg tlm-types" role="group" aria-label="Loại tệp">${TYPES.map(([id, ten]) => `<button type="button" data-tlm-type="${id}" aria-pressed="${id === type}">${ten}</button>`).join('')}</div>
      <label class="field tlm-case"><span class="label">Hồ sơ để gắn tệp</span><select class="input" data-tlm-case><option value="">— Chọn hồ sơ —</option>${cases.map((c) => `<option value="${escapeHtml(c.id)}"${c.id === caseId ? ' selected' : ''}>${escapeHtml(c.ten)}</option>`).join('')}</select></label>
      <label class="tlm-only"><input type="checkbox" data-tlm-only /> Chỉ tệp đã gắn hồ sơ này</label>
    </div>
    <div data-tlm-list><p class="hint">Đang quét thư mục…</p></div>
  </div>`;

  const box = $('[data-tlm-list]', root);
  const caseName = (id) => cases.find((c) => c.id === id)?.ten || 'hồ sơ đã xóa';

  function draw() {
    const ls = links().filter((l) => l.root === cur.root);
    const linkedHere = new Set(ls.filter((l) => l.caseId === caseId).map((l) => l.rel));
    $('[data-tlm-only]', root).disabled = !caseId;
    const rows = filterFiles(files, { q, type, only: onlyLinked && caseId ? linkedHere : null });
    if (!files.length) {
      box.innerHTML = `<div class="empty"><h3>Thư mục trống</h3><p>Chưa có tệp nào trong thư mục này (bỏ qua tệp ẩn, tệp tạm của Word). Thêm tệp vào thư mục rồi bấm Quét lại.</p></div>`;
      return;
    }
    if (!rows.length) {
      box.innerHTML = `<p class="hint">Không có tệp khớp bộ lọc — bỏ bớt từ khóa hoặc chọn loại “Tất cả”.</p>`;
      return;
    }
    const byRel = new Map();
    for (const l of ls) byRel.set(l.rel, [...(byRel.get(l.rel) || []), l.caseId]);
    box.innerHTML = `<p class="tlm-count">${rows.length.toLocaleString('vi-VN')} tệp${rows.length !== files.length ? ` / ${files.length.toLocaleString('vi-VN')}` : ''}</p>
      <div class="tt-table-wrap"><table class="cf-table tlm-table"><thead><tr><th>Tên tệp</th><th>Loại</th><th class="num">Dung lượng</th><th class="num">Ngày sửa</th><th><span class="sr-only">Thao tác</span></th></tr></thead><tbody>${rows
        .slice(0, shown)
        .map((f) => {
          const dir = f.rel.includes('/') ? f.rel.slice(0, f.rel.lastIndexOf('/')) : '';
          const gan = byRel.get(f.rel) || [];
          const mine = caseId && gan.includes(caseId);
          return `<tr data-rel="${escapeHtml(f.rel)}"><td><button type="button" class="tlm-name" data-tlm-open title="Mở bằng ứng dụng mặc định">${escapeHtml(f.name)}</button>${dir ? `<small class="muted">${escapeHtml(dir)}</small>` : ''}${gan.length ? `<small class="tlm-gan">${gan.map((id) => `<span class="badge badge-accent">${escapeHtml(caseName(id))}</span>`).join(' ')}</small>` : ''}</td>
            <td>${TYPE_LABEL[typeOf(f.ext)]}${f.ext ? ` <span class="muted">.${escapeHtml(f.ext)}</span>` : ''}</td><td class="num">${fmtSize(f.size)}</td><td class="num">${fmtDate(f.mtime)}</td>
            <td class="tlm-acts"><button type="button" class="btn btn-sm btn-ghost" data-tlm-show>Hiện trong thư mục</button>${caseId ? `<button type="button" class="btn btn-sm${mine ? '' : ' btn-ghost'}" data-tlm-link aria-pressed="${!!mine}">${mine ? 'Bỏ gắn' : 'Gắn vào hồ sơ'}</button>` : ''}${ag === 'cqdt' && KHO_EXT.has(f.ext) ? `<button type="button" class="btn btn-sm btn-ghost" data-tlm-kho>Nạp vào Kho</button>` : ''}</td></tr>`;
        })
        .join('')}</tbody></table></div>
      ${rows.length > shown ? `<button class="btn" type="button" data-tlm-more>Hiện thêm ${Math.min(PAGE, rows.length - shown)} tệp</button>` : ''}`;
  }

  async function scan() {
    box.innerHTML = '<p class="hint">Đang quét thư mục…</p>';
    try {
      const r = await api.list(cur.root);
      files = r.files;
      draw();
      if (r.truncated) toast(`Thư mục quá lớn — chỉ hiện ${files.length.toLocaleString('vi-VN')} tệp đầu tiên. Chọn thư mục con để xem đủ.`, { type: 'info', timeout: 7000 });
    } catch (e) {
      box.innerHTML = `<div class="empty"><div class="empty-icon">${icon('alert', 'ic-lg')}</div><h3>Không đọc được thư mục</h3><p>${escapeHtml(cur.root)} — thư mục có thể đã bị đổi tên, chuyển chỗ hoặc ổ đĩa chưa cắm. Cắm lại ổ đĩa rồi bấm Quét lại, hoặc bỏ thư mục này và chọn lại.</p><p class="hint">${escapeHtml(e.message || '')}</p><button class="btn btn-primary" type="button" data-tlm-repick>${icon('folder', 'ic-sm')}Chọn lại thư mục</button></div>`;
      $('[data-tlm-repick]', box)?.addEventListener('click', addFolder);
    }
  }

  async function toKho(f) {
    const [{ extractText }, { analyzeDoc }, { khoDb }] = await Promise.all([import('../lib/extract.js'), import('../legal/kho.js'), import('../lib/kho-db.js')]);
    const bytes = await api.read(cur.root, f.rel);
    if (bytes.byteLength > 25 * 1024 * 1024) throw new Error(`“${f.name}” lớn hơn 25 MB — Kho chỉ nhận tệp đến 25 MB`);
    const file = new File([bytes], f.name, { lastModified: f.mtime });
    const { text, pages, ocr } = await extractText(file);
    const a = analyzeDoc(text);
    await khoDb.put({ ten: f.name.replace(/\.[^.]+$/, ''), fileName: f.name, mime: file.type, size: file.size, blob: file, text, pages: pages || 0, loai: a.loai, tieuDe: a.tieuDe, ngay: a.ngay, nguoi: a.nguoi, tuCach: a.tuCach, roleId: a.roleId, qa: a.qa, caseId: caseId || null, nguonMay: `${cur.root}/${f.rel}` });
    audit('Nạp tệp trên máy vào kho hồ sơ', f.name);
    return ocr;
  }

  $$('[data-tlm-add]', root).forEach((b) => b.addEventListener('click', addFolder));
  $('[data-tlm-rescan]', root).addEventListener('click', scan);
  $('[data-tlm-forget]', root).addEventListener('click', async () => {
    if (!(await ctx.confirm(`Bỏ thư mục “${cur.name}” khỏi danh sách? Tệp trên máy giữ nguyên, không bị xóa; tệp đã gắn hồ sơ trong thư mục này sẽ bỏ gắn.`, { title: 'Bỏ thư mục', okText: 'Bỏ khỏi danh sách' }))) return;
    const removedLinks = links().filter((l) => l.root === cur.root);
    store.set(FOLDERS_KEY, folders().filter((f) => f.root !== cur.root));
    store.set(LINKS_KEY, links().filter((l) => l.root !== cur.root));
    audit('Bỏ thư mục tài liệu trên máy', cur.root);
    toast(`Đã bỏ “${cur.name}” khỏi danh sách${removedLinks.length ? ` và ${removedLinks.length} tệp đã gắn hồ sơ` : ''}`);
    ctx.navigate('#tai-lieu-may');
  });
  $('[data-tlm-q]', root).addEventListener(
    'input',
    debounce((e) => {
      q = e.target.value;
      shown = PAGE;
      draw();
    }, 150),
  );
  $('.tlm-types', root).addEventListener('click', (e) => {
    const b = e.target.closest('[data-tlm-type]');
    if (!b) return;
    type = b.dataset.tlmType;
    $$('[data-tlm-type]', root).forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    shown = PAGE;
    draw();
  });
  $('[data-tlm-case]', root).addEventListener('change', (e) => {
    caseId = e.target.value;
    store.set(CASE_KEY, caseId);
    if (!caseId) onlyLinked = $('[data-tlm-only]', root).checked = false;
    draw();
  });
  $('[data-tlm-only]', root).addEventListener('change', (e) => {
    onlyLinked = e.target.checked;
    draw();
  });
  box.addEventListener('click', async (e) => {
    if (e.target.closest('[data-tlm-more]')) {
      shown += PAGE;
      return draw();
    }
    const tr = e.target.closest('tr[data-rel]');
    if (!tr) return;
    const f = files.find((x) => x.rel === tr.dataset.rel);
    if (!f) return;
    const btn = e.target.closest('button');
    try {
      if (e.target.closest('[data-tlm-open]')) await api.open(cur.root, f.rel);
      else if (e.target.closest('[data-tlm-show]')) await api.show(cur.root, f.rel);
      else if (e.target.closest('[data-tlm-link]')) {
        const all = links();
        const i = all.findIndex((l) => l.root === cur.root && l.rel === f.rel && l.caseId === caseId);
        if (i >= 0) {
          const [old] = all.splice(i, 1);
          store.set(LINKS_KEY, all);
          toast(`Đã bỏ gắn “${f.name}”`, { action: { label: 'Hoàn tác', onClick: () => (store.set(LINKS_KEY, [...links(), old]), draw()) } });
        } else {
          all.push({ root: cur.root, rel: f.rel, name: f.name, caseId, agency: ag, at: Date.now() });
          store.set(LINKS_KEY, all);
          toast(`Đã gắn “${f.name}” vào hồ sơ ${caseName(caseId)}`);
        }
        draw();
      } else if (e.target.closest('[data-tlm-kho]')) {
        btn.disabled = true;
        btn.textContent = 'Đang nạp…';
        const ocr = await toKho(f);
        btn.textContent = 'Đã nạp';
        toast(ocr ? `Đã nạp “${f.name}” vào Kho (ảnh quét — đã nhận dạng chữ, nên xem lại)` : `Đã nạp “${f.name}” vào Kho hồ sơ`, { action: { label: 'Mở Kho', onClick: () => ctx.navigate('#kho') } });
      }
    } catch (err) {
      if (btn?.dataset.tlmKho !== undefined) {
        btn.disabled = false;
        btn.textContent = 'Nạp vào Kho';
      }
      toast(err.message || `Không thực hiện được với “${f.name}”`, { type: 'error', timeout: 6000 });
    }
  });

  scan();
}

/** Tệp trên máy đã gắn vào hồ sơ caseId (dùng ở trang hồ sơ vụ án). */
export const linkedFiles = (caseId) => links().filter((l) => l.caseId === caseId);
