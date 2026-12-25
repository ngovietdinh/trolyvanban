// Văn bản nên xem cho một tội danh. Dữ liệu chọn tay từ nguyên văn (scripts/thu-vien/goi-y.tsv → goi-y.json): mỗi điều có câu trích
// đã đối chiếu và câu "khi nào cần xem". Tội chưa soát tay chỉ hiện chỗ văn bản nêu đích danh điều BLHS, không đoán theo từ trùng.
import { loadSuggestData } from './library.js';

/** Công dụng của từng điều, theo thứ tự hiện. */
export const VIEC = [
  ['tq', 'Thẩm quyền, trình tự'],
  ['dh', 'Xác định hành vi, tình tiết'],
  ['cc', 'Thu thập chứng cứ, giám định, định giá'],
  ['hc', 'Xử phạt hành chính khi không đủ dấu hiệu tội phạm'],
  ['bt', 'Thu hồi tài sản, bồi thường'],
  ['dc', 'Văn bản có nêu tội danh này'],
];

const range = (s) =>
  s.split(' ').flatMap((x) => {
    const [a, b] = x.split('-');
    return b ? Array.from({ length: +b - +a + 1 }, (_, i) => String(+a + i)) : [a];
  });

/** Hành vi tương ứng bị xử phạt hành chính theo NĐ 282/2025/NĐ-CP (an ninh, trật tự): điều BLHS → điều Nghị định. */
const XP_ANTT = Object.fromEntries(
  Object.entries({ 8: '134 155 318', 12: '304 305 306', 18: '172 173 174 176 178', 21: '347-350', 22: '337 338', 26: '330', 30: '247 249 250 255 256 256a', 32: '329', 34: '327 328', 36: '321 322', 37: '140 185', 43: '186' }).flatMap(([nd, b]) => range(b).map((x) => [x, nd])),
);

/** [{ viec, id, so, k, d, trich, khi }] cho một điều BLHS 2015. d: kết quả loadSuggestData(). */
function suggestOf(d, dieu) {
  const tay = d.tay[dieu];
  if (tay) return tay.map(([viec, id, so, k, diem, trich, khi]) => ({ viec, id, so, k, d: diem, trich, khi }));
  const xp = XP_ANTT[dieu] ? [{ viec: 'hc', id: 'xp-antt', so: XP_ANTT[dieu], k: '', d: '', trich: '', khi: 'Không đủ dấu hiệu tội phạm: đối chiếu mức xử phạt' }] : [];
  const dan = (d.dan[dieu] || []).filter((x) => x[2]).flatMap(([id, sos]) => sos.map((so) => ({ viec: 'dc', id, so, k: '', d: '', trich: '', khi: '' })));
  return [...xp, ...dan];
}

/** Mọi điều BLHS 2015 có gợi ý: { "341": [dòng…] }. */
export async function loadSuggest() {
  const d = await loadSuggestData();
  const map = {};
  for (const so of new Set([...Object.keys(d.tay), ...Object.keys(XP_ANTT), ...Object.keys(d.dan)])) {
    const rows = suggestOf(d, so);
    if (rows.length) map[so] = rows;
  }
  return { map, soat: new Set(Object.keys(d.tay)) };
}
