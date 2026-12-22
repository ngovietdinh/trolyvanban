// Phần "Án lệ liên quan" gắn vào tội danh: Cây hỏi đáp (đang xem một tội) và trang đọc từng điều BLHS.
// 90 án lệ kèm phần mềm là dữ liệu hệ thống — không cần nạp vào kho; tự lấy theo điều luật án lệ viện dẫn
// (danh mục an-le-catalog.js, đánh số theo BLHS 2015) và gợi ý thêm theo nội dung (tên tội, hành vi, dấu hiệu).
import { icon, escapeHtml } from '../ui.js';
import { anLeForDieu, findAnLe } from '../legal/an-le-catalog.js';
import { loadAnLeData, anLeDataSync, suggestAnLe } from '../legal/an-le-data.js';
import { loadMap, mapNumber } from '../legal/law-versions.js';
import { openAnLeView, cap1 } from './an-le-view.js';

const FAM_2015 = new Set(['blhs-2015', 'blhs-2015-2017']);

/** Án lệ cho một điều (số theo BLHS 2015): { byDieu: [a], byText: [{ a, why }] }. */
export function anLeForCrime(dieu2015, text, data, { limit = 4 } = {}) {
  const byDieu = dieu2015 ? anLeForDieu([String(dieu2015)]) : [];
  const seen = new Set(byDieu.map((a) => a.so));
  const byText =
    text && data
      ? suggestAnLe(text, data, { limit: limit + byDieu.length, minScore: 4, linhVuc: 'hs' })
          .filter((x) => !seen.has(x.a.so))
          .slice(0, limit)
          .map((x) => ({ a: findAnLe(x.a.so), why: x.why }))
          .filter((x) => x.a)
      : [];
  return { byDieu, byText };
}

/** HTML phần án lệ. title: "Điều 123"; data: Map toàn văn (để lấy tình huống, giải pháp pháp lý). */
export function anLeSectionHtml({ byDieu, byText }, data, title) {
  const row = (a, why = null) => {
    const d = data?.get(a.so);
    const gist = d?.tinhHuong || d?.khaiQuat || '';
    return `<tr><td class="al-so"><b>${escapeHtml(a.so)}</b></td><td>${escapeHtml(cap1(a.tenNgan))}
      ${a.dieu.length ? `<small>Điều luật án lệ viện dẫn: ${a.dieu.map((x) => `Điều ${escapeHtml(x)}`).join(', ')} BLHS</small>` : ''}
      ${why ? `<small>Gợi ý theo nội dung${why.length ? `, khớp từ khóa ${why.map((w) => `“${escapeHtml(w)}”`).join(', ')}` : ''}</small>` : ''}
      ${gist || d?.giaiPhap ? `<details class="al-gist"><summary>Tình huống và giải pháp pháp lý</summary>${gist ? `<p><b>Tình huống:</b> ${escapeHtml(gist)}</p>` : ''}${d?.giaiPhap ? `<p><b>Giải pháp pháp lý:</b> ${escapeHtml(d.giaiPhap)}</p>` : ''}</details>` : ''}
      </td><td class="num">${escapeHtml(a.apDung || '—')}</td><td class="cf-row-act"><button class="btn btn-sm" type="button" data-alr-view="${escapeHtml(a.so)}" aria-label="Xem án lệ ${escapeHtml(a.so)}">${icon('eye', 'ic-sm')}Xem</button></td></tr>`;
  };
  const n = byDieu.length + byText.length;
  const body = n
    ? `<div class="tt-table-wrap"><table class="cf-table al-rel-table"><thead><tr><th>Số</th><th>Án lệ</th><th class="num">Áp dụng từ</th><th></th></tr></thead><tbody>${byDieu.map((a) => row(a)).join('')}${byText.map((x) => row(x.a, x.why)).join('')}</tbody></table></div>`
    : `<p class="hint">Chưa có án lệ nào viện dẫn ${escapeHtml(title)}, và không có án lệ hình sự nào có tình huống gần với tội danh này.</p>`;
  return `<section class="al-rel-sec" data-no-law-link><h2>${icon('book', 'ic-sm')}Án lệ liên quan ${escapeHtml(title)}${n ? ` <small>${n} án lệ</small>` : ''}</h2>
    <p class="hint">Án lệ của Hội đồng Thẩm phán Tòa án nhân dân tối cao, có sẵn trong phần mềm — để xem xét, nghiên cứu khi giải quyết vụ án.</p>
    ${body}
    <p class="hint"><a href="#toa-an/an-le">Xem tất cả án lệ</a></p></section>`;
}

/** Vẽ phần án lệ vào box (bất đồng bộ). Xử lý nút Xem. alive(): màn hình còn mở. */
export async function fillAnLe(ctx, box, { dieu2015, text = '', title }, alive = () => true) {
  if (!box) return;
  let data = anLeDataSync();
  if (!data) {
    box.innerHTML = `<section class="al-rel-sec"><h2>${icon('book', 'ic-sm')}Án lệ liên quan ${escapeHtml(title)}</h2><p class="hint">Đang tải án lệ…</p></section>`;
    data = await loadAnLeData();
  }
  if (!alive() || !box.isConnected) return;
  const rel = anLeForCrime(dieu2015, text, data);
  box.innerHTML = anLeSectionHtml(rel, data, title);
  if (!data.size && rel.byDieu.length) box.querySelector('.al-rel-sec .hint').insertAdjacentHTML('afterend', `<p class="note warn">${icon('alert', 'ic-sm')}<span>Không tải được toàn văn án lệ — kiểm tra kết nối hoặc cập nhật ứng dụng, rồi tải lại trang.</span></p>`);
  if (box.dataset.alrBound) return;
  box.dataset.alrBound = '1';
  box.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-alr-view]');
    if (b) openAnLeView(ctx, b.dataset.alrView, await loadAnLeData());
  });
}

/** Trang đọc điều BLHS: đổi số điều về BLHS 2015 (danh mục án lệ đánh số theo BLHS 2015) rồi vẽ. */
export async function anLeForArticle(ctx, box, lawId, so, alive) {
  if (!box) return;
  let so2015 = so;
  if (!FAM_2015.has(lawId)) {
    const map = await loadMap().catch(() => null);
    so2015 = mapNumber(map, lawId, so, 'blhs-2015')?.so || '';
    if (!alive()) return;
  }
  // Chỉ phần Các tội phạm (Điều 8 trở đi của phần chung cũng có án lệ: 15, 47, 51, 52, 65).
  if (!so2015 || !anLeForDieu([so2015]).length) {
    box.innerHTML = '';
    return;
  }
  fillAnLe(ctx, box, { dieu2015: so2015, title: `Điều ${so}` }, alive);
}
