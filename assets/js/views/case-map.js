// Sơ đồ vụ việc: chọn biên bản lời khai hoặc tải tài liệu → xem nhanh bản chất vụ việc, sơ đồ cây hành vi
// theo điều luật, sơ đồ quan hệ – dòng tiền giữa các người, dòng thời gian; xuất Word.
import { edNo, edLabel } from '../legal/edition.js';
import { $, $$, icon, toast, escapeHtml, downloadBlob } from '../ui.js';
import { casesRepo, recordsRepo } from '../legal/repo.js';
import { getRole } from '../legal/roles.js';
import { key } from '../legal/text-sim.js';
import { buildCaseMap, caseMapPrompt, caseMapRefinePrompt, relevantText, mergeAiCaseMap, sanitizeNames, lawContext, sumDropped, CASE_MAP_SYSTEM } from '../legal/case-map.js';
import { diagramFromCaseMap, syncFromCaseMap, emptyDiagram, PRESETS, moneyValue, formatMoney } from '../legal/diagram.js';
import { mountDiagram } from './diagram-editor.js';
import { refineHtml, bindRefine } from './ai-refine.js';
import { lawReasonHtml } from './law-reason.js';
import { kpiHtml, essenceHtml, moneyPanelHtml, personHtml, bindDrill } from './drill.js';
import { applyFlowAction } from '../legal/money-flow.js';
import { emptyLearn, learnVerb, learnIgnore, forgetRule } from '../legal/learn.js';
import { streamClaude, extractJson } from '../lib/ai.js';
import { withCache } from '../lib/cache-mark.js';
import { findCrime } from '../legal/engine.js';
import { focusText, splitText, runChunks, chunkSizeFor, concurrencyFor, ctxFor } from '../lib/ai-chunk.js';
import { buildDocx, safeFileName } from '../lib/docx.js';
import { renderDocumentHtml } from '../lib/render-html.js';
import { store } from '../lib/store.js';
import { dropzoneHtml, bindDropzone, readAll } from './acts-review.js';

const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const LOAI = { tien: 'Tiền, tài sản', 'chi-dao': 'Chỉ đạo, yêu cầu', khac: 'Quan hệ khác' };
const vnDate = (d) => (d ? String(d).split('-').reverse().join('/') : '');

/* ---------------- Sơ đồ quan hệ – dòng tiền (SVG) ---------------- */
export function relationSvg(m, { narrow = false } = {}) {
  const people = m.people.filter((p) => m.edges.some((e) => e.tu === p.ten || e.den === p.ten));
  if (!people.length) return '';
  // Màn hình hẹp: khung vẽ hẹp hơn để chữ không bị thu nhỏ quá mức.
  const W = narrow ? 420 : 860;
  const H = narrow ? (people.length <= 2 ? 260 : people.length <= 4 ? 460 : 560) : people.length <= 2 ? 300 : people.length <= 4 ? 420 : 520;
  const cx = W / 2;
  const cy = H / 2;
  const R = Math.min(W * 0.36, H * 0.36);
  const pos = new Map(people.map((p, i) => {
    const a = people.length === 1 ? 0 : -Math.PI / 2 + (i * 2 * Math.PI) / people.length;
    return [p.ten, { x: people.length === 2 ? cx + (i ? 1 : -1) * W * 0.3 : cx + Math.min(R * 1.25, W / 2 - 82) * Math.cos(a), y: people.length === 2 ? cy : cy + R * Math.sin(a), p }];
  }));
  const pairN = new Map();
  const edges = m.edges
    .filter((e) => pos.has(e.tu) && pos.has(e.den) && e.tu !== e.den)
    .map((e, i) => {
      const a = pos.get(e.tu);
      const b = pos.get(e.den);
      const k = [e.tu, e.den].sort().join('|');
      const nth = pairN.get(k) || 0;
      pairN.set(k, nth + 1);
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy) || 1;
      // Lùi điểm đầu/cuối ra ngoài khung tên; nhiều cạnh cùng cặp thì cong khác nhau.
      const pad = 62;
      const sx = a.x + (dx / len) * pad;
      const sy = a.y + (dy / len) * 26;
      const ex = b.x - (dx / len) * pad;
      const ey = b.y - (dy / len) * 26;
      // Độ cong tính theo chiều chuẩn của cặp người → các mũi tên giữa hai người tách ra hai bên, không chồng nhau.
      const sign = e.tu < e.den ? 1 : -1;
      const bend = (nth % 2 ? -1 : 1) * (Math.floor(nth / 2) + 1) * 46;
      const mx = (sx + ex) / 2 - ((dy * sign) / len) * bend;
      const my = (sy + ey) / 2 + ((dx * sign) / len) * bend;
      // Màn hình hẹp chỉ ghi số tiền (hoặc nội dung) cho gọn; nhãn đặt ở 62% đường cong — các mũi tên chung
      // điểm xuất phát tách nhau ở phía đích nên nhãn không chồng lên nhau.
      const label = (narrow ? e.soTien || e.noiDung || '' : `${e.noiDung || ''}${e.soTien ? ` ${e.soTien}` : ''}`).trim();
      const lim = narrow ? 18 : 34;
      const t = 0.62;
      const qx = (1 - t) * (1 - t) * sx + 2 * t * (1 - t) * mx + t * t * ex;
      const qy = (1 - t) * (1 - t) * sy + 2 * t * (1 - t) * my + t * t * ey;
      return `<g class="cm-edge cm-e-${e.loai}" data-from="${escapeHtml(e.tu)}" data-to="${escapeHtml(e.den)}" style="--i:${i}">
        <path d="M${sx.toFixed(1)},${sy.toFixed(1)} Q${mx.toFixed(1)},${my.toFixed(1)} ${ex.toFixed(1)},${ey.toFixed(1)}" marker-end="url(#cm-arrow-${e.loai})"><title>${escapeHtml(`${e.tu} → ${e.den}: ${label}${e.trich ? `\n“${e.trich}”` : ''}`)}</title></path>
        ${label ? `<text x="${(qx + (qx < cx - 12 ? -8 : qx > cx + 12 ? 8 : 0)).toFixed(1)}" y="${(qy - 4).toFixed(1)}" text-anchor="${qx < cx - 12 ? 'end' : qx > cx + 12 ? 'start' : 'middle'}">${escapeHtml(label.length > lim ? `${label.slice(0, lim - 2)}…` : label)}</text>` : ''}
      </g>`;
    })
    .join('');
  const nodes = [...pos.values()]
    .map(({ x, y, p }, i) => {
      const name = p.ten.length > 22 ? `${p.ten.slice(0, 20)}…` : p.ten;
      const role = (p.vaiTro || '').length > 26 ? `${p.vaiTro.slice(0, 24)}…` : p.vaiTro || '';
      const r = `${p.vaiTro || ''} ${p.suyRa || ''}`;
      const cls = /chỉ đạo/i.test(r) ? 'boss' : /nhận tiền/i.test(r) ? 'recv' : /bị can|bị tạm giữ|tố giác/i.test(r) ? 'suspect' : '';
      return `<g class="cm-node ${cls}" data-node="${escapeHtml(p.ten)}" tabindex="0" role="button" aria-label="${escapeHtml(`${p.ten}${p.vaiTro ? ` — ${p.vaiTro}` : ''}`)}" style="--i:${i}">
        <rect x="${(x - 78).toFixed(1)}" y="${(y - 24).toFixed(1)}" width="156" height="48" rx="12" />
        <text x="${x.toFixed(1)}" y="${(y - 3).toFixed(1)}" text-anchor="middle" class="cm-name">${escapeHtml(name)}</text>
        <text x="${x.toFixed(1)}" y="${(y + 14).toFixed(1)}" text-anchor="middle" class="cm-role">${escapeHtml(role)}</text>
      </g>`;
    })
    .join('');
  const marker = (k) => `<marker id="cm-arrow-${k}" class="cm-m-${k}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" /></marker>`;
  return `<svg class="cm-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Sơ đồ quan hệ, dòng tiền giữa những người liên quan"><defs>${Object.keys(LOAI).map(marker).join('')}</defs>${edges}${nodes}</svg>`;
}

/* ---------------- Báo cáo Word ---------------- */
function mapDoc(m, title, org = {}) {
  const up = (s) => String(s || '').toLocaleUpperCase('vi-VN');
  const p = (text, o = {}) => ({ runs: [{ text, ...o.r }], align: 'justify', indent: !o.noIndent, spaceBefore: o.sb });
  const head = (t) => ({ runs: [{ text: t, bold: true }], align: 'left', spaceBefore: true });
  const body = [];
  if (m.tomTat) body.push(p(m.tomTat));
  body.push(head('I. BẢN CHẤT VỤ VIỆC'));
  m.banChat.forEach((t) => body.push(p(`- ${t}`)));
  body.push(head('II. HÀNH VI THEO ĐIỀU LUẬT'));
  const acts = m.crimes.flatMap((c) => c.items.map((it) => [c.dieu ? `Điều ${edNo(c.dieu)}` : '—', it.ten, it.nguoi.join(', '), it.soTien || '', it.trich || '']));
  body.push(acts.length ? { table: { widths: [0.1, 0.27, 0.18, 0.13, 0.32], header: ['Điều', 'Hành vi', 'Người thực hiện', 'Số tiền', 'Trích dẫn'], rows: acts } } : p('Chưa xác định được hành vi.'));
  if (m.crimes.some((c) => c.dieu && c.can?.yeuTo?.length)) {
    body.push(head('II-b. CĂN CỨ CHỌN ĐIỀU LUẬT'));
    body.push({ table: { widths: [0.18, 0.4, 0.42], header: ['Điều luật', 'Yếu tố cấu thành', 'Câu trích làm căn cứ / còn thiếu'], rows: m.crimes.filter((c) => c.dieu && c.can?.yeuTo?.length).flatMap((c) => c.can.yeuTo.map((y, i) => [i ? '' : `Điều ${c.dieu} — ${c.ten.replace(/^Tội /, '')}`, `${y.ok ? '✓' : '✗'} ${y.label}`, y.ok ? `“${y.quote}”` : `Chưa có trong lời khai${y.hoi ? ` — cần hỏi: ${y.hoi}` : ''}`])) } });
  }
  body.push(head('III. QUAN HỆ, DÒNG TIỀN'));
  body.push(m.edges.length ? { table: { widths: [0.2, 0.2, 0.16, 0.16, 0.28], header: ['Từ', 'Đến', 'Nội dung', 'Số tiền', 'Căn cứ'], rows: m.edges.map((e) => [e.tu, e.den, `${LOAI[e.loai]}: ${e.noiDung}`, e.soTien || '', e.trich || e.src || '']) } } : p('Chưa xác định được quan hệ giữa các người.'));
  body.push(head('IV. NGƯỜI LIÊN QUAN'));
  body.push(m.people.length ? { table: { widths: [0.28, 0.32, 0.25, 0.15], header: ['Họ tên', 'Chức vụ / tư cách (nguyên văn)', 'Vai trò suy ra từ quan hệ', 'Số lần được nhắc'], rows: m.people.map((x) => [x.ten, x.vaiTro || '', x.suyRa ? `${x.suyRa} (suy ra)` : '', String(x.mentions || '')]) } } : p('Chưa xác định.'));
  if ((m.unclear || []).length) {
    body.push(head('IV-b. TÊN CHƯA RÕ (KHÔNG ĐƯA VÀO SƠ ĐỒ)'));
    body.push({ table: { widths: [0.2, 0.4, 0.4], header: ['Tên gọi', 'Lý do chưa rõ', 'Nguyên văn lời khai'], rows: m.unclear.map((u) => [u.ten, u.lyDo || '', (u.cau || []).slice(0, 2).join(' | ')]) } });
  }
  body.push(head('V. DÒNG THỜI GIAN'));
  body.push(m.timeline.length ? { table: { widths: [0.16, 0.6, 0.24], header: ['Thời gian', 'Sự kiện', 'Nguồn'], rows: m.timeline.map((t) => [t.thoiGian, t.suKien, t.src || '']) } } : p('Chưa có mốc thời gian.'));
  body.push(p(`Sơ đồ được lập ${m.ai ? 'bằng AI kết hợp phân tích trên máy' : 'bằng phân tích trên máy'} từ nội dung đã chọn — chỉ để tham khảo, cần đối chiếu với tài liệu, chứng cứ.`, { r: { italic: true } }));
  return {
    typeId: 'so-do-vu-viec',
    header: { parent: up(org.coQuanCapTren), org: up(org.coQuan), number: '', subject: null, placeDate: '' },
    title: { name: 'SƠ ĐỒ, BẢN CHẤT VỤ VIỆC', subject: title },
    authority: null,
    recipients: null,
    body,
    sign: null,
    dualSign: null,
    signers: [{ title: 'NGƯỜI LẬP', hint: '(Ký, ghi rõ họ tên)', name: org.dieuTraVien || '' }],
  };
}

/** Thông báo các mục AI nêu nhưng không có nguyên văn / không đủ căn cứ (đã bỏ hoặc hạ cấp). */
const droppedMsg = (d) => {
  const parts = [d.ten && `${d.ten} tên người (không đủ họ tên / không có nguyên văn)`, d.chucVu && `${d.chucVu} chức vụ`, d.soTien && `${d.soTien} số tiền`, d.trich && `${d.trich} trích dẫn`, d.dongTien && `${d.dongTien} dòng tiền (không có câu nguyên văn làm căn cứ)`].filter(Boolean);
  return `${parts.length ? `Đã bỏ ${parts.join(', ')} do AI nêu nhưng không có nguyên văn trong lời khai / tài liệu.` : ''}${d.dieu ? ` ${d.dieu} hành vi AI gán điều luật chưa đủ căn cứ — chuyển sang “chưa xác định điều luật”.` : ''}`.trim();
};

/** Tên chưa rõ: không đưa vào sơ đồ, nêu riêng kèm lý do và câu nguyên văn để làm rõ. */
export const unclearHtml = (m) =>
  (m.unclear || []).length
    ? `<h3 class="tk-h cm-unclear-h">${icon('alert', 'ic-sm')}Tên chưa rõ <small class="hint">(không đưa vào sơ đồ — chỉ ghi khi có họ tên đầy đủ nguyên văn trong lời khai)</small></h3><ul class="cm-unclear">${m.unclear.map((u) => `<li><strong>${escapeHtml(u.ten)}</strong> <span class="cm-tag cm-unclear-tag">chưa rõ</span><small>${escapeHtml(u.lyDo || '')}</small>${(u.cau || []).slice(0, 2).map((t) => `<q>${escapeHtml(t)}</q>`).join('')}</li>`).join('')}</ul>`
    : '';

/** Tab → loại sơ đồ sửa được. */
const EDITABLE = { ve: 'tong-hop', cay: 'hanh-vi', 'quan-he': 'quan-he', 'dong-tien': 'dong-tien' };

/** Bảng quan hệ / dòng tiền từ phân tích (đối chiếu căn cứ). */
function relTable(m, moneyOnly) {
  const list = m.edges.filter((e) => !moneyOnly || e.loai === 'tien');
  if (!list.length) return `<p class="muted">${moneyOnly ? 'Chưa xác định được dòng tiền (cần câu có hai người và hành động đưa, nhận, chuyển tiền…).' : 'Chưa xác định được quan hệ giữa các người (cần câu có ít nhất hai người cùng hành động: đưa, nhận, chuyển, chỉ đạo…).'} Có thể tự thêm trên sơ đồ.</p>`;
  // Dòng tiền: tổng theo người do máy cộng từ các khoản trên (ghi rõ, không phải số liệu trong lời khai).
  let totals = '';
  if (moneyOnly) {
    const names = [...new Set(list.flatMap((e) => [e.tu, e.den]))];
    const rows = names
      .map((n) => ({ n, out: list.filter((e) => e.tu === n).reduce((s, e) => s + moneyValue(e.soTien), 0), inn: list.filter((e) => e.den === n).reduce((s, e) => s + moneyValue(e.soTien), 0) }))
      .filter((r) => r.out || r.inn);
    if (rows.length) totals = `<h3 class="tk-h">${icon('hash', 'ic-sm')}Tổng theo người <small class="hint">(máy cộng các khoản có số tiền ở bảng trên — để đối chiếu, không phải số liệu trong lời khai)</small></h3><div class="tk-table-wrap"><table class="tk-table"><thead><tr><th>Người</th><th>Tổng đã đưa / chuyển</th><th>Tổng đã nhận</th></tr></thead><tbody>${rows.map((r) => `<tr><td data-l="Người">${escapeHtml(r.n)}</td><td data-l="Đã đưa">${r.out ? formatMoney(r.out) : ''}</td><td data-l="Đã nhận">${r.inn ? formatMoney(r.inn) : ''}</td></tr>`).join('')}</tbody></table></div>`;
  }
  return `<h3 class="tk-h">${icon('layers', 'ic-sm')}Bảng ${moneyOnly ? 'dòng tiền' : 'quan hệ'} từ phân tích</h3><div class="tk-table-wrap"><table class="tk-table"><thead><tr><th>Từ</th><th>Đến</th><th>Nội dung</th><th>Số tiền (nguyên văn)</th><th>Căn cứ</th></tr></thead><tbody>${list.map((e) => `<tr><td data-l="Từ"><button type="button" class="cm-pn" data-person="${escapeHtml(e.tu)}">${escapeHtml(e.tu)}</button></td><td data-l="Đến"><button type="button" class="cm-pn" data-person="${escapeHtml(e.den)}">${escapeHtml(e.den)}</button></td><td data-l="Nội dung"><span class="cm-tag cm-l-${e.loai}">${LOAI[e.loai]}</span> ${escapeHtml(e.noiDung || '')}</td><td data-l="Số tiền">${escapeHtml(e.soTien || '')}</td><td data-l="Căn cứ"><small>${escapeHtml(e.trich || e.src || '')}</small></td></tr>`).join('')}</tbody></table></div>${totals}`;
}

/* ---------------- Màn hình ---------------- */
export function render(ctx, params = []) {
  const openId = String(params[0] || '').startsWith('saved-') ? String(params[0]).slice(6) : '';
  const st = { src: 'records', caseId: params[0] && casesRepo.get(params[0]) ? params[0] : store.get('case-map-case', '') || '', picked: null, tab: 'ban-chat', map: null, title: '', sources: [], known: [], primary: null, dkey: '' };
  let dgCtl = null;
  let refineCtl = null;
  let drillCtl = null;
  const learnNow = () => store.get('cm-learned', null) || emptyLearn();
  // Sơ đồ tùy chỉnh lưu theo hồ sơ (hoặc theo tên tài liệu) — mở lại vẫn còn.
  // Mỗi sơ đồ (tư duy, hành vi, quan hệ, dòng tiền) lưu riêng: khóa hồ sơ + loại sơ đồ.
  const dkeyOf = (preset = 'tong-hop') => (preset === 'tong-hop' ? st.dkey : `${st.dkey}#${preset}`);
  const loadDiagram = (preset) => store.get('diagrams', {})[dkeyOf(preset)] || null;
  const saveDiagram = (d, preset = d?.preset || 'tong-hop') => store.set('diagrams', { ...store.get('diagrams', {}), [dkeyOf(preset)]: { ...d, preset, at: Date.now(), title: st.title } });
  let drop = null;
  const cases = casesRepo.list();
  const recsOf = () => recordsRepo.list((r) => (st.caseId === '' ? true : st.caseId === '-' ? !r.caseId : r.caseId === st.caseId) && (r.qa || []).some((x) => String(x.a || '').trim()));

  ctx.view.innerHTML = `
  <div class="page cm">
    <div class="page-head"><div><h1 class="page-title">Sơ đồ <em>vụ việc</em></h1><p class="page-sub">Chọn các biên bản lời khai hoặc tải tài liệu (Word, PDF, ảnh) — hệ thống dựng nhanh bản chất vụ việc: ai làm gì, với ai, khi nào, bao nhiêu tiền, thuộc điều luật nào; sơ đồ cây hành vi, sơ đồ quan hệ – dòng tiền, dòng thời gian.</p></div></div>
    <section class="panel cm-src">
      <div class="tabs cm-src-tabs" role="tablist"><button class="tab" role="tab" data-src="records" aria-selected="true">${icon('message', 'ic-sm')}Biên bản lời khai</button><button class="tab" role="tab" data-src="files" aria-selected="false">${icon('upload', 'ic-sm')}Tài liệu tải lên</button></div>
      <div class="cm-src-body" data-src-body></div>
      <div class="cm-run">
        ${ctx.hasAI('legal') ? `<label class="check"><input type="checkbox" data-cm-ai />Phân tích sâu bằng AI (${escapeHtml(ctx.ai('legal').label)})</label>` : `<small class="hint">Phân tích trên máy, không gửi dữ liệu ra ngoài.</small>`}
        <span class="spacer"></span>
        <button class="btn btn-ghost" type="button" data-cm-blank title="Tự vẽ sơ đồ logic trên khung trống">${icon('pen', 'ic-sm')}Tự vẽ sơ đồ</button>
        <button class="btn btn-primary" type="button" data-cm-run>${icon('chart', 'ic-sm')}Vẽ sơ đồ</button>
      </div>
      <p class="hint" data-cm-say aria-live="polite"></p>
      <div class="cm-saved" data-cm-saved></div>
    </section>
    <section class="panel cm-result" data-result hidden></section>
    <section class="panel cm-refine" data-cm-refine hidden></section>
  </div>`;
  const v = ctx.view;

  function drawSource() {
    const body = $('[data-src-body]', v);
    $$('[data-src]', v).forEach((b) => b.setAttribute('aria-selected', String(b.dataset.src === st.src)));
    if (st.src === 'files') {
      body.innerHTML = `${dropzoneHtml('Đơn tố giác, báo cáo, kết luận thanh tra, biên bản… (.pdf, .docx, ảnh chụp, .txt)')}<div class="field"><label for="cm-text">Hoặc dán nội dung</label><textarea class="textarea" id="cm-text" rows="5" data-cm-text placeholder="Dán nội dung vụ việc, lời khai…"></textarea></div>`;
      drop = bindDropzone(body);
      return;
    }
    const recs = recsOf();
    if (!st.picked) st.picked = new Set(recs.map((r) => r.id));
    body.innerHTML = `<div class="cm-pick-head"><label for="cm-case" class="hint">Hồ sơ</label><select class="select" id="cm-case" data-cm-case><option value="">Tất cả biên bản</option>${cases.map((c) => `<option value="${c.id}" ${c.id === st.caseId ? 'selected' : ''}>${escapeHtml(c.ten)}</option>`).join('')}<option value="-" ${st.caseId === '-' ? 'selected' : ''}>Biên bản chưa gắn hồ sơ</option></select>${recs.length ? `<label class="check"><input type="checkbox" data-cm-all ${recs.every((r) => st.picked.has(r.id)) ? 'checked' : ''} />Chọn tất cả (${recs.length})</label>` : ''}</div>
      ${
        recs.length
          ? `<ul class="cm-recs">${recs
              .map((r) => `<li><label class="check"><input type="checkbox" data-cm-rec="${r.id}" ${st.picked.has(r.id) ? 'checked' : ''} /><span><strong>${escapeHtml(r.nguoiKhai?.hoTen || 'Chưa ghi tên')} — lần ${r.lan || 1}</strong><small>${escapeHtml(getRole(r.roleId).ten.split('/')[0].trim())}${r.ngay ? ` · ${vnDate(r.ngay)}` : ''} · ${(r.qa || []).filter((x) => String(x.a || '').trim()).length} câu trả lời${r.caseId && st.caseId === '' ? ` · ${escapeHtml(casesRepo.get(r.caseId)?.ten || '')}` : ''}</small></span></label></li>`)
              .join('')}</ul>`
          : `<p class="muted">Chưa có biên bản có nội dung trả lời${st.caseId ? ' trong hồ sơ này' : ''}. Chuyển sang “Tài liệu tải lên” để vẽ sơ đồ từ tệp.</p>`
      }`;
  }

  function drawResult() {
    const host = $('[data-result]', v);
    dgCtl?.destroy();
    dgCtl = null;
    const m = st.map;
    if (!m) return (host.hidden = true);
    host.hidden = false;
    const money = m.edges.filter((e) => e.loai === 'tien').length;
    const TABS = [['ban-chat', 'Bản chất'], ['ve', 'Sơ đồ tư duy'], ['cay', 'Sơ đồ hành vi'], ['quan-he', `Quan hệ (${m.edges.length})`], ['dong-tien', `Dòng tiền (${money})`], ['thoi-gian', `Dòng thời gian (${m.timeline.length})`]];
    host.innerHTML = `<div class="cm-res-head"><div><h2>${icon('chart', 'ic-sm')}${escapeHtml(st.title)}</h2><small>${m.ai ? `AI kết hợp phân tích trên máy${m.aiProgress ? ` (đã xong phần ${m.aiProgress})` : ''}` : 'Phân tích trên máy'} · ${m.people.length} người · ${m.crimes.reduce((s, c) => s + c.items.length, 0)} hành vi · ${m.edges.length} quan hệ · ${m.timeline.length} mốc</small></div><span class="spacer"></span><button class="btn btn-sm btn-ghost" type="button" data-cm-save title="Lưu kết quả phân tích và các sơ đồ để mở lại sau, không cần phân tích lại">${icon('save', 'ic-sm')}Lưu</button><button class="btn btn-sm btn-ghost" type="button" data-cm-preview>${icon('eye', 'ic-sm')}Xem bản in</button><button class="btn btn-sm" type="button" data-cm-export>${icon('download', 'ic-sm')}Xuất Word</button></div>
      <div class="tabs cm-tabs" role="tablist">${TABS.map(([k, l]) => `<button class="tab" role="tab" data-cm-tab="${k}" aria-selected="${st.tab === k}">${l}</button>`).join('')}</div>
      <div class="cm-body" data-cm-body></div>`;
    const body = $('[data-cm-body]', host);
    if (st.tab === 'ban-chat') {
      const total = m.crimes.reduce((s, c) => s + c.items.length, 0);
      body.innerHTML = `<div class="cm-essence">
        ${m.tomTat ? `<blockquote class="cm-sum">${escapeHtml(m.tomTat)}</blockquote>` : ''}
        ${kpiHtml(m)}<div data-drill-host></div>
        ${essenceHtml(m)}
        <ul class="cm-points">${m.banChat.map((t) => `<li>${escapeHtml(t)}</li>`).join('') || '<li class="muted">Chưa rút ra được nội dung then chốt — thử chọn thêm biên bản hoặc dùng AI.</li>'}</ul>
        ${m.people.length ? `<h3 class="tk-h">${icon('user', 'ic-sm')}Người liên quan</h3><div class="cm-people">${m.people.map((p) => `<span class="cm-chip" role="button" tabindex="0" data-person="${escapeHtml(p.ten)}" title="Bấm để xem chi tiết ${escapeHtml(p.ten)}"><strong>${escapeHtml(p.ten)}</strong><small>${p.vaiTro ? `<span title="${escapeHtml(p.chucVuTrich ? `Nguyên văn: “${p.chucVuTrich}”` : 'Chức vụ / tư cách')}">${escapeHtml(p.vaiTro)}</span>` : '<em>chưa có chức vụ trong lời khai</em>'}${p.suyRa ? ` · <span class="cm-infer" title="Suy ra từ quan hệ trong lời khai — không phải chức vụ">theo quan hệ: ${escapeHtml(p.suyRa.toLowerCase())}</span>` : ''}${p.mentions ? ` · ${p.mentions} lần` : ''}</small></span>`).join('')}</div><p class="hint">Họ tên, chức vụ, số tiền chỉ lấy đúng nguyên văn trong lời khai / tài liệu; vai trò “theo quan hệ” là máy suy ra, không phải chức vụ.</p>` : ''}
        ${m.crimes.some((c) => c.dieu) ? `<h3 class="tk-h">${icon('gavel', 'ic-sm')}Điều luật liên quan <small class="hint">(chỉ điều đủ yếu tố cấu thành trong nội dung — mở “Căn cứ” để xem từng yếu tố và câu trích)</small></h3><ul class="cm-law">${m.crimes.filter((c) => c.dieu).map((c) => lawReasonHtml(c)).join('')}</ul>` : '<p class="hint">Chưa có điều luật nào đủ căn cứ trong nội dung — hành vi được ghi là “chưa xác định điều luật”, không gán đại.</p>'}
        ${(m.canLamRo || []).length ? `<h3 class="tk-h">${icon('alert', 'ic-sm')}Điều luật cần làm rõ thêm <small class="hint">(gần đủ yếu tố nhưng còn thiếu yếu tố bắt buộc — chưa đưa vào sơ đồ)</small></h3><ul class="cm-law">${m.canLamRo.map((c) => lawReasonHtml(c, { open: true })).join('')}</ul>` : ''}
        ${(m.chuaRo || []).length ? `<h3 class="tk-h">${icon('alert', 'ic-sm')}Điểm còn thiếu / mâu thuẫn <small class="hint">(AI nêu — cần làm rõ)</small></h3><ul class="cm-points">${m.chuaRo.map((t) => `<li>${escapeHtml(t)}</li>`).join('')}</ul>` : ''}
        ${unclearHtml(m)}
      </div>`;
    } else if (EDITABLE[st.tab]) {
      // Sơ đồ tư duy, hành vi, quan hệ, dòng tiền: đều dựng sẵn từ phân tích và sửa được (thêm, bớt, nối, vẽ…).
      const preset = EDITABLE[st.tab];
      let d = loadDiagram(preset);
      if (!d) {
        d = diagramFromCaseMap(m, { title: st.title, preset });
        saveDiagram(d, preset);
      }
      const intro = { 'hanh-vi': 'Điều luật → hành vi → người thực hiện, kèm trích dẫn làm căn cứ.', 'quan-he': 'Quan hệ giữa các người: tiền, tài sản (vàng), chỉ đạo (đỏ), khác (xám). Chọn một người → “Thêm nhánh con” để thêm người có quan hệ; chọn mũi tên để sửa nội dung, số tiền.', 'dong-tien': 'Dòng tiền chảy từ trái sang phải: nguồn tiền (rút / lấy) và người đưa ở bên trái, người nhận ở bên phải; nhãn mũi tên là số tiền nguyên văn kèm thời điểm. Nét liền: cả người đưa lẫn người nhận cùng khai; nét đứt: chỉ một bên khai. Bấm tên người, số tiền ở bảng bên dưới để xem chi tiết.' }[preset];
      body.innerHTML = `${intro ? `<p class="hint cm-dg-intro">${icon('info', 'ic-sm')}${escapeHtml(intro)}</p>` : ''}${(m.unclear || []).length ? `<p class="hint cm-dg-unclear">${icon('alert', 'ic-sm')}${m.unclear.length} tên chưa rõ nên chưa đưa vào sơ đồ: ${m.unclear.map((u) => `“${escapeHtml(u.ten)}”`).join(', ')} — xem tab Bản chất.</p>` : ''}<div data-cm-dg></div>${preset === 'dong-tien' ? `<div data-money>${moneyPanelHtml(m, { learn: learnNow() })}</div>` : preset === 'quan-he' ? relTable(m, false) : ''}`;
      dgCtl = mountDiagram($('[data-cm-dg]', body), {
        diagram: d,
        title: `${PRESETS[preset].label} — ${st.title}`,
        map: m,
        onChange: (x) => saveDiagram(x, preset),
        onRebuild: st.sources.length ? () => syncFromCaseMap(dgCtl.get(), st.map, { title: st.title }) : null,
        crimeOf: findCrime,
        aiIdeas: ctx.hasAI('legal') ? (node, o) => aiIdeas(node, o) : null,
        profileHtml: (name) => (st.map.people.some((p) => key(p.ten) === key(name)) ? personHtml(st.map, name, { compact: true }) : ''),
      });
      if (st.hl) dgCtl.highlight(st.hl);
    } else {
      body.innerHTML = m.timeline.length ? `<ol class="cm-time">${m.timeline.map((t, i) => `<li style="--i:${i}"><time>${escapeHtml(t.thoiGian)}</time><p>${escapeHtml(t.suKien)}</p>${t.src ? `<small>${escapeHtml(t.src)}</small>` : ''}</li>`).join('')}</ol>` : '<p class="muted">Không tìm thấy mốc thời gian (ngày/tháng/năm) trong nội dung.</p>';
    }
    // Bấm số liệu / tên người / khoản tiền để xem chi tiết ngay (Bản chất, Quan hệ, Dòng tiền).
    drillCtl = bindDrill(body, {
      map: () => st.map,
      learn: learnNow,
      host: () => $('[data-drill-host]', body),
      modal: (html) => ctx.modal(html, { label: 'Chi tiết' }),
      show: (names) => {
        st.hl = names;
        st.tab = 'quan-he';
        st.drill = null;
        drawResult();
      },
      flow: flowAction,
      forget: forgetLearn,
    });
    if (st.tab === 'ban-chat' && st.drill?.kind) drillCtl.open(st.drill.kind, st.drill.arg);
    $$('[data-cm-tab]', host).forEach((b) =>
      b.addEventListener('click', () => {
        st.tab = b.dataset.cmTab;
        st.drill = null;
        st.hl = null;
        drawResult();
      }),
    );
    const org = ctx.settings().legalOrg || {};
    $('[data-cm-export]', host).addEventListener('click', () => {
      downloadBlob(buildDocx(mapDoc(m, st.title, org), 'Sơ đồ vụ việc'), safeFileName(`so-do-vu-viec-${st.title}`), DOCX_MIME);
      toast('Đã xuất sơ đồ, bản chất vụ việc (.docx)');
    });
    $('[data-cm-preview]', host).addEventListener('click', () =>
      ctx.modal(`<button class="btn btn-ghost btn-sm btn-icon modal-close" type="button" aria-label="Đóng" data-close>${icon('x')}</button><div class="preview-modal-body print-area">${renderDocumentHtml(mapDoc(m, st.title, org))}</div><div class="modal-actions"><button class="btn" type="button" data-close>Đóng</button><button class="btn btn-dark" type="button" data-print>${icon('printer', 'ic-sm')}In / PDF</button></div>`, { className: 'modal-preview', label: 'Xem bản in sơ đồ vụ việc', onMount: (box) => box.querySelector('[data-print]').addEventListener('click', () => window.print()) }),
    );
  }

  async function run(btn) {
    const say = (t) => ($('[data-cm-say]', v).textContent = t);
    let sources = [];
    let known = [];
    let primary = null;
    if (st.src === 'records') {
      const recs = recsOf().filter((r) => st.picked?.has(r.id));
      if (!recs.length) return toast('Chọn ít nhất một biên bản', { type: 'error' });
      sources = recs.map((r) => ({ label: `${r.nguoiKhai?.hoTen || 'Người khai'} — lần ${r.lan || 1}`, speaker: r.nguoiKhai?.hoTen || '', text: (r.qa || []).filter((x) => String(x.a || '').trim()).map((x) => x.a).join('\n') }));
      const cs = [...new Set(recs.map((r) => r.caseId).filter(Boolean))].map((id) => casesRepo.get(id)).filter(Boolean);
      known = cs.flatMap((c) => (c.persons || []).map((p) => ({ ten: p.hoTen, vaiTro: getRole(p.roleId).ten.split('/')[0].trim() })));
      primary = cs[0]?.toiDanh?.[0] || recs.find((r) => r.plan?.dieu)?.plan.dieu || null;
      st.title = cs.length === 1 ? cs[0].ten : `${recs.length} biên bản lời khai`;
      st.dkey = cs.length === 1 ? `case:${cs[0].id}` : `recs:${st.caseId || 'all'}`;
    } else {
      const files = drop?.files() || [];
      const pasted = $('[data-cm-text]', v)?.value || '';
      if (!files.length && !pasted.trim()) return toast('Chọn tệp hoặc dán nội dung', { type: 'error' });
      btn.disabled = true;
      try {
        const text = await readAll(files, pasted, say);
        sources = [{ label: files.map((f) => f.name).join(', ') || 'Nội dung dán', text }];
        st.title = files[0]?.name.replace(/\.[^.]+$/, '') || 'Nội dung tải lên';
        st.dkey = `file:${st.title}`;
      } catch (err) {
        btn.disabled = false;
        say('');
        return toast(err.message, { type: 'error', timeout: 5000 });
      }
    }
    btn.disabled = true;
    // Kết quả phân tích trên máy hiện ngay; AI (nếu chọn) bổ sung dần theo từng phần, có thể dừng bất cứ lúc nào.
    const offline = buildCaseMap({ sources, known, primary, learn: store.get('cm-learned', null) });
    Object.assign(st, { sources, known, primary });
    st.map = offline;
    syncSaved();
    saveResult();
    if (!EDITABLE[st.tab]) st.tab = 'ban-chat';
    drawResult();
    drawRefine();
    $('[data-result]', v).scrollIntoView({ behavior: 'smooth', block: 'start' });
    if (!$('[data-cm-ai]', v)?.checked) {
      btn.disabled = false;
      return say('');
    }
    const ai = ctx.ai('legal');
    const who = ai.local ? 'AI trên máy' : ai.label;
    const ctl = new AbortController();
    const stop = document.createElement('button');
    stop.type = 'button';
    stop.className = 'btn btn-sm';
    stop.dataset.cmStop = '';
    stop.innerHTML = `${icon('stop', 'ic-sm')}Dừng AI`;
    stop.addEventListener('click', () => ctl.abort());
    btn.after(stop);
    const full = sources.map((s) => `${s.speaker ? `[Lời khai của ${s.speaker} — ${s.label}]` : `[${s.label}]`}\n${s.text}`).join('\n\n');
    const size = chunkSizeFor(ai);
    const chunks = splitText(focusText(full, { min: size }), size);
    // Ứng viên điều luật tính một lần từ toàn bộ nội dung (lời nhắc cố định giữa các phần → đọc lại từ cache).
    const law = lawContext(full, { primary }).catalog;
    let acc = offline;
    let done = 0;
    const dropped = { chucVu: 0, soTien: 0, trich: 0, ten: 0, dieu: 0, dongTien: 0 };
    const addDropped = (d) => d && Object.keys(dropped).forEach((k) => (dropped[k] += d[k] || 0));
    try {
      const run = await runChunks(
        chunks,
        async (chunk, i, n) => {
          const out = await streamClaude({ provider: ai.provider, apiKey: ai.apiKey, model: ai.model, system: CASE_MAP_SYSTEM, effort: 'medium', maxTokens: n > 1 ? 2500 : 4000, cache: true, signal: ctl.signal, timeoutRetry: n > 1 ? false : undefined, messages: [{ role: 'user', content: caseMapPrompt(chunk, { known, primary, law, part: n > 1 ? [i + 1, n] : null }) }] });
          acc = mergeAiCaseMap(acc, out, { append: done > 0, source: full, primary });
          addDropped(acc.verifyDropped);
          done++;
          // Vẽ lại ngay sau mỗi phần để người dùng thấy sơ đồ đầy dần.
          st.map = { ...acc, aiProgress: n > 1 ? `${i + 1}/${n}` : '' };
          drawResult();
        },
        { signal: ctl.signal, concurrency: concurrencyFor(ai), minSize: Math.round(size / 4), onProgress: (i, n) => say(n > 1 ? `${who} đang bổ sung phần ${i}/${n} (nội dung dài được chia nhỏ để không bị hết thời gian chờ) — sơ đồ trên máy đã hiện ở dưới.` : `${who} đang phân tích sâu — sơ đồ trên máy đã hiện ở dưới.`) },
      );
      if (sumDropped(dropped)) toast(droppedMsg(dropped), { type: 'info', timeout: 7000 });
      if (run.errors.length) toast(`AI không trả lời ${run.errors.length}/${run.total} phần — sơ đồ dùng kết quả trên máy cho các phần đó.`, { type: 'info', timeout: 6000 });
      if (ctl.signal.aborted && done) toast(`Đã dừng AI sau ${done}/${chunks.length} phần — giữ kết quả đã có.`, { type: 'info' });
    } catch (err) {
      if (!ctl.signal.aborted) toast(`${err.message} — đang dùng sơ đồ phân tích trên máy.`, { type: 'error', timeout: 6000 });
    }
    st.map = { ...acc, aiProgress: '' };
    syncSaved();
    saveResult();
    drawResult();
    stop.remove();
    btn.disabled = false;
    say('');
  }

  /* ---------- Yêu cầu AI làm tiếp trên sơ đồ ---------- */
  function drawRefine() {
    const box = $('[data-cm-refine]', v);
    refineCtl?.destroy();
    refineCtl = null;
    box.hidden = !st.map || !st.sources.length;
    if (box.hidden) return;
    const ai = ctx.hasAI('legal') ? ctx.ai('legal') : null;
    box.innerHTML = refineHtml({
      ai,
      title: 'Yêu cầu AI làm tiếp trên sơ đồ',
      placeholder: 'Ví dụ: bổ sung dòng tiền giữa các người, làm rõ vai trò của kế toán, tách hành vi theo từng điều luật, bỏ người không liên quan…',
      hint: 'AI sửa, bổ sung sơ đồ đang có theo yêu cầu (đối chiếu lại tài liệu gốc). Có thể gửi nhiều lần; bấm Hoàn tác để trở lại kết quả trước.',
      offlineHint: 'Kết nối AI trong Cài đặt để yêu cầu AI bổ sung, sửa sơ đồ theo ý muốn. Bạn vẫn có thể tự sửa ở tab “Vẽ & chỉnh sửa”.',
    });
    if (!ai) return;
    refineCtl = bindRefine(box, {
      context: () => ({ people: st.map.people.map((p) => p.ten), extra: ['Bổ sung hành vi còn thiếu theo điều luật', 'Gộp các hành vi trùng nhau'] }),
      snapshot: () => JSON.stringify({ map: st.map, ds: Object.values(EDITABLE).map((p) => [p, loadDiagram(p)]) }),
      restore: (snapStr) => {
        const o = JSON.parse(snapStr);
        st.map = o.map;
        (o.ds || []).forEach(([p, d]) => d && saveDiagram(d, p));
        drawResult();
        saveResult();
      },
      run: async (request, { signal, say }) => {
        const who = ai.local ? 'AI trên máy' : ai.label;
        const max = ctxFor(ai, 12000, 5000);
        const full = st.sources.map((x) => `${x.speaker ? `[Lời khai của ${x.speaker} — ${x.label}]` : `[${x.label}]`}\n${x.text}`).join('\n\n');
        say(`${who} đang thực hiện yêu cầu trên sơ đồ hiện tại…`);
        const out = await streamClaude({ provider: ai.provider, apiKey: ai.apiKey, model: ai.model, system: CASE_MAP_SYSTEM, effort: 'medium', maxTokens: 5000, signal, messages: [{ role: 'user', content: caseMapRefinePrompt(st.map, request, { source: relevantText(full, request, max), primary: st.primary, max, law: lawContext(full, { primary: st.primary }).catalog }) }] });
        const next = mergeAiCaseMap(st.map, out, { replace: true, source: full, primary: st.primary });
        const dr = next.verifyDropped;
        if (dr && sumDropped(dr)) toast(droppedMsg(dr), { type: 'info', timeout: 7000 });
        const before = st.map;
        st.map = { ...next, aiProgress: '' };
        // Các sơ đồ đã sửa (tư duy, hành vi, quan hệ, dòng tiền) cập nhật theo, giữ vị trí, nhãn đã sửa và phần tự thêm.
        syncSaved();
        drawResult();
        const diff = (a, b, label) => (b - a ? `${b - a > 0 ? '+' : ''}${b - a} ${label}` : '');
        const acts = (m) => m.crimes.reduce((n, c) => n + c.items.length, 0);
        const summary = [diff(before.people.length, st.map.people.length, 'người'), diff(acts(before), acts(st.map), 'hành vi'), diff(before.edges.length, st.map.edges.length, 'quan hệ'), diff(before.timeline.length, st.map.timeline.length, 'mốc')].filter(Boolean).join(', ');
        toast('AI đã cập nhật sơ đồ theo yêu cầu');
        saveResult();
        return [next.note, summary].filter(Boolean).join(' · ') || 'Đã cập nhật sơ đồ';
      },
    });
  }

  /** Sơ đồ tự vẽ đã lưu của hồ sơ này: cập nhật phần tự sinh theo sơ đồ vụ việc mới (giữ phần đã sửa / tự thêm). */
  /* ---------- Lưu / mở lại kết quả phân tích (kèm các sơ đồ đã sửa theo hồ sơ) ---------- */
  const SAVES = 'case-map-saves';
  function saveResult(name) {
    if (!st.map || !st.dkey) return;
    const { aiProgress, verifyDropped, ...map } = st.map;
    // Giữ nội dung nguồn (rút gọn) để AI làm tiếp vẫn đối chiếu được lời khai khi mở lại.
    let budget = 120000;
    const sources = (st.sources || []).map((x) => {
      const text = String(x.text || '').slice(0, Math.max(0, Math.min(40000, budget)));
      budget -= text.length;
      return { ...x, text };
    });
    const all = store.get(SAVES, []) || [];
    const old = all.find((x) => x.id === st.dkey);
    const item = { id: st.dkey, title: name || old?.title || st.title, map, sources, known: st.known, primary: st.primary, at: Date.now(), manual: !!name || !!old?.manual };
    store.set(SAVES, [item, ...all.filter((x) => x.id !== st.dkey)].slice(0, 40));
    drawSaved();
  }
  function drawSaved() {
    const host = $('[data-cm-saved]', v);
    const all = store.get(SAVES, []) || [];
    if (!all.length) return (host.innerHTML = '');
    const when = (t) => new Date(t).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' });
    host.innerHTML = `<details class="cm-saved-box" ${host.querySelector('details')?.open ? 'open' : ''}><summary>${icon('save', 'ic-sm')}Kết quả đã lưu (${all.length}) <small>— mở lại bản chất, sơ đồ tư duy, hành vi, quan hệ, dòng tiền mà không cần phân tích lại</small></summary>
      <ul class="cm-saved-list">${all.map((x) => `<li data-save-id="${escapeHtml(x.id)}"><span><strong>${escapeHtml(x.title)}</strong><small>${when(x.at)} · ${x.map?.people?.length || 0} người · ${(x.map?.crimes || []).reduce((n, c) => n + c.items.length, 0)} hành vi · ${x.map?.edges?.length || 0} quan hệ${x.map?.ai ? ' · có AI' : ''}</small></span><button type="button" class="btn btn-sm" data-save-open>Mở</button><button type="button" class="btn btn-ghost btn-sm btn-icon" data-save-del aria-label="Xóa kết quả đã lưu">${icon('trash', 'ic-sm')}</button></li>`).join('')}</ul></details>`;
  }
  function openSaved(id) {
    const x = (store.get(SAVES, []) || []).find((y) => y.id === id);
    if (!x) return;
    Object.assign(st, { map: sanitizeNames(x.map), sources: x.sources || [], known: x.known || [], primary: x.primary || null, title: x.title, dkey: x.id, tab: 'ban-chat' });
    drawResult();
    drawRefine();
    $('[data-result]', v).scrollIntoView({ behavior: 'smooth', block: 'start' });
    toast(`Đã mở “${x.title}”`);
  }

  /** Khoản tiền / quan hệ sửa trực tiếp: áp lên sơ đồ hiện tại và ghi nhớ cho các lần phân tích sau. */
  function flowAction(id, action) {
    const r = applyFlowAction(st.map, id, action);
    if (!r) return;
    let L = learnNow();
    const vk = (r.verb || '').toLowerCase();
    if (action === 'bo') L = learnIgnore(L, r.trich);
    else if (vk) L = learnVerb(L, vk, action === 'dao' ? { dao: !L.verbs[key(vk)]?.dao } : r.patch);
    store.set('cm-learned', L);
    st.drill = drillCtl ? { kind: drillCtl.state.kind, arg: drillCtl.state.arg } : null;
    st.map = r.map;
    syncSaved();
    saveResult();
    drawResult();
    toast(action === 'bo' ? 'Đã bỏ khỏi dòng tiền — máy ghi nhớ câu này' : vk ? `Đã áp dụng — máy ghi nhớ cách hiểu “${vk}” cho lần phân tích sau` : 'Đã áp dụng');
  }
  function forgetLearn(kind, k) {
    store.set('cm-learned', forgetRule(learnNow(), kind, k));
    st.drill = drillCtl ? { kind: drillCtl.state.kind, arg: drillCtl.state.arg } : null;
    drawResult();
    toast('Đã quên quy tắc — áp dụng cho lần phân tích sau');
  }

  function syncSaved() {
    for (const p of Object.values(EDITABLE)) {
      const d = loadDiagram(p);
      if (d) saveDiagram(syncFromCaseMap({ preset: p, ...d }, st.map, { title: st.title }), p);
    }
  }

  /** AI gợi ý nhánh con cho một hình của sơ đồ (phần tóm tắt vụ việc cố định → đọc lại từ cache giữa các lần hỏi). */
  async function aiIdeas(node, { path, children, signal }) {
    const ai = ctx.ai('legal');
    const m = st.map || {};
    const brief = [m.tomTat, ...(m.banChat || []).slice(0, 8).map((x) => `- ${x}`)].filter(Boolean).join('\n').slice(0, ctxFor(ai, 3000, 1500));
    const out = await streamClaude({
      provider: ai.provider,
      apiKey: ai.apiKey,
      model: ai.model,
      system: CASE_MAP_SYSTEM,
      effort: 'low',
      maxTokens: 700,
      cache: true,
      signal,
      messages: [{ role: 'user', content: withCache(`Đang lập sơ đồ tư duy để làm rõ vụ việc "${st.title}".${brief ? `\nTÓM TẮT VỤ VIỆC:\n${brief}` : ''}\nNhiệm vụ: gợi ý 5–8 nhánh con cho một ý trên sơ đồ — mỗi nhánh là một đầu mục ngắn (≤ 12 từ) cần làm rõ, phát triển hoặc kiểm chứng; không trùng nhánh đã có; không suy diễn ngoài vụ việc. Chỉ trả về JSON: {"nhanh":["…"]}\n`, `\nÝ ĐANG XÉT: ${path.filter(Boolean).join(' → ')}${node.sub ? ` (${node.sub})` : ''}\nNHÁNH ĐÃ CÓ: ${children.filter(Boolean).join('; ') || '(chưa có)'}`) }],
    });
    const j = extractJson(out);
    return (j?.nhanh || j?.y || []).map((x) => String(typeof x === 'string' ? x : x?.ten || x?.text || '').trim()).filter(Boolean).slice(0, 10);
  }

  function startBlank() {
    Object.assign(st, { sources: [], known: [], primary: null, title: 'Sơ đồ tự vẽ', dkey: 'blank', tab: 've' });
    st.map = { tomTat: '', banChat: [], crimes: [], people: [], edges: [], timeline: [], amounts: [] };
    // Sơ đồ trống: bắt đầu bằng chủ đề trung tâm, kiểu sơ đồ tư duy.
    if (!loadDiagram()) saveDiagram({ ...emptyDiagram(), layout: 'mindmap', nodes: [{ id: 'root', kind: 'root', label: 'Chủ đề trung tâm', sub: '', x: 0, y: 0, origin: 'user' }] });
    drawResult();
    drawRefine();
    $('[data-result]', v).scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  v.addEventListener('click', (e) => {
    if (e.target.closest('[data-cm-blank]')) return startBlank();
    const sv = e.target.closest('[data-save-id]');
    if (sv && e.target.closest('[data-save-open]')) return openSaved(sv.dataset.saveId);
    if (sv && e.target.closest('[data-save-del]')) {
      const all = store.get(SAVES, []) || [];
      const x = all.find((y) => y.id === sv.dataset.saveId);
      store.set(SAVES, all.filter((y) => y.id !== sv.dataset.saveId));
      drawSaved();
      return toast(`Đã xóa “${x?.title || ''}” khỏi danh sách (các sơ đồ đã sửa vẫn giữ theo hồ sơ)`);
    }
    if (e.target.closest('[data-cm-save]')) {
      return ctx.modal(
        `<h2 class="modal-title">Lưu kết quả phân tích</h2><p class="hint">Lưu bản chất vụ việc và các sơ đồ (tư duy, hành vi, quan hệ, dòng tiền) để mở lại sau, không cần phân tích lại.</p><form class="auth-form" data-f><div class="field"><label for="cm-save-name">Tên</label><input class="input" id="cm-save-name" name="ten" value="${escapeHtml(st.title)}" maxlength="150" /></div><div class="modal-actions"><button class="btn" type="button" data-close>Hủy</button><button class="btn btn-primary" type="submit">${icon('save', 'ic-sm')}Lưu</button></div></form>`,
        {
          label: 'Lưu kết quả phân tích',
          onMount(box, close) {
            box.querySelector('[name="ten"]').select();
            box.querySelector('[data-f]').addEventListener('submit', (ev) => {
              ev.preventDefault();
              const name = new FormData(ev.target).get('ten').trim() || st.title;
              saveResult(name);
              close();
              toast(`Đã lưu “${name}” — mở lại ở mục “Kết quả đã lưu”`);
            });
          },
        },
      );
    }
    const s = e.target.closest('[data-src]');
    if (s) {
      st.src = s.dataset.src;
      return drawSource();
    }
    if (e.target.closest('[data-cm-run]')) run(e.target.closest('[data-cm-run]'));
  });
  v.addEventListener('change', (e) => {
    if (e.target.matches('[data-cm-case]')) {
      st.caseId = e.target.value;
      store.set('case-map-case', st.caseId);
      st.picked = null;
      return drawSource();
    }
    if (e.target.matches('[data-cm-all]')) {
      st.picked = new Set(e.target.checked ? recsOf().map((r) => r.id) : []);
      return drawSource();
    }
    const r = e.target.closest('[data-cm-rec]');
    if (r) {
      r.checked ? st.picked.add(r.dataset.cmRec) : st.picked.delete(r.dataset.cmRec);
      const all = $('[data-cm-all]', v);
      if (all) all.checked = recsOf().every((x) => st.picked.has(x.id));
    }
  });
  drawSource();
  drawSaved();
  // Mở thẳng một kết quả đã lưu (ví dụ từ Phân tích lời khai).
  if (openId) openSaved(openId);
  return () => {
    dgCtl?.destroy();
    refineCtl?.destroy();
  };
}
