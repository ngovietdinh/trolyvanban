// Phần "Văn bản chuyên ngành liên quan" gắn vào tội danh: Cây hỏi đáp và trang đọc từng điều BLHS. Dữ liệu dựng sẵn, đánh số theo
// BLHS 2015 (legal/suggest.js); điều của bộ luật khác được đổi số trước khi tra.
import { icon, escapeHtml } from '../ui.js';
import { loadCatalog, loadTitles } from '../legal/library.js';
import { loadSuggest } from '../legal/suggest.js';
import { loadMap, mapNumber } from '../legal/law-versions.js';
import { suggestTable, soatHtml } from './thu-vien.js';

const FAM_2015 = new Set(['blhs-2015', 'blhs-2015-2017']);

/** Vẽ vào box. so2015: số điều theo BLHS 2015; title: "Điều 235". Không có gợi ý hoặc lỗi tải: để trống. */
export async function fillLibrary(box, so2015, title, alive = () => true) {
  if (!box) return;
  box.innerHTML = '';
  let data;
  try {
    data = await Promise.all([loadSuggest(), loadCatalog(), loadTitles()]);
  } catch {
    return; // phần phụ trợ: mất mạng thì trang chính vẫn dùng bình thường
  }
  if (!alive() || !box.isConnected) return;
  const [{ map, soat }, cat, titles] = data;
  const rows = map[so2015];
  if (!rows) return;
  box.innerHTML = `<section class="al-rel-sec tv-rel-sec" data-no-law-link><h2>${icon('layers', 'ic-sm')}Văn bản chuyên ngành liên quan ${escapeHtml(title)} <small>${rows.length} điều</small></h2>
    ${soatHtml(soat.has(so2015))}
    ${suggestTable(cat, titles, rows)}
    <p class="hint"><a href="#thu-vien/toi/${encodeURIComponent(so2015)}">Mở trong Thư viện pháp luật</a></p></section>`;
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
