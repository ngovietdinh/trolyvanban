// Phần "Văn bản chuyên ngành liên quan" gắn vào tội danh: Cây hỏi đáp và trang đọc từng điều BLHS. Dữ liệu dựng sẵn
// (assets/data/thu-vien/lien-quan.json, đánh số theo BLHS 2015); điều của bộ luật khác được đổi số trước khi tra.
import { icon, escapeHtml } from '../ui.js';
import { loadCatalog, loadTitles, loadRelated } from '../legal/library.js';
import { loadMap, mapNumber } from '../legal/law-versions.js';
import { relatedTable } from './thu-vien.js';

const FAM_2015 = new Set(['blhs-2015', 'blhs-2015-2017']);
const SHOW = 6;

/** Vẽ vào box. so2015: số điều theo BLHS 2015; title: "Điều 235". Không có gợi ý hoặc lỗi tải: để trống. */
export async function fillLibrary(box, so2015, title, alive = () => true) {
  if (!box) return;
  box.innerHTML = '';
  let data;
  try {
    data = await Promise.all([loadRelated(), loadCatalog(), loadTitles()]);
  } catch {
    return; // phần phụ trợ: mất mạng thì trang chính vẫn dùng bình thường
  }
  if (!alive() || !box.isConnected) return;
  const [rel, cat, titles] = data;
  const rows = (rel[so2015] || []).filter(([id]) => cat.byId.has(id));
  if (!rows.length) return;
  const href = `#thu-vien/toi/${encodeURIComponent(so2015)}`;
  const top = rows.filter((r) => !r[2]);
  const first = (top.length ? top : rows).slice(0, SHOW);
  box.innerHTML = `<section class="al-rel-sec tv-rel-sec" data-no-law-link><h2>${icon('layers', 'ic-sm')}Văn bản chuyên ngành liên quan ${escapeHtml(title)} <small>${rows.length} văn bản</small></h2>
    <p class="hint">Phần mềm gợi ý từ Thư viện pháp luật theo tên tội và dấu hiệu — đọc nguyên văn trước khi viện dẫn.</p>
    ${relatedTable(cat, titles, first)}
    <p class="hint"><a href="${href}">${rows.length > first.length ? `Xem cả ${rows.length} văn bản` : 'Mở trong Thư viện pháp luật'}</a></p></section>`;
}

export async function libraryForArticle(box, lawId, so, alive) {
  if (!box) return;
  let so2015 = so;
  if (!FAM_2015.has(lawId)) {
    const map = await loadMap().catch(() => null);
    so2015 = mapNumber(map, lawId, so, 'blhs-2015')?.so || '';
    if (!alive()) return;
  }
  if (so2015) fillLibrary(box, so2015, `Điều ${so}`, alive);
}
