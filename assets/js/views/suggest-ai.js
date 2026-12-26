// Khung "AI gợi ý theo vụ việc" (Cây hỏi đáp, hồ sơ vụ án). Ba bước: ghi tóm tắt → đọc lại nội dung sẽ gửi (đã che thông tin
// cá nhân) và đồng ý gửi → bảng điều luật đã đối chiếu nguyên văn. Xử lý ở legal/suggest-ai.js.
import { $, icon, escapeHtml } from '../ui.js';
import { loadCatalog, loadTitles } from '../legal/library.js';
import { maskText, unmask } from '../legal/mask.js';
import { goiYTheoVuViec, mucGui } from '../legal/suggest-ai.js';
import { suggestTable } from './thu-vien.js';

const MIN = 40;
let seq = 0;

const daiQua = (ai, t) => {
  const max = mucGui(ai).vuViec;
  return t.length > max ? `Nội dung dài ${t.length.toLocaleString('vi-VN')} ký tự, ${ai.label} nhận tối đa ${max.toLocaleString('vi-VN')}. Bỏ bớt phần thủ tục, giữ hành vi, giấy tờ, tài sản và vật chứng.` : '';
};
const demChu = (dem) => {
  const l = Object.entries(dem).map(([loai, n]) => `${n} ${loai}`);
  return l.length > 1 ? `${l.slice(0, -1).join(', ')} và ${l.at(-1)}` : l[0] || '';
};

/** o: { toi: 'Điều 341. …', text: tóm tắt có sẵn, alive } */
export function fillSuggestAi(ctx, box, { toi = '', text = '', alive = () => true } = {}) {
  if (!box) return;
  const id = `gyai-${++seq}`;
  const s = { buoc: 'nhap', goc: text, gui: '', che: null, kq: null, loi: '', dang: '', ctl: null };
  const ve = () => alive() && box.isConnected && draw();

  function draw() {
    const ai = ctx.ai('legal');
    const head = `<h2>${icon('sparkles', 'ic-sm')}AI gợi ý theo vụ việc</h2>
      <p class="hint">AI đọc tình tiết rồi chọn điều nên xem trong Thư viện pháp luật. Phần mềm đối chiếu từng câu trích với nguyên văn, câu không khớp thì bỏ.</p>`;
    let than;
    if (!ai) {
      than = ctx.can('legal.ai')
        ? '<p class="gyai-trong">Chưa có dịch vụ AI nào được khai báo. <a href="#settings">Khai báo AI trong Cài đặt</a></p>'
        : '<p class="gyai-trong">Tài khoản này chưa được phép gửi nội dung vụ việc cho AI trực tuyến. <a href="#settings">Kết nối AI chạy trên máy trong Cài đặt</a></p>';
    } else if (s.buoc === 'nhap') {
      than = `<form class="gyai-form" data-gyai-nhap>
        <div class="field${s.loi ? ' invalid' : ''}"><label for="${id}-goc">Tóm tắt vụ việc</label>
          <textarea class="textarea" id="${id}-goc" rows="5" aria-describedby="${id}-goc-ht">${escapeHtml(s.goc)}</textarea>
          <small class="hint" id="${id}-goc-ht">Ghi rõ hành vi, loại giấy tờ hoặc tài sản, nơi xảy ra, vật chứng đã thu giữ.</small>
          ${s.loi ? `<p class="err gyai-loi" role="alert">${escapeHtml(s.loi)}</p>` : ''}</div>
        <button class="btn" type="submit">${ai.local ? 'Tìm điều luật bằng AI trên máy' : 'Xem nội dung sẽ gửi'}</button></form>`;
    } else if (s.buoc === 'duyet') {
      const n = demChu(s.che.dem);
      than = `<form class="gyai-form" data-gyai-gui>
        <div class="field"><label for="${id}-gui">Nội dung sẽ gửi tới ${escapeHtml(ai.label)}</label>
          <textarea class="textarea" id="${id}-gui" rows="7" aria-describedby="${id}-gui-ht">${escapeHtml(s.gui)}</textarea>
          <small class="hint" id="${id}-gui-ht">${n ? `Đã che ${escapeHtml(n)}.` : 'Không thấy thông tin cá nhân cần che.'} Phần mềm có thể sót tên, địa chỉ: đọc lại và sửa trước khi gửi.</small></div>
        ${s.loi ? `<p class="note warn" role="alert">${icon('alert', 'ic-sm')}<span>${escapeHtml(s.loi)}</span></p>` : ''}
        <p class="note">${icon('info', 'ic-sm')}<span>Nội dung trên${toi ? ' và tên tội danh' : ''} sẽ rời khỏi máy, tới dịch vụ ${escapeHtml(ai.label)} bên ngoài. Không gửi thông tin thuộc bí mật nhà nước.</span></p>
        <div class="gyai-nut"><button class="btn btn-primary" type="submit">${s.loi ? 'Gửi lại' : `Đồng ý, gửi tới ${escapeHtml(ai.label)}`}</button><button class="btn" type="button" data-gyai-sua>Sửa tóm tắt</button></div></form>`;
    } else if (s.buoc === 'chay') {
      than = `<div class="gyai-chay" role="status"><p>${escapeHtml(s.dang)}</p><button class="btn btn-sm" type="button" data-gyai-dung>Dừng</button></div>`;
    } else than = ketQua(s.kq);
    box.innerHTML = `<section class="al-rel-sec tv-rel-sec gyai" data-no-law-link>${head}${than}</section>`;
    bind(ai);
  }

  function ketQua({ rows, bo, daTra, bang }) {
    const nBo = bo.khongCo + bo.saiTrich + bo.ketLuan;
    const ly = [bo.saiTrich && `${bo.saiTrich} câu trích không khớp nguyên văn`, bo.khongCo && `${bo.khongCo} dòng không chỉ ra được điều luật`, bo.ketLuan && `${bo.ketLuan} dòng viết như kết luận tội`].filter(Boolean).join(', ');
    const chan = `<div class="gyai-nut"><button class="btn btn-sm" type="button" data-gyai-sua>Sửa tóm tắt, tìm lại</button></div>`;
    if (!rows.length) return `<p class="gyai-trong">${daTra ? `AI đã đọc ${daTra} điều nhưng không có điều nào giữ lại được.` : 'Không tra được điều nào theo tình tiết đã ghi.'}${nBo ? ` Đã bỏ ${ly}.` : ''} Ghi thêm chi tiết về hành vi, giấy tờ, tài sản rồi tìm lại.</p>${chan}`;
    return `<p class="gyai-tom">Giữ lại ${rows.length} điều trong ${daTra} điều đã đọc.${nBo ? ` Đã bỏ ${ly}.` : ''}</p>${bang}
      <p class="hint">Câu trích đã khớp nguyên văn, còn cột “Tình tiết cần đối chiếu” do AI viết và có thể sai. Đây là gợi ý để tra cứu, chưa phải căn cứ áp dụng.</p>${chan}`;
  }

  async function chay(ai) {
    const ctl = new AbortController();
    Object.assign(s, { buoc: 'chay', dang: 'Đang chuẩn bị…', loi: '', ctl });
    ve();
    try {
      const map = s.che.map;
      const kq = await goiYTheoVuViec({ ai: { provider: ai.provider, apiKey: ai.apiKey, model: ai.model }, toi, vuViec: s.gui, signal: ctl.signal, onStep: (t) => ((s.dang = t), ve()) });
      const [cat, titles] = await Promise.all([loadCatalog(), loadTitles()]);
      kq.bang = suggestTable(cat, titles, kq.rows.map((r) => ({ ...r, khi: unmask(r.khi, map) })), { cot: 'Tình tiết cần đối chiếu' });
      Object.assign(s, { buoc: 'xong', kq });
    } catch (err) {
      if (s.ctl !== ctl) return;
      Object.assign(s, { buoc: ai.local ? 'nhap' : 'duyet', loi: ctl.signal.aborted ? 'Đã dừng, chưa có kết quả.' : err.message });
    }
    ve();
  }

  function bind(ai) {
    $('[data-gyai-nhap]', box)?.addEventListener('submit', (e) => {
      e.preventDefault();
      s.goc = $(`#${id}-goc`, box).value.trim();
      s.loi = s.goc.length < MIN ? 'Tóm tắt quá ngắn để tra. Ghi ít nhất một, hai câu về hành vi và vật chứng.' : daiQua(ai, s.goc);
      if (s.loi) {
        draw();
        return $(`#${id}-goc`, box).focus();
      }
      // AI trên máy, máy chủ nội bộ: nội dung không ra Internet nên không cần che, không cần hỏi.
      s.che = ai.local ? { text: s.goc, map: new Map(), dem: {} } : maskText(s.goc);
      s.gui = s.che.text;
      if (ai.local) return chay(ai);
      s.buoc = 'duyet';
      draw();
      $(`#${id}-gui`, box).focus();
    });
    $('[data-gyai-gui]', box)?.addEventListener('submit', (e) => {
      e.preventDefault();
      s.gui = $(`#${id}-gui`, box).value.trim();
      if (!s.gui) return;
      s.loi = daiQua(ai, s.gui);
      if (s.loi) return draw();
      chay(ai);
    });
    $('[data-gyai-sua]', box)?.addEventListener('click', () => {
      Object.assign(s, { buoc: 'nhap', loi: '' });
      draw();
      $(`#${id}-goc`, box).focus();
    });
    $('[data-gyai-dung]', box)?.addEventListener('click', () => s.ctl?.abort());
  }
  draw();
}
