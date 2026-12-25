// Hồ sơ vụ án: thông tin vụ án, người tham gia tố tụng, kế hoạch hỏi, biên bản, đối chiếu lời khai.
import { edNo, edArt, edLabel } from '../legal/edition.js';
import { $, $$, icon, toast, escapeHtml, warnMissing } from '../ui.js';
import { deleteWithUndo, repoOps } from '../lib/undo-delete.js';
import { casesRepo, recordsRepo, plansRepo, deleteCase, legalDocsRepo } from '../legal/repo.js';
import { findForm, LOAI } from '../legal/forms-catalog.js';
import { confirmDeleteRecords } from './interview.js';
import { PERSON_FIELDS, newRecord } from '../legal/record.js';
import { ROLES, getRole } from '../legal/roles.js';
import { findCrime, generatePlan } from '../legal/engine.js';
import { localContradictions, aiContradictions } from '../legal/assist.js';
import { relativeTime } from '../lib/vn-date.js';
import { uid } from '../lib/store.js';
import { applyPlanOverlay } from '../legal/plan-overlay.js';
import { attachSuggest, headingSuggestions } from '../lib/suggest.js';
import { openRecordUpload } from './record-upload.js';
import { openNextStatement, hasPrevious } from './next-statement.js';
import { qaToText } from '../legal/record.js';
import { anLeForDieu, findAnLe } from '../legal/an-le-catalog.js';
import { fillGuide } from './apply-guide.js';
import { fillSuggestAi } from './suggest-ai.js';
import { loadAnLeData, suggestAnLe } from '../legal/an-le-data.js';
import { openAnLeView, exportAnLeWord, cap1 } from './an-le-view.js';
import { desktop, isDesktop } from '../lib/platform.js';
import { linkedFiles } from './tai-lieu-may.js';

const CASE_TABS = ['persons', 'records', 'plans', 'ldocs', 'mau', 'an-le', 'tep-may', 'cross'];
const cut = (s, n) => (s.length > n ? `${s.slice(0, n).replace(/\s+\S*$/, '')}…` : s);

/** Nội dung hồ sơ để so với tình huống án lệ: tên vụ, tóm tắt, tên tội danh, hỏi – đáp của mọi biên bản. */
function caseTextOf(c, recs) {
  return [c.ten, c.tomTat, ...(c.toiDanh || []).map((d) => findCrime(d)?.ten || ''), ...recs.map(qaToText)].filter(Boolean).join('\n');
}

/**
 * Án lệ liên quan của hồ sơ: theo tội danh (án lệ hình sự ghi điều luật đó) và theo nội dung (cụm từ khóa, tình huống
 * trùng với lời khai). Trả về { byDieu: [{ a, dieu }], byText: [{ a, why, hit }], textLen }.
 */
export function relatedAnLe(c, recs, data) {
  const td = (c.toiDanh || []).map(String);
  const byDieu = anLeForDieu(td).map((a) => ({ a, dieu: a.dieu.filter((d) => td.includes(d)) }));
  const seen = new Set(byDieu.map((x) => x.a.so));
  const text = caseTextOf(c, recs);
  const byText = suggestAnLe(text, data, { limit: 8, linhVuc: 'hs' })
    .filter((x) => !seen.has(x.a.so))
    .map((x) => ({ a: findAnLe(x.a.so), why: x.why, hit: x.hit }))
    .filter((x) => x.a);
  return { byDieu, byText, textLen: text.replace(/\s+/g, ' ').trim().length };
}

function caseForm(ctx, existing, onSaved) {
  const org = ctx.settings().legalOrg || {};
  const c = existing || { coQuanCapTren: org.coQuanCapTren || '', coQuan: org.coQuan || '', dieuTraVien: org.dieuTraVien || '', toiDanh: [] };
  ctx.modal(
    `<button class="btn btn-ghost btn-sm btn-icon modal-close" type="button" aria-label="Đóng" data-close>${icon('x')}</button>
    <h2 class="modal-title">${existing ? 'Sửa hồ sơ vụ án' : 'Tạo hồ sơ vụ án'}</h2>
    <form class="iv-info" data-f novalidate>
      <div class="grid-2">
        <div class="field span-2"><label for="c-ten">Tên vụ án / vụ việc <span class="req">*</span></label><input class="input" id="c-ten" name="ten" value="${escapeHtml(c.ten || '')}" placeholder="VD: Vụ vi phạm quy định về đấu thầu tại Ban QLDA huyện X" /><span class="err">Vui lòng nhập tên vụ án</span></div>
        <div class="field"><label for="c-so">Số hồ sơ / số thụ lý</label><input class="input" id="c-so" name="soHoSo" value="${escapeHtml(c.soHoSo || '')}" /></div>
        <div class="field"><label for="c-ngay">Ngày khởi tố / thụ lý</label><input class="input" type="date" id="c-ngay" name="ngayThuLy" value="${escapeHtml(c.ngayThuLy || '')}" /></div>
        <div class="field span-2"><label for="c-td">Tội danh (số điều, cách nhau bởi dấu phẩy)</label><input class="input" id="c-td" name="toiDanh" value="${escapeHtml((c.toiDanh || []).join(', '))}" placeholder="VD: 222, 356" list="c-td-list" /><span class="hint" data-td-hint></span></div>
        <div class="field"><label for="c-cqct">Cơ quan cấp trên</label><input class="input" id="c-cqct" name="coQuanCapTren" value="${escapeHtml(c.coQuanCapTren || '')}" /></div>
        <div class="field"><label for="c-cq">Cơ quan thụ lý</label><input class="input" id="c-cq" name="coQuan" value="${escapeHtml(c.coQuan || '')}" /></div>
        <div class="field span-2"><label for="c-dtv">Điều tra viên thụ lý</label><input class="input" id="c-dtv" name="dieuTraVien" value="${escapeHtml(c.dieuTraVien || '')}" /></div>
        <div class="field span-2"><label for="c-tt">Tóm tắt nội dung</label><textarea class="textarea" rows="3" id="c-tt" name="tomTat">${escapeHtml(c.tomTat || '')}</textarea></div>
      </div>
      <div class="modal-actions"><button class="btn" type="button" data-close>Hủy</button><button class="btn btn-primary" type="submit">${icon('save', 'ic-sm')}Lưu hồ sơ</button></div>
    </form>`,
    {
      className: 'modal-wide',
      label: 'Hồ sơ vụ án',
      onMount(box, close) {
        const td = box.querySelector('[name="toiDanh"]');
        const hint = box.querySelector('[data-td-hint]');
        const showHint = () => {
          const parts = td.value.split(/[,;\s]+/).filter(Boolean);
          hint.innerHTML = parts.map((p) => (findCrime(p) ? `Đ.${p}: ${escapeHtml(findCrime(p).ten)}` : `<span style="color:var(--danger)">Đ.${escapeHtml(p)}: chưa có dữ liệu</span>`)).join(' · ');
        };
        td.addEventListener('input', showHint);
        showHint();
        attachSuggest(box.querySelector('[name="tomTat"]'), (v) => headingSuggestions(v, { people: (existing?.persons || []).map((p) => p.hoTen) }));
        box.querySelector('[data-f]').addEventListener('submit', (e) => {
          e.preventDefault();
          const f = Object.fromEntries(new FormData(e.target));
          if (!f.ten.trim()) {
            box.querySelector('[name="ten"]').closest('.field').classList.add('invalid');
            return warnMissing('Chưa nhập tên vụ án / vụ việc', box.querySelector('[name="ten"]'));
          }
          const saved = casesRepo.save({ ...(existing || { persons: [] }), ...f, ten: f.ten.trim(), toiDanh: f.toiDanh.split(/[,;\s]+/).map((x) => x.replace(/^điều/i, '')).filter((x) => findCrime(x)) });
          close();
          toast(existing ? 'Đã cập nhật hồ sơ' : 'Đã tạo hồ sơ vụ án');
          onSaved(saved);
        });
      },
    },
  );
}

function personForm(ctx, caseItem, existing, onSaved) {
  const p = existing || { roleId: 'lam-chung', quocTich: 'Việt Nam' };
  ctx.modal(
    `<button class="btn btn-ghost btn-sm btn-icon modal-close" type="button" aria-label="Đóng" data-close>${icon('x')}</button>
    <h2 class="modal-title">${existing ? 'Sửa thông tin người tham gia tố tụng' : 'Thêm người tham gia tố tụng'}</h2>
    <form class="iv-info" data-f novalidate>
      <div class="grid-2">
        <div class="field span-2"><label for="p-role">Tư cách tham gia tố tụng</label><select class="select" id="p-role" name="roleId">${ROLES.map((r) => `<option value="${r.id}" ${r.id === p.roleId ? 'selected' : ''}>${escapeHtml(r.ten)}</option>`).join('')}</select></div>
        ${PERSON_FIELDS.map(([k, l, req]) => `<div class="field ${k === 'noiCuTru' || k === 'hoTen' ? 'span-2' : ''}"><label for="p-${k}">${l}${req ? ' <span class="req">*</span>' : ''}</label><input class="input" id="p-${k}" name="${k}" value="${escapeHtml(p[k] || '')}" />${req ? '<span class="err">Vui lòng nhập họ tên</span>' : ''}</div>`).join('')}
        <div class="field span-2"><label for="p-gc">Ghi chú (vai trò trong vụ án)</label><input class="input" id="p-gc" name="ghiChu" value="${escapeHtml(p.ghiChu || '')}" /></div>
      </div>
      <div class="modal-actions"><button class="btn" type="button" data-close>Hủy</button><button class="btn btn-primary" type="submit">${icon('save', 'ic-sm')}Lưu</button></div>
    </form>`,
    {
      className: 'modal-wide',
      label: 'Người tham gia tố tụng',
      onMount(box, close) {
        box.querySelector('[data-f]').addEventListener('submit', (e) => {
          e.preventDefault();
          const f = Object.fromEntries(new FormData(e.target));
          if (!f.hoTen.trim()) {
            box.querySelector('[name="hoTen"]').closest('.field').classList.add('invalid');
            return warnMissing('Chưa nhập họ tên người tham gia tố tụng', box.querySelector('[name="hoTen"]'));
          }
          const person = { ...(existing || { id: uid() }), ...f, hoTen: f.hoTen.trim() };
          const persons = (caseItem.persons || []).filter((x) => x.id !== person.id);
          const saved = casesRepo.save({ ...caseItem, persons: existing ? (caseItem.persons || []).map((x) => (x.id === person.id ? person : x)) : [...persons, person] });
          close();
          toast('Đã lưu người tham gia tố tụng');
          onSaved(saved);
        });
      },
    },
  );
}

/** Nút xóa kế hoạch hỏi và văn bản tố tụng (có hoàn tác). */
function bindDeletes(ctx, after) {
  $$('[data-del-plan]', ctx.view).forEach((b) =>
    b.addEventListener('click', () => {
      const p = plansRepo.get(b.dataset.delPlan);
      deleteWithUndo(ctx, { title: 'Xóa kế hoạch hỏi', message: `Xóa kế hoạch “${p?.title}”? Các biên bản đã ghi theo kế hoạch vẫn được giữ lại.`, items: [{ item: p, ...repoOps(plansRepo) }], log: 'Xóa kế hoạch hỏi', after });
    }),
  );
  $$('[data-del-ldoc]', ctx.view).forEach((b) =>
    b.addEventListener('click', () => {
      const d = legalDocsRepo.get(b.dataset.delLdoc);
      deleteWithUndo(ctx, { title: 'Xóa văn bản tố tụng', message: `Xóa văn bản “${d?.title}”? Có thể hoàn tác ngay sau khi xóa.`, items: [{ item: d, ...repoOps(legalDocsRepo) }], log: 'Xóa văn bản tố tụng', after });
    }),
  );
}

function renderList(ctx) {
  const cases = casesRepo.list();
  const loosePlans = plansRepo.list((p) => !p.caseId);
  ctx.view.innerHTML = `
  <div class="page">
    <div class="page-head">
      <div><h1 class="page-title">Hồ sơ <em>vụ án</em></h1><p class="page-sub">Quản lý người tham gia tố tụng, kế hoạch hỏi và biên bản lời khai theo từng vụ án.</p></div>
      <button class="btn btn-primary" type="button" data-new>${icon('plus', 'ic-sm')}Tạo hồ sơ</button>
    </div>
    ${
      cases.length
        ? `<div class="case-grid">${cases
            .map((c) => {
              const recs = recordsRepo.list((r) => r.caseId === c.id);
              return `<a class="case-card" href="#cases/${c.id}">
                <div class="case-top"><span class="case-no">${escapeHtml(c.soHoSo || 'Chưa có số')}</span><span class="muted">${relativeTime(c.updatedAt)}</span></div>
                <h3>${escapeHtml(c.ten)}</h3>
                <div class="chips">${(c.toiDanh || []).map((d) => `<span class="kw">Đ.${d} ${escapeHtml(findCrime(d)?.ten.replace(/^Tội /, '').slice(0, 42) || '')}</span>`).join('')}</div>
                <div class="case-stats"><span>${icon('user', 'ic-sm')}${(c.persons || []).length} người</span><span>${icon('message', 'ic-sm')}${recs.length} biên bản</span><span>${icon('layers', 'ic-sm')}${plansRepo.list((p) => p.caseId === c.id).length} kế hoạch</span></div>
              </a>`;
            })
            .join('')}</div>`
        : `<section class="panel"><div class="empty"><div class="empty-icon">${icon('folder', 'ic-lg')}</div><h3>Chưa có hồ sơ vụ án</h3><p>Tạo hồ sơ để quản lý người tham gia tố tụng và các biên bản lời khai.</p><button class="btn btn-primary" type="button" data-new2>${icon('plus')}Tạo hồ sơ đầu tiên</button><a class="btn btn-ghost" href="#help/quytrinh">${icon('help')}Xem quy trình mẫu</a></div></section>`
    }
    ${loosePlans.length ? `<section class="panel" style="margin-top:18px"><div class="panel-head"><h2>${icon('layers', 'ic-sm')}Kế hoạch hỏi chưa gắn hồ sơ</h2></div><ul class="doc-list">${loosePlans.map(planRow).join('')}</ul></section>` : ''}
  </div>`;
  const open = () => caseForm(ctx, null, (c) => ctx.navigate(`#cases/${c.id}`));
  bindDeletes(ctx, () => renderList(ctx));
  $('[data-new]', ctx.view).addEventListener('click', open);
  $('[data-new2]', ctx.view)?.addEventListener('click', open);
}

function planRow(p) {
  const crime = findCrime(p.dieu);
  return `<li class="doc-item"><span class="doc-icon">KH</span><div class="doc-meta"><a href="#legal/plan/${p.id}">${escapeHtml(p.title)}</a><small>Điều ${edNo(p.dieu)} — ${escapeHtml(crime?.ten || '')} · ${escapeHtml(getRole(p.roleId).ten.split('/')[0])} · ${p.stats?.questions || '?'} câu hỏi · ${relativeTime(p.updatedAt)}</small></div><button class="btn btn-ghost btn-sm btn-icon" type="button" data-del-plan="${p.id}" aria-label="Xóa kế hoạch “${escapeHtml(p.title)}”" title="Xóa kế hoạch">${icon('trash', 'ic-sm')}</button></li>`;
}

export function render(ctx, params = []) {
  if (!params[0]) return renderList(ctx);
  let c = casesRepo.get(params[0]);
  if (!c) {
    toast('Không tìm thấy hồ sơ', { type: 'error' });
    return renderList(ctx);
  }
  let tab = CASE_TABS.includes(params[1]) ? params[1] : 'persons';

  function draw() {
    c = casesRepo.get(c.id);
    const recs = recordsRepo.list((r) => r.caseId === c.id);
    const plans = plansRepo.list((p) => p.caseId === c.id);
    const ldocs = legalDocsRepo.list((d) => d.caseId === c.id);
    ctx.view.innerHTML = `
    <div class="page">
      <a class="btn btn-ghost btn-sm" href="#cases" style="margin-bottom:10px">${icon('chevron-left', 'ic-sm')}Hồ sơ vụ án</a>
      <header class="case-head panel">
        <div>
          <span class="case-no">${escapeHtml(c.soHoSo || 'Chưa có số')}</span>
          <h1 class="page-title" style="margin-top:6px">${escapeHtml(c.ten)}</h1>
          <p class="page-sub">${[c.coQuan, c.dieuTraVien ? `ĐTV: ${c.dieuTraVien}` : '', c.ngayThuLy ? `Thụ lý: ${c.ngayThuLy.split('-').reverse().join('/')}` : ''].filter(Boolean).map(escapeHtml).join(' · ')}</p>
          <div class="chips" style="margin-top:10px">${(c.toiDanh || []).map((d) => `<a class="kw" href="#legal/${d}">Đ.${d} ${escapeHtml(findCrime(d)?.ten || '')}</a>`).join('') || '<span class="muted">Chưa xác định tội danh</span>'}</div>
          ${c.tomTat ? `<p style="margin-top:12px;color:var(--text-2)">${escapeHtml(c.tomTat)}</p>` : ''}
        </div>
        <div class="inline" style="align-self:flex-start">
          <a class="btn btn-sm btn-primary" href="#theo-doi/${c.id}">${icon('activity', 'ic-sm')}Theo dõi tiến độ</a>
          <a class="btn btn-sm" href="#so-do/${c.id}">${icon('chart', 'ic-sm')}Sơ đồ vụ việc</a>
          <button class="btn btn-sm" type="button" data-edit>${icon('wand', 'ic-sm')}Sửa</button>
          <button class="btn btn-sm btn-ghost" type="button" data-del>${icon('trash', 'ic-sm')}Xóa</button>
        </div>
      </header>
      <div class="tabs case-tabs" role="tablist">
        <button class="tab" role="tab" data-tab="persons" aria-selected="${tab === 'persons'}">Người tham gia (${(c.persons || []).length})</button>
        <button class="tab" role="tab" data-tab="records" aria-selected="${tab === 'records'}">Biên bản (${recs.length})</button>
        <button class="tab" role="tab" data-tab="plans" aria-selected="${tab === 'plans'}">Kế hoạch hỏi (${plans.length})</button>
        <button class="tab" role="tab" data-tab="ldocs" aria-selected="${tab === 'ldocs'}">Văn bản tố tụng (${ldocs.length})</button>
        <button class="tab" role="tab" data-tab="mau" aria-selected="${tab === 'mau'}">Việc cần làm, mẫu</button>
        <button class="tab" role="tab" data-tab="an-le" aria-selected="${tab === 'an-le'}">Án lệ liên quan</button>
        ${isDesktop ? `<button class="tab" role="tab" data-tab="tep-may" aria-selected="${tab === 'tep-may'}">Tệp trên máy (${linkedFiles(c.id).length})</button>` : ''}
        <button class="tab" role="tab" data-tab="cross" aria-selected="${tab === 'cross'}">Đối chiếu lời khai</button>
      </div>
      <section class="panel" data-body></section>
    </div>`;

    const body = $('[data-body]', ctx.view);
    if (tab === 'persons') {
      const persons = c.persons || [];
      body.innerHTML = `<div class="panel-head"><h2>${icon('user', 'ic-sm')}Người tham gia tố tụng</h2><button class="btn btn-sm btn-primary" type="button" data-add-person>${icon('plus', 'ic-sm')}Thêm người</button></div>
        ${
          persons.length
            ? `<ul class="doc-list">${persons
                .map((p) => {
                  const n = recs.filter((r) => r.personId === p.id).length;
                  return `<li class="doc-item" data-pid="${p.id}"><span class="avatar">${escapeHtml((p.hoTen.split(/\s+/).pop() || '?')[0])}</span>
                  <div class="doc-meta"><strong>${escapeHtml(p.hoTen)}</strong><small>${escapeHtml(getRole(p.roleId).ten)}${p.ghiChu ? ' · ' + escapeHtml(p.ghiChu) : ''} · ${n} biên bản</small></div>
                  <div class="doc-actions" style="opacity:1">
                    <button class="btn btn-sm btn-primary" type="button" data-interview>${icon('message', 'ic-sm')}Ghi lời khai</button>
                    <button class="btn btn-ghost btn-sm btn-icon" type="button" data-edit-person aria-label="Sửa ${escapeHtml(p.hoTen)}">${icon('wand', 'ic-sm')}</button>
                    <button class="btn btn-ghost btn-sm btn-icon" type="button" data-del-person aria-label="Xóa ${escapeHtml(p.hoTen)}">${icon('trash', 'ic-sm')}</button>
                  </div></li>`;
                })
                .join('')}</ul>`
            : `<div class="empty"><p>Chưa có người tham gia tố tụng. Thêm bị can, người làm chứng, bị hại…</p></div>`
        }`;
    } else if (tab === 'records') {
      body.innerHTML = `<div class="panel-head"><h2>${icon('message', 'ic-sm')}Biên bản lời khai</h2><button class="btn btn-sm" type="button" data-upload-rec>${icon('upload', 'ic-sm')}Tải biên bản lên</button></div>${
        recs.length
          ? `<ul class="doc-list">${recs
              .map((r) => `<li class="doc-item"><span class="doc-icon">${r.roleId === 'bi-can' ? 'HC' : 'LK'}</span><div class="doc-meta"><a href="#interview/${r.id}">${escapeHtml(r.nguoiKhai?.hoTen || 'Chưa ghi tên')} — lần ${r.lan || 1}</a><small>${escapeHtml(getRole(r.roleId).ten.split('/')[0])} · ${r.ngay ? r.ngay.split('-').reverse().join('/') : ''} · ${(r.qa || []).length} lượt hỏi – đáp</small></div><span class="badge ${r.status === 'hoan-thanh' ? 'badge-success' : 'badge-warning'}">${r.status === 'hoan-thanh' ? 'Hoàn thành' : 'Đang ghi'}</span><button class="btn btn-ghost btn-sm btn-icon" type="button" data-del-rec="${r.id}" aria-label="Xóa biên bản ${escapeHtml(r.nguoiKhai?.hoTen || '')}" title="Xóa biên bản">${icon('trash', 'ic-sm')}</button></li>`)
              .join('')}</ul>`
          : `<div class="empty"><p>Chưa có biên bản. Chọn “Ghi lời khai” ở tab Người tham gia.</p></div>`
      }`;
    } else if (tab === 'ldocs') {
      body.innerHTML = `<div class="panel-head"><h2>${icon('file', 'ic-sm')}Văn bản tố tụng</h2><a class="btn btn-sm" href="#forms">${icon('plus', 'ic-sm')}Lập văn bản</a></div>${
        ldocs.length
          ? `<ul class="doc-list">${ldocs.map((d) => `<li class="doc-item"><span class="doc-icon">${escapeHtml((LOAI[findForm(d.formId)?.loai] || 'VB').slice(0, 2).toUpperCase())}</span><div class="doc-meta"><a href="#forms/doc/${d.id}">${escapeHtml(d.title)}</a><small>${escapeHtml(findForm(d.formId)?.ten || '')}</small></div><button class="btn btn-ghost btn-sm btn-icon" type="button" data-del-ldoc="${d.id}" aria-label="Xóa văn bản “${escapeHtml(d.title)}”" title="Xóa văn bản">${icon('trash', 'ic-sm')}</button></li>`).join('')}</ul>`
          : `<div class="empty"><p>Chưa có văn bản. Mở “Biểu mẫu tố tụng”, chọn mẫu, chọn hồ sơ này để tự điền rồi lưu.</p></div>`
      }`;
    } else if (tab === 'plans') {
      body.innerHTML = `<div class="panel-head"><h2>${icon('layers', 'ic-sm')}Kế hoạch hỏi</h2><a class="btn btn-sm" href="#legal${c.toiDanh?.[0] ? '/' + c.toiDanh[0] : ''}">${icon('plus', 'ic-sm')}Lập kế hoạch</a></div>${plans.length ? `<ul class="doc-list">${plans.map(planRow).join('')}</ul>` : `<div class="empty"><p>Chưa có kế hoạch hỏi gắn với hồ sơ này.</p></div>`}`;
    } else if (tab === 'mau') {
      drawGuide(body, ldocs);
    } else if (tab === 'an-le') {
      drawAnLe(body, recs);
    } else if (tab === 'tep-may') {
      const fl = linkedFiles(c.id);
      body.innerHTML = `<div class="panel-head"><h2>${icon('hard-drive', 'ic-sm')}Tệp trên máy</h2><a class="btn btn-sm" href="#tai-lieu-may">${icon('plus', 'ic-sm')}Gắn tệp</a></div>${
        fl.length
          ? `<ul class="doc-list">${fl.map((f, i) => `<li class="doc-item" data-tep="${i}"><span class="doc-icon">${escapeHtml((f.name.split('.').pop() || 'T').slice(0, 3).toUpperCase())}</span><div class="doc-meta"><button type="button" class="tlm-name" data-tep-open>${escapeHtml(f.name)}</button><small>${escapeHtml(f.root.includes('\\') ? `${f.root}\\${f.rel.replace(/\//g, '\\')}` : `${f.root}/${f.rel}`)}</small></div><button class="btn btn-ghost btn-sm" type="button" data-tep-show>Hiện trong thư mục</button></li>`).join('')}</ul>`
          : `<div class="empty"><p>Chưa gắn tệp nào trên máy vào hồ sơ này. Mở Tài liệu trên máy, chọn hồ sơ này rồi bấm “Gắn vào hồ sơ” ở tệp cần gắn.</p><a class="btn btn-primary" href="#tai-lieu-may">${icon('hard-drive', 'ic-sm')}Mở Tài liệu trên máy</a></div>`
      }`;
      body.addEventListener('click', async (e) => {
        const li = e.target.closest('[data-tep]');
        if (!li) return;
        const f = fl[+li.dataset.tep];
        try {
          if (!desktop.files) throw new Error('cần cài lại ứng dụng bản mới');
          if (e.target.closest('[data-tep-open]')) await desktop.files.open(f.root, f.rel);
          else if (e.target.closest('[data-tep-show]')) await desktop.files.show(f.root, f.rel);
        } catch (err) {
          toast(`Không mở được “${f.name}”: ${err.message} — tệp có thể đã bị đổi tên hoặc chuyển chỗ.`, { type: 'error', timeout: 6000 });
        }
      });
    } else {
      body.innerHTML = `<div class="panel-head"><h2>${icon('alert', 'ic-sm')}Đối chiếu mâu thuẫn giữa các lời khai</h2><button class="btn btn-sm btn-primary" type="button" data-cross>${icon('sparkles', 'ic-sm')}Phân tích</button></div><div class="panel-body" data-cross-out><p class="muted">So sánh số tiền, thời gian, diễn biến giữa ${recs.length} biên bản trong hồ sơ để tìm điểm không thống nhất.</p></div>`;
    }
    bind(recs);
  }

  /** Tab Việc cần làm, mẫu: gợi ý theo từng tội danh của hồ sơ; mở mẫu thì điền sẵn tên vụ, tội danh, điều luật. */
  function drawGuide(body, ldocs) {
    const toi = (c.toiDanh || []).map(findCrime).filter(Boolean);
    const done = new Set(ldocs.map((d) => d.formId));
    const head = `<div class="panel-head"><h2>${icon('clipboard', 'ic-sm')}Việc cần làm, mẫu cần dùng</h2></div>`;
    if (!toi.length) {
      body.innerHTML = `${head}<div class="empty"><p>Hồ sơ chưa ghi tội danh nên chưa gợi ý được việc và mẫu.</p><button class="btn btn-primary" type="button" data-edit-td>Ghi tội danh</button></div>`;
      $('[data-edit-td]', body).addEventListener('click', () => $('[data-edit]', ctx.view).click());
      return;
    }
    body.innerHTML = `${head}<div class="ag-hs"><p class="hint">Mở mẫu từ đây thì tên vụ, tội danh, điều luật của hồ sơ được điền sẵn. Mẫu đã lập trong hồ sơ có chữ “đã lập”.</p>${toi.map(() => '<div data-ad></div>').join('')}<div data-gyai></div></div>`;
    const boxes = body.querySelectorAll('[data-ad]');
    toi.forEach((x, i) => fillGuide(boxes[i], x, { article: edArt(x.dieu), law: edArt(x.dieu)?.id, title: `Điều ${edNo(x.dieu)}`, vu: c.id, done, vanBan: true }));
    fillSuggestAi(ctx, $('[data-gyai]', body), { toi: toi.map((x) => `Điều ${edNo(x.dieu)}. ${x.ten}`).join('; '), text: c.tomTat || '' });
  }

  /** Tab Án lệ liên quan: theo tội danh và theo nội dung biên bản; xem, xuất Word. */
  async function drawAnLe(body, recs) {
    const head = (extra = '') => `<div class="panel-head"><h2>${icon('scales', 'ic-sm')}Án lệ liên quan</h2>${extra}</div>`;
    body.innerHTML = `${head()}<p class="hint" aria-live="polite">Đang đọc 90 án lệ…</p>`;
    const data = await loadAnLeData();
    if (!body.isConnected || tab !== 'an-le') return;
    if (!data.size) {
      body.innerHTML = `${head()}<div class="empty"><p>Chưa tải được dữ liệu án lệ: kiểm tra kết nối mạng rồi bấm Tải lại.</p><button class="btn btn-sm" type="button" data-al-retry>${icon('refresh', 'ic-sm')}Tải lại</button></div>`;
      $('[data-al-retry]', body).addEventListener('click', () => drawAnLe(body, recs));
      return;
    }
    const { byDieu, byText, textLen } = relatedAnLe(c, recs, data);
    const all = [...byDieu.map((x) => x.a), ...byText.map((x) => x.a)];
    const giaiPhap = (a) => {
      const d = data.get(a.so);
      const g = d?.giaiPhap || d?.khaiQuat || '';
      return g ? `<small class="al-gp">Giải pháp pháp lý: ${escapeHtml(cut(g.replace(/\s+/g, ' '), 240))}</small>` : '';
    };
    const row = (a, reason) => `<li class="doc-item al-rel"><span class="doc-icon">AL</span><div class="doc-meta"><strong>Án lệ ${escapeHtml(a.so)} — ${escapeHtml(cap1(a.tenNgan))}</strong><small>${reason}</small>${giaiPhap(a)}</div><div class="doc-actions" style="opacity:1"><button class="btn btn-sm" type="button" data-alr-view="${a.so}" aria-label="Xem án lệ ${escapeHtml(a.so)}">${icon('eye', 'ic-sm')}Xem</button><button class="btn btn-ghost btn-sm btn-icon" type="button" data-alr-word="${a.so}" aria-label="Xuất Word án lệ ${escapeHtml(a.so)}" title="Xuất Word">${icon('file', 'ic-sm')}</button></div></li>`;
    const dieuList = (c.toiDanh || []).map((d) => `Điều ${edNo(d)}`).join(', ');
    const secDieu = !c.toiDanh?.length
      ? `<div class="empty"><p>Hồ sơ chưa ghi tội danh nên chưa tra được án lệ theo điều luật.</p><button class="btn btn-sm" type="button" data-al-edit>${icon('wand', 'ic-sm')}Ghi tội danh</button></div>`
      : byDieu.length
        ? `<ul class="doc-list">${byDieu.map(({ a, dieu }) => row(a, `Áp dụng cho ${dieu.map((d) => `Điều ${edNo(d)}`).join(', ')} BLHS, trùng tội danh của hồ sơ`)).join('')}</ul>`
        : `<p class="hint">Chưa có án lệ hình sự nào ghi ${escapeHtml(dieuList)} BLHS. Xem gợi ý theo nội dung hồ sơ bên dưới.</p>`;
    const secText =
      textLen < 40
        ? `<div class="empty"><p>Chưa đủ nội dung để so với tình huống án lệ: ghi tóm tắt vụ án hoặc thêm biên bản lời khai.</p><button class="btn btn-sm" type="button" data-al-tab="records">${icon('message', 'ic-sm')}Mở tab Biên bản</button></div>`
        : byText.length
          ? `<ul class="doc-list">${byText.map(({ a, why, hit }) => row(a, why.length ? `Hồ sơ có cụm từ của án lệ: ${why.map((w) => `“${escapeHtml(w)}”`).join(', ')}` : `Tình huống án lệ trùng ${hit} cặp từ với nội dung hồ sơ`)).join('')}</ul>`
          : `<p class="hint">Không có án lệ hình sự nào khớp nội dung hồ sơ hiện có. Ghi thêm lời khai hoặc tóm tắt vụ án rồi xem lại.</p>`;
    body.innerHTML = `${head(all.length ? `<button class="btn btn-sm" type="button" data-alr-word-all>${icon('file', 'ic-sm')}Xuất Word ${all.length} án lệ</button>` : '')}
      <p class="hint al-rel-note">Phần mềm chỉ gợi ý từ 90 án lệ của Hội đồng Thẩm phán TANDTC (kèm phần mềm, dùng được khi mất mạng). Đối chiếu tình huống án lệ với tình tiết vụ án trước khi viện dẫn.</p>
      <h3 class="al-rel-h">Theo tội danh${dieuList ? ` (${escapeHtml(dieuList)})` : ''}</h3>${secDieu}
      <h3 class="al-rel-h">Theo nội dung biên bản, tóm tắt vụ án</h3>${secText}`;
    body.addEventListener('click', (e) => {
      const v = e.target.closest('[data-alr-view]');
      const w = e.target.closest('[data-alr-word]');
      if (v) openAnLeView(ctx, v.dataset.alrView, data);
      else if (w) exportAnLeWord([findAnLe(w.dataset.alrWord)], data);
      else if (e.target.closest('[data-alr-word-all]')) exportAnLeWord(all, data);
      else if (e.target.closest('[data-al-edit]')) caseForm(ctx, c, () => draw());
      else if (e.target.closest('[data-al-tab]')) setTab(e.target.closest('[data-al-tab]').dataset.alTab);
    });
  }

  function setTab(t) {
    tab = t;
    history.replaceState(null, '', `#cases/${c.id}${t === 'persons' ? '' : `/${t}`}`);
    draw();
  }

  function bind(recs) {
    const v = ctx.view;
    $$('[data-tab]', v).forEach((b) => b.addEventListener('click', () => setTab(b.dataset.tab)));
    $('[data-edit]', v).addEventListener('click', () => caseForm(ctx, c, () => draw()));
    $$('[data-del-rec]', v).forEach((b) => b.addEventListener('click', () => confirmDeleteRecords(ctx, [b.dataset.delRec], () => draw())));
    bindDeletes(ctx, () => draw());
    $('[data-del]', v).addEventListener('click', async () => {
      if (!(await ctx.confirm(`Xóa hồ sơ “${c.ten}” cùng toàn bộ biên bản và kế hoạch hỏi?`, { title: 'Xóa hồ sơ', okText: 'Xóa vĩnh viễn', danger: true }))) return;
      deleteCase(c.id);
      toast('Đã xóa hồ sơ');
      ctx.navigate('#cases');
    });
    $('[data-add-person]', v)?.addEventListener('click', () => personForm(ctx, c, null, () => draw()));
    $('[data-upload-rec]', v)?.addEventListener('click', () => openRecordUpload(ctx, { caseId: c.id, onSaved: () => draw() }));
    v.querySelectorAll('[data-pid]').forEach((li) => {
      const p = c.persons.find((x) => x.id === li.dataset.pid);
      li.querySelector('[data-edit-person]').addEventListener('click', () => personForm(ctx, c, p, () => draw()));
      li.querySelector('[data-del-person]').addEventListener('click', async () => {
        if (!(await ctx.confirm(`Xóa ${p.hoTen} khỏi hồ sơ? Các biên bản đã ghi vẫn được giữ lại.`, { title: 'Xóa người tham gia', okText: 'Xóa', danger: true }))) return;
        casesRepo.save({ ...c, persons: c.persons.filter((x) => x.id !== p.id) });
        draw();
      });
      li.querySelector('[data-interview]').addEventListener('click', () => startInterview(p));
    });
    $('[data-cross]', v)?.addEventListener('click', async (e) => {
      const out = $('[data-cross-out]', v);
      if (recs.length < 1) return (out.innerHTML = '<p class="muted">Chưa có biên bản để đối chiếu.</p>');
      const btn = e.currentTarget;
      btn.disabled = true;
      out.innerHTML = '<p><span class="typing"><span></span><span></span><span></span></span> Đang đối chiếu…</p>';
      try {
        let items;
        if (ctx.hasAI('legal')) {
          const crime = findCrime(c.toiDanh?.[0]);
          items = await aiContradictions({ ...ctx.ai('legal'), rec: recs[0], crime, others: recs.slice(1) });
        } else items = localContradictions(recs[0], recs.slice(1));
        out.innerHTML = items.length ? `<ul class="iv-ai-list">${items.map((m) => `<li class="lvl-${m.mucDo || 'trung-binh'}"><p><strong>${escapeHtml(m.moTa)}</strong></p>${(m.trichDan || []).map((t) => `<blockquote>${escapeHtml(t)}</blockquote>`).join('')}${m.cauHoiLamRo ? `<small>Câu hỏi làm rõ: ${escapeHtml(m.cauHoiLamRo)}</small>` : ''}</li>`).join('')}</ul>` : `<p class="note">${icon('check-circle', 'ic-sm')}<span>Chưa phát hiện mâu thuẫn rõ rệt giữa các lời khai.</span></p>`;
      } catch (err) {
        out.innerHTML = `<p class="note warn">${icon('alert', 'ic-sm')}<span>${escapeHtml(err.message)}</span></p>`;
      } finally {
        btn.disabled = false;
      }
    });
  }

  function startInterview(person) {
    const plans = plansRepo.list((p) => p.caseId === c.id && p.roleId === person.roleId);
    const crimes = (c.toiDanh || []).map(findCrime).filter(Boolean);
    const target = { caseId: c.id, personId: person.id, roleId: person.roleId, nguoiKhai: { hoTen: person.hoTen } };
    const nPrev = recordsRepo.list((r) => r.caseId === c.id && r.personId === person.id).length;
    const canNext = hasPrevious(target);
    ctx.modal(
      `<h2 class="modal-title">Ghi lời khai: ${escapeHtml(person.hoTen)}</h2>
       <p class="hint" style="margin-bottom:14px">${escapeHtml(getRole(person.roleId).ten)}</p>
       <form class="auth-form" data-f>
         <div class="field"><label for="si-plan">Kế hoạch hỏi</label><select class="select" id="si-plan" name="plan">
           ${canNext ? `<option value="next" selected>Lời khai lần ${nPrev + 1} — câu hỏi làm rõ những điểm chưa rõ, mâu thuẫn từ ${nPrev} biên bản trước (khuyến nghị)</option>` : ''}
           ${plans.map((p) => `<option value="plan:${p.id}">Kế hoạch đã lưu: ${escapeHtml(p.title)}</option>`).join('')}
           ${crimes.map((cr) => `<option value="auto:${cr.dieu}">Tự động — Điều ${edNo(cr.dieu)} ${escapeHtml(cr.ten.replace(/^Tội /, ''))} (tất cả hành vi)</option>`).join('')}
           <option value="">Không dùng kế hoạch</option>
         </select></div>
         <div class="modal-actions"><button class="btn" type="button" data-close>Hủy</button><button class="btn btn-primary" type="submit">${icon('message', 'ic-sm')}Bắt đầu</button></div>
       </form>`,
      {
        label: 'Bắt đầu ghi lời khai',
        onMount(box, close) {
          box.querySelector('[data-f]').addEventListener('submit', (e) => {
            e.preventDefault();
            const v = new FormData(e.target).get('plan');
            if (v === 'next') {
              close();
              return openNextStatement(ctx, target);
            }
            let plan = null;
            if (v.startsWith('plan:')) {
              const sp = plansRepo.get(v.slice(5));
              plan = generatePlan({ dieu: sp.dieu, hanhViIds: sp.hanhViIds, dinhKhung: sp.dinhKhung, roleId: person.roleId, lienQuan: sp.lienQuan || [] });
              applyOverlay(plan, sp.overlay);
            } else if (v.startsWith('auto:')) plan = generatePlan({ dieu: v.slice(5), roleId: person.roleId });
            const rec = newRecord({ caseItem: c, person, plan, settings: ctx.settings() });
            if (v.startsWith('plan:')) rec.planId = v.slice(5);
            rec.lan = recordsRepo.list((r) => r.caseId === c.id && r.personId === person.id).length + 1;
            const saved = recordsRepo.save(rec);
            close();
            ctx.navigate(`#interview/${saved.id}`);
          });
        },
      },
    );
  }

  draw();
}

/** Áp lớp chỉnh sửa đã lưu của kế hoạch lên kế hoạch sinh mới (dùng chung với Cây hỏi đáp). */
export function applyOverlay(plan, overlay) {
  return overlay ? applyPlanOverlay(plan, overlay, { uid }) : plan;
}
