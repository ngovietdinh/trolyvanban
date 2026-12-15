// Ô chọn bộ luật trên thanh trên — hiện ở mọi màn hình có điều luật. Một lựa chọn dùng chung; hồ sơ đang mở có ngày
// thực hiện hành vi thì "Theo ngày hành vi" tự chọn đúng bộ luật.
import { escapeHtml } from '../ui.js';
import { editionChoices, choice, editionInfo, setChoice, onEdition, setContext, initEdition } from '../legal/edition.js';

/** Màn hình có điều luật (bộ luật các thời kỳ có ô chọn riêng theo ngày nên không hiện ở đó). */
export const LAW_ROUTES = new Set(['legal', 'interview', 'cases', 'theo-doi', 'loi-khai', 'so-do', 'forms', 'binh-luan', 'toa-an', 'kho']);

export function mountEditionPick(el) {
  if (!el) return;
  const PHONE = matchMedia('(max-width: 760px)');
  const WIDE = matchMedia('(min-width: 1500px)');
  const SHORT = { 'blhs-1985': 'BLHS 1985', 'blhs-1999': 'BLHS 1999', 'blhs-2015-2017': 'BLHS 2015-17', 'blhs-2015': 'BLHS 2015', 'blhs-2026': 'BLHS 2026' };
  const draw = () => {
    const info = editionInfo();
    const c = choice();
    const phone = PHONE.matches;
    const wide = WIDE.matches;
    // Màn hình hẹp dùng tên ngắn để thanh trên không bị tràn; điện thoại chỉ hiện tên bộ luật đang áp dụng.
    const name = (x) =>
      x.id === 'auto' ? (phone ? SHORT[info.id] : wide ? `Theo ngày hành vi: ${info.auto ? info.ngan : 'tự chọn'}` : `Theo ngày: ${info.auto ? SHORT[info.id] : 'tự chọn'}`) : wide ? x.ngan : SHORT[x.id];
    el.innerHTML = `<label class="ed-pick-in" title="${escapeHtml(`${info.ten} — ${info.why}`)}"><span class="ed-pick-k">Bộ luật</span>
      <select class="ed-pick-sel" data-edition-sel aria-label="Bộ luật áp dụng: ${escapeHtml(info.ngan)} (${escapeHtml(info.why)})">${editionChoices().map(
        (x) => `<option value="${x.id}" ${x.id === c ? 'selected' : ''}>${escapeHtml(name(x))}</option>`,
      ).join('')}</select></label>`;
    el.querySelector('select').addEventListener('change', (e) => setChoice(e.target.value));
  };
  draw();
  onEdition(draw);
  PHONE.addEventListener('change', draw);
  WIDE.addEventListener('change', draw);
  initEdition();
}

/** Gọi khi đổi màn hình: hiện / ẩn ô chọn, bỏ ngữ cảnh hồ sơ của màn hình trước. */
export function routeEditionPick(el, name) {
  setContext(null);
  if (el) el.hidden = !LAW_ROUTES.has(name);
  document.body.classList.toggle('has-ed-pick', LAW_ROUTES.has(name));
}
