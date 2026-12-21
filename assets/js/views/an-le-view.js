// Hộp xem một án lệ và xuất Word — dùng chung cho trang Án lệ của Tòa án và tab "Án lệ liên quan" của Hồ sơ vụ án
// (Cơ quan điều tra). Dữ liệu: danh mục an-le-catalog.js + toàn văn an-le.json (loadAnLeData).
import { icon, escapeHtml, toast, downloadBlob } from '../ui.js';
import { LINH_VUC, findAnLe } from '../legal/an-le-catalog.js';
import { anLeDoc, anLeDocMany } from '../legal/an-le-data.js';
import { buildDocx, safeFileName } from '../lib/docx.js';

const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
export const cap1 = (s) => (s ? s[0].toUpperCase() + s.slice(1) : '');
const para = (s) =>
  String(s || '')
    .split(/\n+/)
    .map((x) => x.trim())
    .filter(Boolean)
    .map((x) => `<p>${escapeHtml(x)}</p>`)
    .join('');

/** Xuất một hoặc nhiều án lệ (mục danh mục) thành tệp Word đúng cấu trúc công bố. */
export function exportAnLeWord(list, data) {
  const items = list
    .filter(Boolean)
    .map((a) => ({ ...data.get(a.so), ten: a.tenNgan ? cap1(a.tenNgan) : data.get(a.so)?.ten }))
    .filter((x) => x?.text);
  if (!items.length) return toast('Chưa có toàn văn để xuất', { type: 'error' });
  const doc = items.length === 1 ? anLeDoc(items[0]) : anLeDocMany(items);
  downloadBlob(buildDocx(doc, doc.title.name), safeFileName(items.length === 1 ? `An-le-${items[0].so.replace(/\//g, '-')}` : `Tuyen-tap-${items.length}-an-le`), DOCX_MIME);
  toast(items.length === 1 ? `Đã xuất Án lệ ${items[0].so} (.docx) đúng cấu trúc: nguồn, vị trí, tình huống, giải pháp, quy định, từ khóa, nội dung vụ án, nhận định, quyết định, nội dung án lệ` : `Đã xuất ${items.length} án lệ vào một tệp Word`, { timeout: 6000 });
}

/**
 * Hộp xem: thông tin công bố, tình huống – giải pháp pháp lý – quy định – từ khóa, toàn văn (thu gọn).
 * `doc`: bản trong kho của người dùng (khi gói không có toàn văn); `actions`: nút thêm (HTML) trước nút Đóng.
 */
export function openAnLeView(ctx, a, data, { doc = null, actions = '' } = {}) {
  if (typeof a === 'string') a = findAnLe(a);
  if (!a) return null;
  const d = data.get(a.so);
  const text = d?.text || doc?.text || '';
  const meta = [
    ['Lĩnh vực', LINH_VUC[a.linhVuc]],
    ['Thông qua', a.thongQua],
    ['Công bố', a.qdCongBo ? `Quyết định ${a.qdCongBo} ngày ${a.ngayCongBo}` : ''],
    ['Áp dụng từ', a.apDung],
    ['Nguồn án lệ', d?.nguon],
    ['Vị trí nội dung', d?.viTri],
  ].filter(([, v]) => v);
  const sec = (h, v) => (v ? `<h3>${h}</h3>${para(v)}` : '');
  const m = ctx.modal(
    `<button class="btn btn-ghost btn-sm btn-icon modal-close" type="button" aria-label="Đóng" data-close>${icon('x')}</button>
    <h2 class="modal-title">Án lệ ${escapeHtml(a.so)}</h2>
    <p class="al-view-ten">${escapeHtml(cap1(a.tenNgan))}</p>
    <dl class="al-meta">${meta.map(([k, v]) => `<dt>${k}</dt><dd>${escapeHtml(v)}</dd>`).join('')}</dl>
    ${d?.ocr ? `<p class="note">${icon('info', 'ic-sm')}<span>Cổng án lệ đăng bản quét; chữ dưới đây do phần mềm nhận dạng tự động nên có thể sai chính tả — khi trích dẫn hãy đối chiếu bản gốc trên Cổng án lệ.</span></p>` : ''}
    <div class="al-view">
      ${sec('Tình huống án lệ', d?.tinhHuong)}${sec('Giải pháp pháp lý', d?.giaiPhap)}${!d?.tinhHuong && !d?.giaiPhap ? sec('Khái quát nội dung án lệ', d?.khaiQuat || doc?.khaiQuat) : ''}
      ${sec('Quy định của pháp luật liên quan', d?.quyDinh)}${sec('Từ khóa', d?.tuKhoa)}
      ${text ? `<details class="al-full"><summary>Toàn văn án lệ</summary><pre class="kho-text">${escapeHtml(text)}</pre></details>` : ''}
    </div>
    <div class="modal-actions">${d?.url ? `<a class="btn btn-ghost" href="${escapeHtml(d.url)}" target="_blank" rel="noopener">${icon('link', 'ic-sm')}Trên Cổng án lệ</a>` : ''}${d?.text ? `<button class="btn" type="button" data-al-word="${escapeHtml(a.so)}">${icon('file', 'ic-sm')}Xuất Word</button>` : ''}${actions}<button class="btn btn-primary" type="button" data-close>Đóng</button></div>`,
    { className: 'modal-wide', label: `Án lệ ${a.so}` },
  );
  m?.box?.querySelector('[data-al-word]')?.addEventListener('click', () => exportAnLeWord([a], data));
  return m;
}
