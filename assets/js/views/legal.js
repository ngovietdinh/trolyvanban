// Cây hỏi đáp pháp luật: lĩnh vực → nhóm → tội danh → hành vi → vấn đề cần làm rõ → bộ câu hỏi (chỉnh sửa được).
import { $, $$, icon, toast, escapeHtml, copyText, downloadBlob, debounce, need, needAttr, warnMissing } from '../ui.js';
import { parseRef, scoreText, everydayOf, highlightTokens, markHtml } from '../legal/law-search.js';
import { fillAnLe } from './an-le-related.js';
import { fillGuide } from './apply-guide.js';
import { fillSuggestAi } from './suggest-ai.js';
import { fillLibrary } from './library-related.js';
import { DOMAINS, findCrime, searchCrimes, generatePlan, planToText, SOURCE_LABELS, LEGAL_DISCLAIMER, ALL_CRIMES, crimeWithCustomActs, localFollowUps, CATALOG_STATUS, BUOC } from '../legal/engine.js';
import { CATALOG } from '../legal/blhs-catalog.js';
import { edNo, edArt, edTen, edHas, edLabel, editionInfo, onEdition, BASE } from '../legal/edition.js';
import { parseBlhsText, compareWithCatalog } from '../legal/blhs-import.js';
import { fileToText } from '../lib/extract.js';
import { audit } from '../lib/accounts.js';
import { ROLES, ROLE_GROUPS, getRole } from '../legal/roles.js';
import { buildPlanDocument, buildRecordDocument, newRecord, prefillQa } from '../legal/record.js';
import { casesRepo, plansRepo, recordsRepo, customBank, customActs, learnedBank, officialBlhs } from '../legal/repo.js';
import { renderDocumentHtml } from '../lib/render-html.js';
import { buildDocx, safeFileName } from '../lib/docx.js';
import { streamClaude, extractJson, PROVIDERS } from '../lib/ai.js';
import { INVESTIGATOR_SYSTEM } from '../legal/assist.js';
import { store, uid } from '../lib/store.js';
import { mobilePanes } from '../lib/panes.js';
import { openAnalyzeDialog } from './legal-analyze.js';
import { mountPlanTree } from './plan-tree.js';
import { mountWizard, stepperHtml, wizardState } from './legal-wizard.js';
import { newOverlay, isPickMode, applyPlanOverlay, pickQuestions, unpickQuestion, toPickMode } from '../legal/plan-overlay.js';
import { questionSuggestions } from '../lib/suggest.js';
import { attachSuggest } from '../lib/suggest.js';
import { trackPlan, recordsForPlan, Q_STATUS, Q_STATUS_ORDER, qKey } from '../legal/tracking.js';
import { statusSelectHtml, setQuestionStatus } from './tracking.js';

const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

export function render(ctx, params = []) {
  // Trạng thái lựa chọn (ghi nhớ giữa các lần mở).
  const saved = store.get('legal-selection', {});
  let sel = { dieu: null, hanhViIds: [], dinhKhung: [], roleId: 'bi-can', lienQuan: [], ...saved };
  let editingPlanId = null;
  if (params[0] === 'plan' && params[1]) {
    const p = plansRepo.get(params[1]);
    if (p) {
      sel = { dieu: p.dieu, hanhViIds: p.hanhViIds, dinhKhung: p.dinhKhung, roleId: p.roleId, lienQuan: p.lienQuan || [] };
      editingPlanId = p.id;
    }
  } else if (params[0] && findCrime(params[0])) {
    if (sel.dieu !== params[0]) sel = { ...sel, dieu: params[0], hanhViIds: [findCrime(params[0]).hanhVi[0].id], dinhKhung: [], lienQuan: [] };
  }

  // Lớp chỉnh sửa của người dùng áp lên kế hoạch được sinh tự động.
  let overlay = newOverlay();
  // Kế hoạch cũ (không có mode) giữ nguyên cách cũ: mọi câu sinh ra đều trong kế hoạch.
  if (editingPlanId) overlay = plansRepo.get(editingPlanId).overlay || { removed: [], edited: {}, added: {}, ai: {} };
  let tab = 'issues';
  const openIssues = new Map(); // key → true/false (người dùng đã mở/đóng)
  const openGoiY = new Map(); // mục gợi ý của từng vấn đề đang mở/đóng
  let openTree = new Set(store.get('legal-open', ['kinh-te', 'kinh-te/dau-thau']));
  let plan = null;
  let track = null; // trạng thái từng câu hỏi theo các biên bản đã ghi
  let trackRecs = [];
  let treeCtl = null; // sơ đồ cây đang hiển thị
  let treeOpen = null; // nhánh đang mở của sơ đồ (giữ khi cập nhật kế hoạch)
  /** Hộp gợi ý đang mở: { key, q (câu hỏi gốc hoặc null = cả vấn đề), items: [{ text, added }], loading, offline, error } */
  let sugg = null;

  ctx.view.innerHTML = `
  <div class="legal">
    <aside class="lg-side" aria-label="Cây lĩnh vực và tội danh">
      <button class="lg-new-case" type="button" data-wizard>${icon('sparkles', 'ic-sm')}<span><strong>Phân tích vụ việc</strong><small>Nhập hành vi / tải Word, PDF → đề xuất điều luật</small></span></button>
      <div class="lg-search">${icon('search', 'ic-sm')}<input type="search" placeholder="Số điều, tội danh, hành vi (vd. ăn trộm xe máy)…" aria-label="Tìm tội danh" data-q data-ls-q /></div>
      <nav class="lg-tree" data-tree></nav>
    </aside>
    <section class="lg-main" data-main></section>
  </div>`;

  const root = ctx.view;
  // Số điều, tên tội theo bộ luật đang chọn (ô Bộ luật trên thanh trên).
  const D = (dieu) => edNo(dieu);
  const T = (c) => edTen(c.dieu, c.ten);
  const tree = $('[data-tree]', root);
  const main = $('[data-main]', root);
  const panes = mobilePanes($('.legal', root), [
    { id: 'tree', el: $('.lg-side', root), label: 'Danh mục tội danh', icon: 'layers' },
    { id: 'main', el: main, label: sel.dieu ? `Điều ${D(sel.dieu)}` : 'Tổng quan', icon: 'book' },
  ], { initial: params[0] ? 'main' : 'tree' });

  /* ---------------- Cây bên trái ---------------- */
  function renderTree(q = '') {
    if (q.trim()) {
      // Số điều / khoản ("173", "k2 đ134") → đúng điều; chữ → tên tội và hành vi, hiểu cả lời thường ("ăn trộm" → trộm cắp).
      const ref = parseRef(q);
      const byNo = ref ? ALL_CRIMES.filter((c) => edHas(c.dieu) && D(c.dieu) === ref.so) : [];
      const old = new Set(searchCrimes(q));
      const scored = ref
        ? []
        : ALL_CRIMES.filter((c) => edHas(c.dieu) && !byNo.includes(c))
            .map((c) => ({ c, s: scoreText(T(c), q) * 3 + scoreText(c.hanhVi.map((h) => h.ten).join('. '), q) + (old.has(c) ? 10 : 0) }))
            .filter((x) => x.s > 0)
            .sort((a, b) => b.s - a.s)
            .map((x) => x.c);
      const hits = [...byNo, ...scored];
      const toks = highlightTokens(q);
      const also = ref ? [] : everydayOf(q).map((e) => e.legal);
      tree.innerHTML = hits.length
        ? `${also.length ? `<p class="ls-also lg-also">Hiểu là: ${also.map((x) => `<b>${escapeHtml(x)}</b>`).join(', ')}</p>` : ''}<div class="lg-hits">${hits.map((c) => `<button class="lg-leaf ${c.dieu === sel.dieu ? 'active' : ''}" type="button" data-crime="${c.dieu}"><span class="lg-art">Đ.${D(c.dieu)}</span><span>${markHtml(T(c).replace(/^Tội /, ''), toks, escapeHtml)}</span></button>`).join('')}</div>`
        : `<p class="lg-empty">Không tìm thấy tội danh phù hợp trong ${escapeHtml(editionInfo().ngan)}. Thử gõ số điều hoặc tên hành vi (vd. “chiếm đoạt”, “gây thương tích”).</p>`;
      return;
    }
    const ed = editionInfo();
    const hidden = ALL_CRIMES.filter((c) => !edHas(c.dieu)).length;
    tree.innerHTML = `<p class="lg-ed-note">${escapeHtml(ed.ngan)}${ed.id !== BASE ? ` — số điều, tên tội, nguyên văn theo bộ luật này${hidden ? `; ẩn ${hidden} tội không có trong bộ luật` : ''}` : ''}.</p>` + DOMAINS.map((d) => {
      const dCrimes = d.crimes.filter((c) => edHas(c.dieu));
      const dOpen = openTree.has(d.id);
      return `<div class="lg-node lg-domain ${dOpen ? 'open' : ''}">
        <button class="lg-toggle" type="button" data-toggle="${d.id}" aria-expanded="${dOpen}">${icon('chevron-down', 'ic-sm lg-chev')}${icon(d.icon, 'ic-sm')}<span>${d.ten}</span><small>${dCrimes.length}</small></button>
        ${
          dOpen
            ? `<div class="lg-children">${d.groups
                .map((g) => {
                  const key = `${d.id}/${g.id}`;
                  const crimes = dCrimes.filter((c) => c.nhom === g.id);
                  const gOpen = openTree.has(key) || crimes.some((c) => c.dieu === sel.dieu);
                  return `<div class="lg-node lg-group ${gOpen ? 'open' : ''}">
                    <button class="lg-toggle" type="button" data-toggle="${key}" aria-expanded="${gOpen}" title="${escapeHtml(g.moTa)}">${icon('chevron-down', 'ic-sm lg-chev')}<span>${escapeHtml(g.ten)}</span><small>${crimes.length}</small></button>
                    ${gOpen ? `<div class="lg-children">${crimes.map((c) => `<button class="lg-leaf ${c.dieu === sel.dieu ? 'active' : ''} ${c.kiemTra ? 'unverified' : ''}" type="button" data-crime="${c.dieu}" ${c.dieu === sel.dieu ? 'aria-current="true"' : ''} ${c.kiemTra ? 'title="Tên/số điều cần đối chiếu nguyên văn"' : ''}><span class="lg-art">Đ.${D(c.dieu)}</span><span>${escapeHtml(T(c).replace(/^Tội /, ''))}</span></button>`).join('')}</div>` : ''}
                  </div>`;
                })
                .join('')}</div>`
            : ''
        }
      </div>`;
    }).join('');
  }

  tree.addEventListener('click', (e) => {
    const t = e.target.closest('[data-toggle]');
    if (t) {
      const k = t.dataset.toggle;
      openTree.has(k) ? openTree.delete(k) : openTree.add(k);
      store.set('legal-open', [...openTree]);
      renderTree($('[data-q]', root).value);
      return;
    }
    const c = e.target.closest('[data-crime]');
    if (c) selectCrime(c.dataset.crime);
  });
  $('[data-q]', root).addEventListener('input', debounce((e) => renderTree(e.target.value), 120));

  function selectCrime(dieu) {
    const crime = findCrime(dieu);
    sel = { ...sel, dieu, hanhViIds: [crime.hanhVi[0].id], dinhKhung: [], lienQuan: [], fromWizard: false };
    treeOpen = null;
    overlay = newOverlay();
    editingPlanId = null;
    sugg = null;
    persistSel();
    history.replaceState(null, '', `#legal/${dieu}`);
    renderTree($('[data-q]', root).value);
    renderMain();
    panes.label('main', `Điều ${D(dieu)}`);
    panes.go('main');
    main.scrollTop = 0;
  }

  const persistSel = () => store.set('legal-selection', sel);

  /* ---------------- Kế hoạch + lớp chỉnh sửa ---------------- */
  function computePlan() {
    return applyPlanOverlay(generatePlan({ ...sel, custom: customBank.all(), learned: learnedBank.all() }), overlay, { uid });
  }

  /* ---------------- Khu chính ---------------- */
  function renderOverview() {
    main.innerHTML = `
      <div class="lg-overview">
        <div class="page-head" style="margin-bottom:18px"><div>
          <h1 class="page-title">Cây hỏi đáp <em>pháp luật</em></h1>
          <p class="page-sub">Chọn lĩnh vực → nhóm → tội danh → hành vi vi phạm. Hệ thống tự liệt kê các vấn đề cần làm rõ và bộ câu hỏi bám sát cấu thành tội phạm.</p>
        </div></div>
        <button class="lg-case-hero" type="button" data-wizard>
          <span class="lg-case-icon">${icon('sparkles')}</span>
          <span class="lg-case-text"><strong>Phân tích vụ việc theo từng bước</strong><span>Chưa rõ điều luật? Nhập hành vi hoặc tải đơn, báo cáo (Word, PDF, ảnh) → hệ thống đề xuất điều luật → chọn hành vi → câu hỏi và sơ đồ cây.</span></span>
          <span class="lg-case-steps">${['Hành vi', 'Điều luật', 'Chọn hành vi', 'Câu hỏi & sơ đồ'].map((t, i) => `<em><b>${i + 1}</b>${t}</em>`).join('')}</span>
        </button>
        <div class="lg-domains">
          ${DOMAINS.filter((d) => d.crimes.length).map((d) => `<button class="lg-domain-card" type="button" data-open-domain="${d.id}"><span class="quick-icon">${icon(d.icon)}</span><strong>${d.ten}</strong><span>${escapeHtml(d.moTa)}</span><em>${d.groups.length} nhóm · ${d.crimes.length} tội danh</em></button>`).join('')}
        </div>
        <section class="panel lg-model">
          <div class="panel-head"><h2>${icon('layers', 'ic-sm')}Mô hình kết hợp 4 lớp tri thức</h2></div>
          <div class="lg-layers">
            <div><span>1</span><strong>Luật hình sự</strong><p>Cấu thành tội phạm của ${ALL_CRIMES.length} điều luật: khách thể, chủ thể, mặt khách quan, lỗi; tình tiết định khung; Điều 51, 52.</p></div>
            <div><span>2</span><strong>Luật tố tụng</strong><p>Các vấn đề phải chứng minh (Điều 85 BLTTHS); quyền, nghĩa vụ của từng người tham gia tố tụng.</p></div>
            <div><span>3</span><strong>Nghiệp vụ điều tra</strong><p>Kỹ thuật hỏi 5W1H, làm rõ đồng phạm, dòng tiền, vật chứng, nguyên nhân – điều kiện phạm tội.</p></div>
            <div><span>4</span><strong>Chuyên môn ngành</strong><p>Câu hỏi của chuyên gia tài chính, đấu thầu, xây dựng, ngân hàng, thuế, môi trường, y dược, PCCC…</p></div>
          </div>
        </section>
        <section class="panel lg-blhs" data-blhs>${blhsPanelHtml()}</section>
        <p class="lg-disclaimer">${icon('info', 'ic-sm')}${escapeHtml(LEGAL_DISCLAIMER)}</p>
      </div>`;
    $('[data-blhs-update]', main).addEventListener('click', blhsDialog);
    $('[data-blhs-clear]', main)?.addEventListener('click', async () => {
      if (!(await ctx.confirm('Gỡ nguyên văn Bộ luật đã nạp và quay về dữ liệu tích hợp?', { title: 'Gỡ dữ liệu Bộ luật', okText: 'Gỡ', danger: true }))) return;
      officialBlhs.clear();
      audit('Gỡ nguyên văn Bộ luật Hình sự', '');
      renderTree($('[data-q]', root).value);
      renderOverview();
      toast('Đã quay về dữ liệu tích hợp');
    });
    $$('[data-open-domain]', main).forEach((b) =>
      b.addEventListener('click', () => {
        openTree.add(b.dataset.openDomain);
        store.set('legal-open', [...openTree]);
        renderTree();
        panes.go('tree');
        tree.querySelector(`[data-toggle="${b.dataset.openDomain}"]`)?.focus();
      }),
    );
  }

  function blhsPanelHtml() {
    const off = CATALOG_STATUS.official;
    const verified = ALL_CRIMES.filter((c) => c.nguyenVan).length;
    const unverified = ALL_CRIMES.filter((c) => c.kiemTra).length;
    return `<div class="panel-head"><h2>${icon('book', 'ic-sm')}Dữ liệu Bộ luật Hình sự</h2><span class="badge ${off ? 'badge-success' : ''}">${off ? 'Đã nạp nguyên văn' : 'Dữ liệu tích hợp'}</span></div>
      <div class="lg-blhs-body">
        <div class="mem-stats lg-blhs-stats"><div><strong>${ALL_CRIMES.length}</strong><span>tội danh trong cây</span></div><div><strong>${DOMAINS.filter((d) => d.crimes.length).length}</strong><span>lĩnh vực</span></div><div><strong>${off ? verified : unverified}</strong><span>${off ? 'điều có nguyên văn' : 'điều cần đối chiếu tên'}</span></div><div><strong>${CATALOG_STATUS.hidden.length}</strong><span>điều chờ cập nhật tên</span></div></div>
        <p class="hint">${
          off
            ? `Nguồn: ${escapeHtml(off.source || 'văn bản đã nạp')} · ${off.count} điều · nạp ${new Date(off.importedAt).toLocaleDateString('vi-VN')}. Tên điều, khoản, tình tiết định khung theo văn bản đã nạp.`
            : `Phần các tội phạm (Chương XIII – XXVI) Bộ luật Hình sự 2015, sửa đổi, bổ sung 2017, 2025, tự phân chia theo lĩnh vực. Nạp nguyên văn Văn bản hợp nhất (tệp Word hoặc dán nội dung) để xác thực tên điều, hiển thị nguyên văn từng điều và lấy tình tiết định khung theo đúng khoản, điểm.${CATALOG_STATUS.repealed.length ? ` Điều đã bãi bỏ: ${CATALOG_STATUS.repealed.join(', ')}.` : ''}`
        }</p>
        <div class="inline"><button class="btn btn-sm btn-primary" type="button" data-blhs-update>${icon('upload', 'ic-sm')}Cập nhật Bộ luật từ văn bản chính thức</button>${off ? `<button class="btn btn-sm btn-ghost" type="button" data-blhs-clear>${icon('trash', 'ic-sm')}Gỡ dữ liệu đã nạp</button>` : ''}</div>
      </div>`;
  }

  function blhsDialog() {
    let parsed = null;
    let source = '';
    ctx.modal(
      `<button class="btn btn-ghost btn-sm btn-icon modal-close" type="button" aria-label="Đóng" data-close>${icon('x')}</button>
      <h2 class="modal-title">Cập nhật Bộ luật Hình sự</h2>
      <p class="hint" style="margin-bottom:12px">Chọn tệp Word (.doc, .docx) hoặc .txt của Văn bản hợp nhất Bộ luật Hình sự (vd: 135/VBHN-VPQH năm 2025), hoặc sao chép toàn văn từ cổng văn bản pháp luật rồi dán vào ô dưới. Dữ liệu được xử lý và lưu trên máy này.</p>
      <div class="field"><label class="btn btn-sm" style="position:relative;overflow:hidden;width:max-content">${icon('upload', 'ic-sm')}Chọn tệp Word / .txt<input type="file" accept=".docx,.doc,.rtf,.txt" data-blhs-file style="position:absolute;inset:0;opacity:0;cursor:pointer" aria-label="Chọn tệp Bộ luật" /></label></div>
      <div class="field"><label for="blhs-text">Hoặc dán toàn văn</label><textarea class="textarea" rows="8" id="blhs-text" data-blhs-text placeholder="Điều 123. Tội giết người&#10;1. Người nào giết người thuộc một trong các trường hợp sau đây…"></textarea></div>
      <div class="inline"><button class="btn btn-sm" type="button" data-blhs-parse>${icon('refresh', 'ic-sm')}Phân tích</button></div>
      <div class="lg-blhs-out" data-blhs-out></div>
      <div class="modal-actions"><button class="btn" type="button" data-close>Hủy</button><button class="btn btn-primary" type="button" data-blhs-apply ${needAttr('Chưa có dữ liệu Bộ luật: chọn tệp Word/.txt hoặc dán toàn văn rồi bấm “Phân tích”', '[data-blhs-text]')}>${icon('check', 'ic-sm')}Áp dụng vào cây hỏi đáp</button></div>`,
      {
        className: 'modal-wide',
        label: 'Cập nhật Bộ luật',
        onMount(box, close) {
          const out = box.querySelector('[data-blhs-out]');
          const apply = box.querySelector('[data-blhs-apply]');
          const analyse = (text) => {
            parsed = parseBlhsText(text);
            const n = Object.keys(parsed.articles).length;
            if (n < 20) {
              parsed = null;
              need(apply, `Văn bản chưa đủ: chỉ nhận diện được ${n} điều — cần toàn văn Bộ luật (mỗi điều bắt đầu bằng “Điều N. Tên điều”)`, '[data-blhs-text]');
              out.innerHTML = `<p class="note warn">${icon('alert', 'ic-sm')}<span>Chỉ nhận diện được ${n} điều thuộc Phần các tội phạm. Hãy dùng toàn văn Bộ luật (mỗi điều bắt đầu bằng “Điều N. Tên điều”).</span></p>`;
              return;
            }
            const curated = Object.fromEntries(ALL_CRIMES.filter((c) => !c.generic).map((c) => [c.dieu, c.ten]));
            const cmp = compareWithCatalog(parsed, CATALOG, curated);
            const li = (x) => `<li><strong>Điều ${escapeHtml(x.dieu)}</strong> ${escapeHtml(x.moi || x.ten || '')}${x.cu ? `<br><small>Dữ liệu tích hợp: ${escapeHtml(x.cu)}</small>` : ''}</li>`;
            out.innerHTML = `<div class="mem-stats lg-blhs-stats"><div><strong>${cmp.total}</strong><span>điều nhận diện</span></div><div><strong>${Object.keys(parsed.chapters).length}</strong><span>chương</span></div><div><strong>${cmp.renamed.length}</strong><span>điều khác tên</span></div><div><strong>${cmp.added.length}</strong><span>điều bổ sung</span></div></div>
              ${cmp.renamed.length ? `<details open><summary>Điều có tên khác dữ liệu tích hợp (${cmp.renamed.length}) — sẽ dùng tên theo văn bản</summary><ul class="lg-blhs-list">${cmp.renamed.slice(0, 80).map(li).join('')}</ul></details>` : ''}
              ${cmp.added.length ? `<details><summary>Điều bổ sung vào cây (${cmp.added.length})</summary><ul class="lg-blhs-list">${cmp.added.slice(0, 80).map(li).join('')}</ul></details>` : ''}
              ${cmp.repealed.length ? `<p class="hint">Điều đã bãi bỏ (không đưa vào cây): ${cmp.repealed.join(', ')}.</p>` : ''}`;
            need(apply, '');
          };
          box.querySelector('[data-blhs-file]').addEventListener('change', async (e) => {
            const f = e.target.files[0];
            if (!f) return;
            try {
              const text = await fileToText(f);
              source = f.name;
              analyse(text);
            } catch (err) {
              toast(err.message || 'Không đọc được tệp', { type: 'error' });
            }
          });
          box.querySelector('[data-blhs-parse]').addEventListener('click', () => {
            const t = box.querySelector('[data-blhs-text]').value;
            if (!t.trim()) return toast('Dán toàn văn Bộ luật hoặc chọn tệp', { type: 'error' });
            source = 'Văn bản dán vào';
            analyse(t);
          });
          apply.addEventListener('click', () => {
            if (!parsed) return;
            try {
              officialBlhs.save(parsed, source);
            } catch (err) {
              return toast(err.message, { type: 'error' });
            }
            audit('Nạp nguyên văn Bộ luật Hình sự', `${source} — ${Object.keys(parsed.articles).length} điều`);
            close();
            renderTree($('[data-q]', root).value);
            if (sel.dieu && findCrime(sel.dieu)) renderMain();
            else renderOverview();
            toast(`Đã cập nhật cây hỏi đáp theo ${Object.keys(parsed.articles).length} điều của văn bản`);
          });
        },
      },
    );
  }

  /* ---------------- Phân tích vụ việc (4 bước) ---------------- */
  function renderWizard(step) {
    treeCtl?.destroy();
    treeCtl = null;
    history.replaceState(null, '', '#legal/vu-viec');
    panes.label('main', 'Phân tích vụ việc');
    panes.go('main');
    mountWizard(ctx, main, {
      step,
      onExit() {
        if (sel.dieu && findCrime(sel.dieu)) {
          history.replaceState(null, '', `#legal/${sel.dieu}`);
          renderMain();
        } else renderOverview();
      },
      onPlan({ dieu, hanhViIds, lienQuan, quotes }) {
        sel = { ...sel, dieu, hanhViIds, dinhKhung: [], lienQuan, fromWizard: true };
        overlay = newOverlay();
        for (const qt of quotes) {
          const key = qt.dieu === dieu ? `hv-${qt.id}` : `d${qt.dieu}:hv-${qt.id}`;
          overlay.added[key] = [...new Set([...(overlay.added[key] || []), qt.text])];
        }
        editingPlanId = null;
        sugg = null;
        treeOpen = null;
        tab = 'map';
        persistSel();
        history.replaceState(null, '', `#legal/${dieu}`);
        renderTree($('[data-q]', root).value);
        renderMain();
        panes.label('main', `Điều ${D(dieu)}`);
        // Bước ④: đưa thẳng tới sơ đồ cây và câu hỏi.
        requestAnimationFrame(() => $('[data-result]', main)?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
      },
    });
  }

  /** Thanh bước ở màn hình kế hoạch khi đi từ “Phân tích vụ việc”. */
  function wizardBarHtml() {
    if (!sel.fromWizard || !wizardState()) return '';
    return `<div class="wz-bar">${stepperHtml(4, 4)}<button class="btn btn-ghost btn-sm" type="button" data-wz-close title="Ẩn thanh bước">${icon('x', 'ic-sm')}</button></div>`;
  }

  /** Các điều luật liên quan cùng vụ việc (một người có thể thực hiện hành vi thuộc nhiều điều). */
  function relatedHtml() {
    const list = (sel.lienQuan || []).map((l) => ({ l, c: crimeWithCustomActs(l.dieu) })).filter((x) => x.c);
    if (!list.length) return '';
    return `<div class="lg-related" data-related>
      <h3>${icon('layers', 'ic-sm')}Điều luật liên quan cùng vụ việc <small>câu hỏi được sinh thêm theo từng điều</small></h3>
      ${list
        .map(
          ({ l, c }) => `<div class="lg-related-item" data-lq="${c.dieu}">
            <div class="lg-related-head"><strong>Điều ${D(c.dieu)}</strong><span>${escapeHtml(T(c))}</span>
              <button type="button" class="btn btn-ghost btn-sm" data-lq-open="${c.dieu}" title="Mở Điều ${D(c.dieu)} trên cây hỏi đáp">${icon('book', 'ic-sm')}Mở</button>
              <button type="button" class="btn btn-ghost btn-sm btn-icon" data-lq-del="${c.dieu}" aria-label="Bỏ Điều ${D(c.dieu)} khỏi kế hoạch">${icon('x', 'ic-sm')}</button></div>
            <div class="lg-acts lg-acts-sm">${c.hanhVi
              .map((h) => `<label class="lg-act ${l.hanhViIds.includes(h.id) ? 'on' : ''} ${h.custom ? 'custom' : ''}"><input type="checkbox" data-hv2="${c.dieu}|${h.id}" ${l.hanhViIds.includes(h.id) ? 'checked' : ''}/><span>${escapeHtml(h.ten)}</span><small>${h.custom ? '<em class="badge">Tự thêm</em> ' : ''}${h.cauHoi.length} câu hỏi đặc thù</small></label>`)
              .join('')}</div>
          </div>`,
        )
        .join('')}
    </div>`;
  }

  /** Ghi chú bộ luật đang chọn: kho tri thức biên soạn theo BLHS 2015, nguyên văn theo bộ luật chọn. */
  function edNoteHtml(crime) {
    const r = edArt(crime.dieu);
    const ed = editionInfo();
    if (!r) return '';
    if (r.missing) return `<p class="note warn">${icon('alert', 'ic-sm')}<span>${escapeHtml(edLabel(crime.dieu))}. Đổi ô <strong>Bộ luật</strong> trên thanh trên để xem theo bộ luật khác.</span></p>`;
    if (crime.edOnly || ed.id === BASE || ed.id === 'blhs-2015-2017') return r.kiemTra ? `<p class="note warn">${icon('info', 'ic-sm')}<span>Số điều đối chiếu tự động — kiểm tra nguyên văn.</span></p>` : '';
    return `<p class="note">${icon('info', 'ic-sm')}<span>Đang xem theo <strong>${escapeHtml(ed.ngan)}</strong> (${escapeHtml(ed.why.toLowerCase())}): Điều ${escapeHtml(r.so)} tương ứng Điều ${escapeHtml(crime.dieu)} BLHS 2015. Hành vi, cấu thành và bộ câu hỏi biên soạn theo BLHS 2015 — đối chiếu nguyên văn Điều ${escapeHtml(r.so)} bên dưới.${r.kiemTra ? ' Số điều đối chiếu tự động, cần kiểm tra.' : ''}${r.gop ? ' Bộ luật này quy định nhiều tội trong cùng một điều.' : ''}</span></p>`;
  }
  function nguyenVanHtml(crime) {
    const ed = editionInfo().id;
    // Bộ luật cùng số điều với kho: nguyên văn người dùng tự nạp (Cập nhật Bộ luật) được ưu tiên như trước.
    const own = crime.nguyenVan && !/^blhs-[\w-]+:/.test(crime.dieu) && (ed === BASE || ed === 'blhs-2015-2017');
    const r = own ? null : edArt(crime.dieu);
    const lines = r && !r.missing ? r.vb : crime.nguyenVan ? crime.nguyenVan.split('\n') : null;
    if (!lines?.length) return '';
    const so = r && !r.missing ? r.so : crime.dieu;
    return `<details class="lg-signs lg-nguyen-van" ${r && !r.missing && ed !== BASE ? 'open' : ''}><summary>Nguyên văn Điều ${escapeHtml(so)}${r && !r.missing ? ` ${escapeHtml(r.ngan)}` : ''}</summary><div>${lines.map((l) => `<p>${escapeHtml(l)}</p>`).join('')}</div><p class="hint"><a href="#bo-luat/${r && !r.missing ? r.id : BASE}/${encodeURIComponent(so)}">Mở trong BLHS các thời kỳ</a></p></details>`;
  }

  function renderMain() {
    const crime = sel.dieu && crimeWithCustomActs(sel.dieu);
    if (!crime) return renderOverview();
    const domain = DOMAINS.find((d) => d.crimes.some((c) => c.dieu === crime.dieu));
    const group = domain.groups.find((g) => g.id === crime.nhom);
    plan = computePlan();

    main.innerHTML = `
      ${wizardBarHtml()}
      <nav class="lg-crumbs" aria-label="Đường dẫn">${escapeHtml(domain.ten)} ${icon('chevron-down', 'ic-sm rot')} ${escapeHtml(group.ten)} ${icon('chevron-down', 'ic-sm rot')} <strong>Điều ${D(crime.dieu)}</strong></nav>
      <header class="lg-crime">
        <div class="lg-crime-art" role="button" tabindex="0" data-bl-dieu="${D(crime.dieu)}" title="Đọc bình luận khoa học Điều ${D(crime.dieu)}">Điều<strong>${D(crime.dieu)}</strong></div>
        <div class="lg-crime-body">
          <h1>${escapeHtml(T(crime))}</h1>
          ${edNoteHtml(crime)}
          <p class="lg-crime-ch">${escapeHtml(crime.chuong)}${crime.phapNhan ? ' · <span class="badge">Pháp nhân thương mại chịu TNHS</span>' : ''}${crime.generic ? ' · <span class="badge" title="Cấu thành và câu hỏi sinh theo mẫu của chương">Theo mẫu chương</span>' : ' · <span class="badge badge-success">Dữ liệu chuyên sâu</span>'}${crime.kiemTra ? ' · <span class="badge badge-warning">Cần đối chiếu tên điều</span>' : ''}${crime.nguyenVan ? ' · <span class="badge badge-success">Có nguyên văn</span>' : ''} · <button type="button" class="badge badge-accent bl-badge" data-bl-dieu="${D(crime.dieu)}">${icon('book', 'ic-sm')}Bình luận Điều ${D(crime.dieu)}</button></p>
          ${crime.tenChinhThuc && crime.tenChinhThuc.toLowerCase() !== crime.ten.toLowerCase() ? `<p class="note warn">${icon('info', 'ic-sm')}<span>Tên điều theo văn bản đã nạp: <strong>${escapeHtml(crime.tenChinhThuc)}</strong></span></p>` : ''}
          <dl class="lg-elements">
            <div><dt>Khách thể</dt><dd>${escapeHtml(crime.khachThe)}</dd></div>
            <div><dt>Chủ thể</dt><dd>${escapeHtml(crime.chuThe)}</dd></div>
            <div><dt>Mặt chủ quan</dt><dd>${escapeHtml(crime.loi)}</dd></div>
          </dl>
          <details class="lg-signs" open><summary>Dấu hiệu định tội cần chứng minh (${crime.dauHieu.length})</summary><ul>${crime.dauHieu.map((d) => `<li>${escapeHtml(d)}</li>`).join('')}</ul></details>
          ${crime.ghiChu ? `<p class="note warn">${icon('alert', 'ic-sm')}<span>${escapeHtml(crime.ghiChu)}</span></p>` : ''}
          ${nguyenVanHtml(crime)}
        </div>
      </header>
      <div class="lg-anle" data-lg-ad></div>
      <div class="lg-anle" data-lg-anle></div>
      <div class="lg-anle" data-lg-tv></div>
      <div class="lg-anle" data-lg-gyai></div>

      <div class="lg-steps">
        <section class="lg-step">
          <h2><span>1</span>Hành vi vi phạm <small>${sel.hanhViIds.length}/${crime.hanhVi.length} đã chọn</small></h2>
          <div class="lg-acts">${crime.hanhVi
            .map(
              (h) => `<label class="lg-act ${sel.hanhViIds.includes(h.id) ? 'on' : ''} ${h.custom ? 'custom' : ''}"><input type="checkbox" data-hv="${h.id}" ${sel.hanhViIds.includes(h.id) ? 'checked' : ''}/><span>${escapeHtml(h.ten)}</span><small>${h.custom ? '<em class="badge">Tự thêm</em> ' : ''}${h.cauHoi.length} câu hỏi đặc thù</small>${
                h.custom ? `<span class="lg-act-tools"><button type="button" class="btn btn-ghost btn-sm btn-icon" data-act-edit="${h.id}" aria-label="Sửa hành vi ${escapeHtml(h.ten)}">${icon('wand', 'ic-sm')}</button><button type="button" class="btn btn-ghost btn-sm btn-icon" data-act-del="${h.id}" aria-label="Xóa hành vi ${escapeHtml(h.ten)}">${icon('trash', 'ic-sm')}</button></span>` : ''
              }</label>`,
            )
            .join('')}<button type="button" class="lg-act lg-act-add lg-act-file" data-act-file>${icon('upload', 'ic-sm')}<span>Thêm hành vi từ tài liệu</span><small>Tải đơn, báo cáo, kết luận… — tự tóm tắt, liệt kê hành vi theo điều luật</small></button><button type="button" class="lg-act lg-act-add" data-act-add>${icon('plus', 'ic-sm')}<span>Thêm hành vi thủ công</span><small>Tự định nghĩa hành vi và câu hỏi đặc thù</small></button></div>
          ${relatedHtml()}
        </section>
        <section class="lg-step">
          <h2><span>2</span>Tình tiết định khung cần làm rõ <small>tùy chọn</small></h2>
          <div class="chips">${crime.dinhKhung.map((d) => `<button class="chip" type="button" data-dk="${escapeHtml(d)}" aria-pressed="${sel.dinhKhung.includes(d)}">${escapeHtml(d)}</button>`).join('')}</div>
        </section>
        <section class="lg-step">
          <h2><span>3</span>Đối tượng lấy lời khai</h2>
          <div class="lg-roles">${ROLE_GROUPS.map((g) => `<div class="lg-role-group"><small>${escapeHtml(g.ten)}</small><div class="chips">${ROLES.filter((r) => r.nhom === g.id).map((r) => `<button class="chip" type="button" data-role="${r.id}" aria-pressed="${sel.roleId === r.id}">${escapeHtml(r.ten.split('/')[0].trim())}</button>`).join('')}</div></div>`).join('')}</div>
        </section>
      </div>

      <section class="panel lg-result" data-result>
        <div class="lg-result-head">
          <div class="tabs lg-tabs" role="tablist" aria-label="Kết quả">
            <button role="tab" class="tab" data-tab="issues" aria-selected="${tab === 'issues'}">Vấn đề &amp; câu hỏi</button>
            <button role="tab" class="tab" data-tab="map" aria-selected="${tab === 'map'}">Sơ đồ cây</button>
            <button role="tab" class="tab" data-tab="docs" aria-selected="${tab === 'docs'}">Tài liệu &amp; giám định</button>
          </div>
          <div class="lg-stats" data-stats></div>
        </div>
        <div class="lg-actions">
          <button class="btn btn-sm" type="button" data-ai-more title="Gợi ý thêm câu hỏi chuyên sâu bằng AI">${icon('sparkles', 'ic-sm')}AI gợi ý thêm</button>
          <span class="spacer"></span>
          <button class="btn btn-sm btn-ghost" type="button" data-export-blank title="Xuất biên bản Word có sẵn toàn bộ câu hỏi, phần trả lời để trống">${icon('file', 'ic-sm')}Phiếu hỏi Word</button>
          <button class="btn btn-sm btn-ghost" type="button" data-copy-plan>${icon('copy', 'ic-sm')}Sao chép</button>
          <button class="btn btn-sm btn-ghost" type="button" data-preview-plan>${icon('eye', 'ic-sm')}Xem bản in</button>
          <button class="btn btn-sm" type="button" data-export-plan>${icon('download', 'ic-sm')}Xuất Word</button>
          <button class="btn btn-sm" type="button" data-save-plan>${icon('save', 'ic-sm')}${editingPlanId ? 'Cập nhật kế hoạch' : 'Lưu kế hoạch'}</button>
          <button class="btn btn-sm btn-primary" type="button" data-start>${icon('message', 'ic-sm')}Ghi lời khai theo kế hoạch</button>
        </div>
        <div class="lg-tabpanel" data-panel></div>
      </section>
      <p class="lg-disclaimer">${icon('info', 'ic-sm')}${escapeHtml(LEGAL_DISCLAIMER)}</p>`;

    renderStats();
    renderPanel();
    bindMain(crime);
    // Án lệ liên quan: theo điều luật án lệ viện dẫn và theo nội dung (tên tội, hành vi, dấu hiệu) — dữ liệu có sẵn.
    fillAnLe(ctx, $('[data-lg-anle]', root), { dieu2015: crime.dieu, text: [crime.ten, ...crime.hanhVi.map((h) => h.ten), ...crime.dauHieu].join('. '), title: `Điều ${D(crime.dieu)}` }, () => sel.dieu === crime.dieu);
    fillLibrary($('[data-lg-tv]', root), crime.dieu, `Điều ${D(crime.dieu)}`, () => sel.dieu === crime.dieu);
    fillSuggestAi(ctx, $('[data-lg-gyai]', root), { toi: `${edLabel(crime.dieu)} — ${T(crime)}`, alive: () => sel.dieu === crime.dieu });
    fillGuide($('[data-lg-ad]', root), crime, { article: edArt(crime.dieu), law: edArt(crime.dieu)?.id, title: `Điều ${D(crime.dieu)}`, alive: () => sel.dieu === crime.dieu });
  }

  function renderStats() {
    $('[data-stats]', main).innerHTML = `<span><strong>${plan.issues.length}</strong> vấn đề</span><span><strong>${plan.stats.questions}</strong> câu hỏi</span><span>${escapeHtml(getRole(sel.roleId).ten.split('/')[0])}</span>`;
  }

  /** Trạng thái câu hỏi: kế hoạch đã lưu → các biên bản của kế hoạch; chưa lưu → biên bản cùng Điều, cùng đối tượng. */
  function computeTrack() {
    const saved = editingPlanId && plansRepo.get(editingPlanId);
    trackRecs = saved ? recordsForPlan(saved, recordsRepo.list()) : recordsRepo.list((r) => r.plan && String(r.plan.dieu) === String(sel.dieu) && r.roleId === sel.roleId);
    track = trackPlan(plan, trackRecs, overlay.track || {});
  }

  function trackBarHtml() {
    const t = track.totals;
    const saved = editingPlanId && plansRepo.get(editingPlanId);
    return `<div class="lg-track" data-track>
      <span class="tk-ring" style="--p:${t.pct}" role="img" aria-label="Tiến độ ${t.pct}%"><b>${t.pct}%</b></span>
      <span class="lg-track-body"><strong>Theo dõi: ${t.done}/${t.total} câu hỏi đã xong · ${trackRecs.length} biên bản</strong>
        <small>${Q_STATUS_ORDER.filter((k) => t.counts[k]).map((k) => `<i class="tk-dot tk-st-${k}"></i>${t.counts[k]} ${Q_STATUS[k].short.toLowerCase()}`).join(' ')}${saved ? '' : ' · tính theo các biên bản cùng Điều, cùng đối tượng — lưu kế hoạch vào hồ sơ để theo dõi riêng'}</small></span>
      ${saved?.caseId ? `<a class="btn btn-sm" href="#theo-doi/${saved.caseId}">${icon('activity', 'ic-sm')}Theo dõi chi tiết</a>` : `<a class="btn btn-sm btn-ghost" href="#theo-doi">${icon('activity', 'ic-sm')}Theo dõi &amp; báo cáo</a>`}
    </div>`;
  }

  function renderPanel() {
    const panel = $('[data-panel]', main);
    treeCtl?.destroy();
    treeCtl = null;
    computeTrack();
    if (tab === 'issues') {
      panel.innerHTML = pickBarHtml() + trackBarHtml() + issuesHtml();
      bindSuggestInputs(panel);
    }
    else if (tab === 'map') {
      treeCtl = mountPlanTree(panel, plan, { onJump: jumpTo, initialOpen: treeOpen, track });
      treeOpen = treeCtl.open;
    } else panel.innerHTML = docsHtml();
  }

  /** Chuyển sang tab câu hỏi và mở đúng vấn đề. */
  function jumpTo(key) {
    tab = 'issues';
    $$('[data-tab]', main).forEach((x) => x.setAttribute('aria-selected', String(x.dataset.tab === 'issues')));
    renderPanel();
    openIssues.set(key, true);
    const el = $(`[data-issue="${CSS.escape(key)}"]`, main);
    if (!el) return;
    el.querySelector('details').open = true;
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function issuesHtml() {
    const tracked = trackRecs.length || Object.keys(overlay.track || {}).length;
    return `<ol class="lg-issues">${plan.issues
      .map(
        (is, i) => {
          const ti = track.issues[i];
          return `
      <li class="lg-issue" data-issue="${is.key}">
        <details ${(openIssues.has(is.key) ? openIssues.get(is.key) : i < 3 || is.key.startsWith('hv-')) ? 'open' : ''}>
          <summary class="lg-is-sum">
            <span class="lg-issue-no">${i + 1}</span>
            <span class="lg-issue-title"><strong>${escapeHtml(is.tieuDe)}</strong><small>${escapeHtml(is.canCu)}</small></span>
            ${tracked && is.cauHoi.length ? `<span class="lg-is-track" title="${ti.done}/${ti.total} câu đã xong">${ti.items.map((x) => `<i class="tk-dot tk-st-${x.status}"></i>`).join('')}</span><span class="badge ${ti.done === ti.total ? 'badge-success' : ''}">${ti.done}/${ti.total}</span>` : `<span class="badge" title="${is.cauHoi.length} câu trong kế hoạch">${is.cauHoi.length}</span>`}${is.goiY?.length ? `<span class="badge lg-goiy-n" title="${is.goiY.length} câu hỏi gợi ý chưa đưa vào kế hoạch">+${is.goiY.length} gợi ý</span>` : ''}
            ${icon('chevron-down', 'ic-sm lg-chev')}
          </summary>
          <p class="lg-issue-desc">${escapeHtml(is.moTa)}</p>
          ${isPickMode(overlay) && !is.cauHoi.length ? `<p class="lg-q-empty">${icon('info', 'ic-sm')}Chưa có câu hỏi trong kế hoạch — bấm <strong>Thêm</strong> ở các câu gợi ý bên dưới, hoặc tự nhập câu hỏi.</p>` : ''}
          <ol class="lg-qs">${is.cauHoi
            .map(
              (c, j) => {
                const x = ti.items[j];
                return `<li class="lg-q ${c.priority === 'high' ? 'hi' : ''} q-${x.status}" data-text="${escapeHtml(c.text)}" data-src="${c.src}">
              <div class="lg-q-text">${escapeHtml(c.text)}</div>
              ${x.answers.length ? `<details class="lg-q-ans"><summary>${x.answers.length} câu trả lời</summary><ul>${x.answers.map((a) => `<li><a href="#interview/${a.recId}">${escapeHtml(a.who)}</a>: ${escapeHtml(a.a.length > 300 ? `${a.a.slice(0, 298)}…` : a.a)}</li>`).join('')}</ul></details>` : ''}
              <div class="lg-q-meta">
                ${statusSelectHtml(x)}
                ${BUOC[c.buoc] ? `<span class="q-buoc buoc-${c.buoc}" title="Bước hỏi theo trình tự: tự trình bày → cụ thể hóa → kiểm chứng → đối chiếu → chốt lại">${BUOC[c.buoc]}</span>` : ''}
                <span class="src src-${c.src}">${SOURCE_LABELS[c.src] || c.src}</span>
                <span class="lg-q-tools">
                  <button type="button" class="btn btn-ghost btn-sm btn-icon" data-qai aria-label="Gợi ý câu hỏi truy tiếp" title="Gợi ý câu hỏi truy tiếp (AI)">${icon('sparkles', 'ic-sm')}</button>
                  <button type="button" class="btn btn-ghost btn-sm btn-icon" data-qedit aria-label="Sửa câu hỏi">${icon('wand', 'ic-sm')}</button>
                  ${c.src === 'tuy-chinh' || c.src === 'ai' ? `<button type="button" class="btn btn-ghost btn-sm btn-icon" data-qkeep aria-label="${c.local || c.src === 'ai' ? 'Lưu vào bộ câu hỏi của tôi' : 'Bỏ khỏi bộ câu hỏi của tôi'}" title="${c.local || c.src === 'ai' ? 'Lưu vào bộ câu hỏi của tôi (dùng lại cho Điều này)' : 'Đã lưu trong bộ câu hỏi của tôi — bấm để bỏ'}">${icon('star', `ic-sm ${c.local || c.src === 'ai' ? '' : 'star-fill'}`)}</button>` : ''}
                  <button type="button" class="btn btn-ghost btn-sm btn-icon" data-qdel aria-label="Xóa câu hỏi">${icon('trash', 'ic-sm')}</button>
                </span>
              </div>
            </li>${sugg && sugg.key === is.key && sugg.q === c.text ? suggHtml() : ''}`;
              },
            )
            .join('')}</ol>
          ${sugg && sugg.key === is.key && !sugg.q ? suggHtml('div') : ''}
          ${goiYHtml(is)}
          <form class="lg-add" data-add="${is.key}"><input class="input" placeholder="Thêm câu hỏi cho vấn đề này…" aria-label="Thêm câu hỏi cho ${escapeHtml(is.tieuDe)}" /><button class="btn btn-sm" type="submit">${icon('plus', 'ic-sm')}Thêm</button><button class="btn btn-sm btn-ghost" type="button" data-issue-ai title="Gợi ý thêm câu hỏi cho vấn đề này">${icon('sparkles', 'ic-sm')}Gợi ý AI</button></form>
        </details>
      </li>`;
        },
      )
      .join('')}</ol>`;
  }

  /** Danh sách câu hỏi gợi ý (chế độ chọn): Thêm vào kế hoạch / sửa rồi thêm / bỏ gợi ý. */
  function goiYHtml(is) {
    if (!is.goiY?.length) return '';
    const hi = is.goiY.filter((c) => c.priority === 'high').length;
    const open = openGoiY.has(is.key) ? openGoiY.get(is.key) : !is.cauHoi.length;
    return `<details class="lg-goiy" data-goiy="${is.key}" ${open ? 'open' : ''}>
      <summary>${icon('sparkles', 'ic-sm')}<strong>Câu hỏi gợi ý (${is.goiY.length})</strong><small>bấm Thêm để đưa vào kế hoạch · sửa trước khi thêm · bỏ câu không phù hợp</small></summary>
      <div class="lg-goiy-tools"><button type="button" class="btn btn-sm" data-sq-all>${icon('plus', 'ic-sm')}Thêm tất cả (${is.goiY.length})</button>${hi ? `<button type="button" class="btn btn-sm btn-ghost" data-sq-hi>Chỉ thêm câu quan trọng (${hi})</button>` : ''}</div>
      <ol class="lg-sqs">${is.goiY
        .map(
          (c) => `<li class="lg-sq ${c.priority === 'high' ? 'hi' : ''}" data-sq="${escapeHtml(c.origin)}">
          <span class="lg-sq-text">${escapeHtml(c.text)}</span>
          <span class="lg-sq-meta">${BUOC[c.buoc] ? `<span class="q-buoc buoc-${c.buoc}">${BUOC[c.buoc]}</span>` : ''}<span class="src src-${c.src}">${SOURCE_LABELS[c.src] || c.src}</span>
            <span class="lg-sq-tools"><button type="button" class="btn btn-sm lg-sq-add" data-sq-add>${icon('plus', 'ic-sm')}Thêm</button><button type="button" class="btn btn-ghost btn-sm btn-icon" data-sq-edit aria-label="Sửa rồi thêm" title="Sửa rồi thêm vào kế hoạch">${icon('wand', 'ic-sm')}</button><button type="button" class="btn btn-ghost btn-sm btn-icon" data-sq-x aria-label="Bỏ gợi ý này" title="Bỏ gợi ý (không hiện nữa)">${icon('x', 'ic-sm')}</button></span>
          </span>
        </li>`,
        )
        .join('')}</ol>
    </details>`;
  }

  /** Thanh chế độ chọn câu hỏi (đầu tab Vấn đề & câu hỏi). */
  function pickBarHtml() {
    if (!isPickMode(overlay)) return `<div class="lg-pickbar legacy">${icon('info', 'ic-sm')}<span>Kế hoạch này đưa sẵn mọi câu hỏi hệ thống sinh ra.</span><button type="button" class="btn btn-sm btn-ghost" data-pick-mode>Chuyển sang chọn câu hỏi từ gợi ý</button></div>`;
    const sug = plan.stats.suggestions || 0;
    const hi = plan.issues.reduce((s, is) => s + (is.goiY || []).filter((c) => c.priority === 'high').length, 0);
    return `<div class="lg-pickbar">${icon('layers', 'ic-sm')}<span><strong>${plan.stats.questions}</strong> câu trong kế hoạch · <strong>${sug}</strong> câu gợi ý</span><span class="spacer"></span>${sug ? `<button type="button" class="btn btn-sm" data-pick-all>${icon('plus', 'ic-sm')}Thêm tất cả gợi ý</button>${hi ? `<button type="button" class="btn btn-sm btn-ghost" data-pick-hi>Chỉ thêm câu quan trọng (${hi})</button>` : ''}` : ''}${plan.stats.questions ? `<button type="button" class="btn btn-sm btn-ghost" data-pick-none title="Đưa mọi câu (trừ câu tự thêm) về lại gợi ý">Bỏ hết về gợi ý</button>` : ''}</div>`;
  }

  function suggHtml(tag = 'li') {
    const head = `<div class="lg-sugg-head">${icon('sparkles', 'ic-sm')}<strong>${sugg.q ? 'Câu hỏi truy tiếp' : 'Gợi ý thêm cho vấn đề'}</strong>${sugg.offline ? '<span class="badge" title="Tạo trên máy, không gửi dữ liệu ra ngoài">Gợi ý ngoại tuyến</span>' : sugg.loading ? '' : `<span class="badge badge-success">${escapeHtml(sugg.label || 'AI')}</span>`}<span class="spacer"></span>${sugg.items?.some((x) => !x.added) ? '<button type="button" class="btn btn-ghost btn-sm" data-sugg-all>Thêm tất cả</button>' : ''}<button type="button" class="btn btn-ghost btn-sm btn-icon" data-sugg-close aria-label="Đóng gợi ý">${icon('x', 'ic-sm')}</button></div>`;
    let bodyHtml;
    if (sugg.loading) bodyHtml = `<p class="lg-sugg-wait">${icon('refresh', 'ic-sm spin')}Đang phân tích…</p>`;
    else bodyHtml = `${sugg.error ? `<p class="lg-sugg-err" role="alert">${icon('alert', 'ic-sm')}${escapeHtml(sugg.error)}</p>` : ''}${sugg.cached ? `<p class="lg-sugg-note">${icon('clock', 'ic-sm')}Kết quả đã ghi nhớ trên máy, không gửi lại AI. <button type="button" class="link-btn" data-sugg-fresh>Hỏi lại AI</button></p>` : ''}${sugg.switched ? `<p class="lg-sugg-note">${icon('refresh', 'ic-sm')}Nhà cung cấp mặc định lỗi — đã tự chuyển sang ${escapeHtml(sugg.label)}.</p>` : ''}<ul>${sugg.items.map((x, i) => `<li><span>${escapeHtml(x.text)}</span>${x.added ? `<em>${icon('check', 'ic-sm')}Đã thêm</em>` : `<button type="button" class="btn btn-sm" data-sugg-add="${i}">${icon('plus', 'ic-sm')}Thêm</button>`}</li>`).join('')}</ul>`;
    return `<${tag} class="lg-sugg" data-sugg aria-live="polite">${head}${bodyHtml}${sugg.offline && !ctx.hasAI('legal') ? `<p class="lg-sugg-note">${ctx.can('legal.ai') ? 'Thêm API key trong Cài đặt để dùng gợi ý AI.' : 'Phân hệ Tố tụng đang ngoại tuyến — cần quản trị cấp quyền để dùng AI trực tuyến.'}</p>` : ''}</${tag}>`;
  }

  /** Gợi ý câu hỏi cho một câu hỏi (truy tiếp) hoặc cho cả vấn đề. */
  /** Gợi ý ngoại tuyến: ưu tiên câu hỏi đã học từ các lần ghi lời khai trước, sau đó là mẫu truy tiếp. */
  function offlineItems(is, qText) {
    const have = new Set(is.cauHoi.map((c) => c.text));
    const learned = learnedBank.of(plan.crime.dieu, is.key).map((x) => x.text);
    return [...new Set([...learned, ...localFollowUps(qText || is.tieuDe, sel.roleId)])].filter((t) => !have.has(t)).slice(0, 8);
  }

  async function suggest(key, qText = null, fresh = false) {
    const is = plan.issues.find((i) => i.key === key);
    if (!is) return;
    if (!ctx.hasAI('legal')) {
      sugg = { key, q: qText, items: offlineItems(is, qText).map((text) => ({ text })), offline: true };
      return renderPanel();
    }
    const { provider, apiKey, model, label } = ctx.ai('legal');
    const token = {};
    sugg = { key, q: qText, loading: true, token, label };
    renderPanel();
    try {
      const meta = {};
      const out = await streamClaude({
        provider,
        apiKey,
        model,
        system: INVESTIGATOR_SYSTEM,
        cache: true,
        fresh,
        meta,
        messages: [
          {
            role: 'user',
            content: `Tội danh: ${edLabel(plan.crime.dieu)} — ${T(plan.crime)}\nHành vi: ${plan.hanhVi.map((h) => h.ten).join('; ')}\nĐối tượng lấy lời khai: ${plan.role.ten}\nVấn đề cần làm rõ: ${is.tieuDe} (${is.canCu})\nCác câu hỏi đã có:\n${is.cauHoi.map((c) => `- ${c.text}`).join('\n')}\n\n${qText ? `Đề xuất 4–6 câu hỏi truy tiếp, đào sâu câu hỏi: "${qText}"` : 'Đề xuất 5–8 câu hỏi bổ sung, sắc bén, chưa có trong danh sách trên'} — đúng tư cách tố tụng của người khai, không mớm cung. Chỉ trả về JSON: {"cauHoi":["câu hỏi", "..."]}`,
          },
        ],
      });
      if (sugg?.token !== token) return;
      const j = extractJson(out);
      const list = (j?.cauHoi || []).map((x) => (typeof x === 'string' ? x : x?.text)).filter((t) => t && t.trim());
      const used = PROVIDERS[meta.provider]?.label || label;
      sugg = { key, q: qText, label: used, cached: meta.cached, switched: meta.switched, items: list.map((text) => ({ text: text.trim() })) };
      if (!list.length) sugg = { key, q: qText, offline: true, error: 'AI không trả về gợi ý đúng định dạng — đang dùng gợi ý ngoại tuyến.', items: offlineItems(is, qText).map((text) => ({ text })) };
    } catch (err) {
      if (sugg?.token !== token) return;
      // Không để trống: báo lỗi rõ ràng và chuyển sang gợi ý ngoại tuyến.
      sugg = { key, q: qText, offline: true, error: `${err.message} — đang dùng gợi ý ngoại tuyến.`, items: offlineItems(is, qText).map((text) => ({ text })) };
      toast(err.message, { type: 'error', timeout: 6000 });
    }
    renderPanel();
  }

  function addSuggestion(i) {
    const x = sugg?.items?.[i];
    if (!x || x.added) return;
    // Người dùng chủ động bấm Thêm → câu vào thẳng kế hoạch (câu AI vẫn giữ nhãn “AI gợi ý”).
    const bucket = sugg.offline ? overlay.added : overlay.ai;
    bucket[sugg.key] = [...new Set([...(bucket[sugg.key] || []), x.text])];
    if (!sugg.offline && isPickMode(overlay)) pickQuestions(overlay, sugg.key, [x.text]);
    learnedBank.learn(plan.crime.dieu, sugg.key, x.text);
    x.added = true;
  }

  function docsHtml() {
    const crime = plan.crime;
    return `<div class="lg-docs">
      <section><h3>${icon('folder', 'ic-sm')}Tài liệu cần thu thập</h3>${plan.taiLieu.length ? `<ul>${plan.taiLieu.map((t) => `<li>${escapeHtml(t)}</li>`).join('')}</ul>` : '<p class="muted">Không có gợi ý riêng.</p>'}</section>
      <section><h3>${icon('zap', 'ic-sm')}Trưng cầu giám định, định giá</h3>${plan.giamDinh.length ? `<ul>${plan.giamDinh.map((t) => `<li>${escapeHtml(t)}</li>`).join('')}</ul>` : '<p class="muted">Không có gợi ý riêng.</p>'}</section>
      <section><h3>${icon('shield', 'ic-sm')}Quyền, nghĩa vụ của ${escapeHtml(plan.role.ten.toLowerCase())}</h3><p>${escapeHtml(plan.role.quyenTomTat)}</p><p><strong>Nghĩa vụ:</strong> ${escapeHtml(plan.role.nghiaVu)}</p>${plan.role.canhBao ? `<p class="note warn">${icon('alert', 'ic-sm')}<span>${escapeHtml(plan.role.canhBao)}</span></p>` : ''}<p class="muted">Căn cứ: ${escapeHtml(plan.role.quyen)}</p></section>
      <section><h3>${icon('book', 'ic-sm')}Tình tiết định khung của Điều ${D(crime.dieu)}</h3><ul>${crime.dinhKhung.map((t) => `<li>${escapeHtml(t)}</li>`).join('')}</ul></section>
    </div>`;
  }

  function refresh() {
    plan = computePlan();
    renderStats();
    renderPanel();
  }

  function bindMain(crime) {
    $$('[data-wz-go]', main).forEach((b) => b.addEventListener('click', () => renderWizard(+b.dataset.wzGo)));
    $('[data-wz-close]', main)?.addEventListener('click', () => {
      sel.fromWizard = false;
      persistSel();
      $('.wz-bar', main)?.remove();
    });
    $$('[data-hv]', main).forEach((cb) =>
      cb.addEventListener('change', () => {
        const ids = $$('[data-hv]:checked', main).map((x) => x.dataset.hv);
        if (!ids.length) {
          cb.checked = true;
          toast('Cần chọn ít nhất một hành vi', { type: 'info' });
          return;
        }
        sel.hanhViIds = ids;
        cb.closest('.lg-act').classList.toggle('on', cb.checked);
        main.querySelector('.lg-step small').textContent = `${ids.length}/${crime.hanhVi.length} đã chọn`;
        persistSel();
        refresh();
      }),
    );
    $('[data-act-add]', main).addEventListener('click', () => actDialog(crime));
    $('[data-act-file]', main).addEventListener('click', () =>
      openAnalyzeDialog(ctx, {
        crime,
        roleId: sel.roleId,
        selected: sel.hanhViIds,
        onAdd({ primaryIds, related, quotes = [] }) {
          sel.hanhViIds = [...new Set([...sel.hanhViIds, ...primaryIds])];
          for (const qt of quotes) {
            const key = qt.dieu === crime.dieu ? `hv-${qt.id}` : `d${qt.dieu}:hv-${qt.id}`;
            overlay.added[key] = [...new Set([...(overlay.added[key] || []), qt.text])];
          }
          const lq = [...(sel.lienQuan || [])];
          for (const r of related) {
            const cur = lq.find((x) => x.dieu === r.dieu);
            if (cur) cur.hanhViIds = [...new Set([...cur.hanhViIds, ...r.hanhViIds])];
            else lq.push({ dieu: r.dieu, hanhViIds: r.hanhViIds });
          }
          sel.lienQuan = lq;
          persistSel();
          renderMain();
        },
      }),
    );
    $$('[data-hv2]', main).forEach((cb) =>
      cb.addEventListener('change', () => {
        const [d, id] = cb.dataset.hv2.split('|');
        const l = sel.lienQuan.find((x) => x.dieu === d);
        if (!l) return;
        l.hanhViIds = cb.checked ? [...new Set([...l.hanhViIds, id])] : l.hanhViIds.filter((x) => x !== id);
        if (!l.hanhViIds.length) sel.lienQuan = sel.lienQuan.filter((x) => x !== l);
        persistSel();
        if (!l.hanhViIds.length) return renderMain();
        cb.closest('.lg-act').classList.toggle('on', cb.checked);
        refresh();
      }),
    );
    $$('[data-lq-del]', main).forEach((b) =>
      b.addEventListener('click', () => {
        sel.lienQuan = sel.lienQuan.filter((x) => x.dieu !== b.dataset.lqDel);
        persistSel();
        renderMain();
        toast(`Đã bỏ Điều ${b.dataset.lqDel} khỏi kế hoạch hỏi`);
      }),
    );
    $$('[data-lq-open]', main).forEach((b) => b.addEventListener('click', () => selectCrime(b.dataset.lqOpen)));
    $$('[data-act-edit]', main).forEach((b) =>
      b.addEventListener('click', (e) => {
        e.preventDefault();
        actDialog(crime, customActs.of(crime.dieu).find((h) => h.id === b.dataset.actEdit));
      }),
    );
    $$('[data-act-del]', main).forEach((b) =>
      b.addEventListener('click', async (e) => {
        e.preventDefault();
        const h = customActs.of(crime.dieu).find((x) => x.id === b.dataset.actDel);
        if (!h || !(await ctx.confirm(`Xóa hành vi tự thêm “${h.ten}”?`, { title: 'Xóa hành vi', okText: 'Xóa', danger: true }))) return;
        customActs.remove(crime.dieu, h.id);
        sel.hanhViIds = sel.hanhViIds.filter((x) => x !== h.id);
        if (!sel.hanhViIds.length) sel.hanhViIds = [findCrime(crime.dieu).hanhVi[0].id];
        persistSel();
        renderMain();
        toast('Đã xóa hành vi');
      }),
    );
    $$('[data-dk]', main).forEach((b) =>
      b.addEventListener('click', () => {
        const d = b.dataset.dk;
        sel.dinhKhung = sel.dinhKhung.includes(d) ? sel.dinhKhung.filter((x) => x !== d) : [...sel.dinhKhung, d];
        b.setAttribute('aria-pressed', String(sel.dinhKhung.includes(d)));
        persistSel();
        refresh();
      }),
    );
    $$('[data-role]', main).forEach((b) =>
      b.addEventListener('click', () => {
        sel.roleId = b.dataset.role;
        $$('[data-role]', main).forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
        persistSel();
        refresh();
      }),
    );
    $$('[data-tab]', main).forEach((b) =>
      b.addEventListener('click', () => {
        tab = b.dataset.tab;
        $$('[data-tab]', main).forEach((x) => x.setAttribute('aria-selected', String(x === b)));
        renderPanel();
      }),
    );

    const panel = $('[data-panel]', main);
    panel.addEventListener(
      'toggle',
      (e) => {
        if (e.target.tagName !== 'DETAILS') return;
        if (e.target.matches('[data-goiy]')) return openGoiY.set(e.target.dataset.goiy, e.target.open);
        if (e.target.matches('.lg-q-ans')) return;
        const li = e.target.closest?.('[data-issue]');
        if (li) openIssues.set(li.dataset.issue, e.target.open);
      },
      true,
    );
    panel.addEventListener('click', (e) => {
      const jump = e.target.closest('[data-jump]');
      if (jump) return jumpTo(jump.dataset.jump);
      if (e.target.closest('[data-sugg-fresh]')) return suggest(sugg.key, sugg.q, true);
      if (e.target.closest('[data-sugg-close]')) {
        sugg = null;
        return renderPanel();
      }
      const sa = e.target.closest('[data-sugg-add]');
      if (sa || e.target.closest('[data-sugg-all]')) {
        if (sa) addSuggestion(+sa.dataset.suggAdd);
        else sugg.items.forEach((_, i) => addSuggestion(i));
        refresh();
        toast(sa ? 'Đã thêm câu hỏi' : 'Đã thêm tất cả câu hỏi gợi ý');
        return;
      }
      const ia = e.target.closest('[data-issue-ai]');
      if (ia) return suggest(ia.closest('[data-issue]').dataset.issue);
      if (handlePick(e)) return;
      const li = e.target.closest('.lg-q');
      if (!li) return;
      const key = li.closest('[data-issue]').dataset.issue;
      const text = li.dataset.text;
      const q = plan.issues.find((i) => i.key === key).cauHoi.find((c) => c.text === text);
      if (e.target.closest('[data-qai]')) return suggest(key, q.text);
      if (e.target.closest('[data-qdel]')) {
        if (isPickMode(overlay) && !q.local) {
          unpickQuestion(overlay, key, q.origin);
          refresh();
          return toast('Đã đưa câu hỏi về lại danh sách gợi ý');
        }
        removeQuestion(key, q);
        refresh();
        toast('Đã xóa câu hỏi');
      } else if (e.target.closest('[data-qkeep]')) {
        if (q.local || q.src === 'ai') {
          customBank.add(plan.crime.dieu, key, q.text);
          removeQuestion(key, q, true);
          toast('Đã lưu vào bộ câu hỏi của tôi — sẽ tự động xuất hiện cho Điều này');
        } else {
          customBank.remove(plan.crime.dieu, key, q.text);
          toast('Đã bỏ khỏi bộ câu hỏi của tôi');
        }
        refresh();
      } else if (e.target.closest('[data-qedit]')) {
        const box = li.querySelector('.lg-q-text');
        box.innerHTML = `<textarea class="textarea" rows="2" aria-label="Sửa câu hỏi">${escapeHtml(q.text)}</textarea><div class="inline" style="margin-top:6px"><button class="btn btn-sm btn-primary" type="button" data-qsave>Lưu</button><button class="btn btn-sm btn-ghost" type="button" data-qcancel>Hủy</button></div>`;
        const ta = box.querySelector('textarea');
        attachSuggest(ta, (v) => questionSuggestions(v, suggestCtx()));
        ta.focus();
        box.querySelector('[data-qcancel]').addEventListener('click', refresh);
        box.querySelector('[data-qsave]').addEventListener('click', () => {
          const v = ta.value.trim();
          if (!v) return warnMissing('Chưa nhập nội dung câu hỏi', ta);
          if (q.local) overlay.added[key] = overlay.added[key].map((t) => (t === q.text ? v : t));
          else if (q.src === 'ai') {
            overlay.ai[key] = overlay.ai[key].map((t) => (t === q.text ? v : t));
            if (overlay.picked?.[key]) overlay.picked[key] = overlay.picked[key].map((t) => (t === q.text ? v : t));
          } else overlay.edited[q.editedFrom || q.text] = v;
          refresh();
        });
      }
    });
    // Đánh dấu trạng thái câu hỏi (lưu ngay vào kế hoạch đã lưu; kế hoạch chưa lưu → lưu khi bấm Lưu kế hoạch).
    panel.addEventListener('change', (e) => {
      const st = e.target.closest('[data-st]');
      if (!st) return;
      const text = st.closest('.lg-q').dataset.text;
      overlay.track = { ...(overlay.track || {}) };
      if (st.value) overlay.track[qKey(text)] = st.value;
      else delete overlay.track[qKey(text)];
      if (editingPlanId) setQuestionStatus(editingPlanId, text, st.value);
      renderPanel();
      toast(st.value ? `Đã đánh dấu: ${Q_STATUS[st.value].label}` : 'Trạng thái tự động theo biên bản');
    });
    panel.addEventListener('submit', (e) => {
      const f = e.target.closest('[data-add]');
      if (!f) return;
      e.preventDefault();
      const v = f.querySelector('input').value.trim();
      if (!v) return warnMissing('Chưa nhập nội dung cần thêm', f.querySelector('input'));
      const key = f.dataset.add;
      overlay.added[key] = [...(overlay.added[key] || []), v];
      learnedBank.learn(plan.crime.dieu, key, v);
      refresh();
      const input = $(`[data-add="${key}"] input`, main);
      input?.focus();
      toast('Đã thêm câu hỏi');
    });

    $('[data-copy-plan]', main).addEventListener('click', async () => {
      await copyText(planToText(plan));
      toast('Đã sao chép kế hoạch hỏi');
    });
    $('[data-export-plan]', main).addEventListener('click', () => {
      const org = ctx.settings().legalOrg || {};
      const doc = buildPlanDocument(plan, org);
      downloadBlob(buildDocx(doc, 'Kế hoạch lấy lời khai'), safeFileName(`ke-hoach-hoi-dieu-${plan.crime.dieu}-${plan.role.id}`), DOCX_MIME);
      toast('Đã xuất kế hoạch hỏi (.docx)');
    });
    $('[data-preview-plan]', main).addEventListener('click', () => {
      const org = ctx.settings().legalOrg || {};
      ctx.modal(`<button class="btn btn-ghost btn-sm btn-icon modal-close" type="button" aria-label="Đóng" data-close>${icon('x')}</button><div class="preview-modal-body print-area">${renderDocumentHtml(buildPlanDocument(plan, org))}</div><div class="modal-actions"><button class="btn" type="button" data-close>Đóng</button><button class="btn btn-dark" type="button" data-print>${icon('printer', 'ic-sm')}In / PDF</button></div>`, {
        className: 'modal-preview',
        label: 'Xem bản in kế hoạch',
        onMount(box) {
          box.querySelector('[data-print]').addEventListener('click', () => window.print());
        },
      });
    });
    $('[data-export-blank]', main).addEventListener('click', () => {
      const rec = newRecord({ roleId: sel.roleId, plan, settings: ctx.settings() });
      rec.gioBatDau = '';
      prefillQa(rec, uid);
      downloadBlob(buildDocx(buildRecordDocument(rec), 'Phiếu hỏi'), safeFileName(`phieu-hoi-dieu-${plan.crime.dieu}-${plan.role.id}`), DOCX_MIME);
      toast(`Đã xuất phiếu hỏi Word (${rec.qa.length} câu hỏi, chưa trả lời)`);
    });
    $('[data-save-plan]', main).addEventListener('click', () => savePlanDialog());
    $('[data-start]', main).addEventListener('click', () => startDialog());
    $('[data-ai-more]', main).addEventListener('click', aiMore);
  }

  /** Thao tác chế độ chọn câu hỏi. Trả về true nếu đã xử lý. */
  function handlePick(e) {
    const t = e.target;
    if (t.closest('[data-pick-mode]')) {
      toPickMode(overlay, plan);
      refresh();
      toast('Đã chuyển sang chế độ chọn câu hỏi — các câu đang có vẫn giữ trong kế hoạch');
      return true;
    }
    const bulk = t.closest('[data-pick-all], [data-pick-hi]');
    if (bulk) {
      const onlyHi = bulk.matches('[data-pick-hi]');
      let n = 0;
      plan.issues.forEach((is) => {
        const list = (is.goiY || []).filter((c) => !onlyHi || c.priority === 'high');
        n += list.length;
        pickQuestions(overlay, is.key, list.map((c) => c.origin));
      });
      refresh();
      toast(`Đã thêm ${n} câu hỏi gợi ý vào kế hoạch`);
      return true;
    }
    if (t.closest('[data-pick-none]')) {
      overlay.picked = {};
      refresh();
      toast('Đã đưa các câu hỏi về lại danh sách gợi ý (câu tự thêm vẫn giữ)');
      return true;
    }
    const box = t.closest('[data-goiy]');
    if (!box) return false;
    const key = box.dataset.goiy;
    const is = plan.issues.find((x) => x.key === key);
    const sa = t.closest('[data-sq-all], [data-sq-hi]');
    if (sa) {
      const list = is.goiY.filter((c) => sa.matches('[data-sq-all]') || c.priority === 'high');
      pickQuestions(overlay, key, list.map((c) => c.origin));
      openGoiY.set(key, false);
      refresh();
      toast(`Đã thêm ${list.length} câu hỏi vào kế hoạch`);
      return true;
    }
    const li = t.closest('[data-sq]');
    if (!li) return false;
    const origin = li.dataset.sq;
    const c = is.goiY.find((x) => x.origin === origin);
    if (t.closest('[data-sq-add]')) {
      pickQuestions(overlay, key, [origin]);
      openGoiY.set(key, true);
      refresh();
      toast('Đã thêm vào kế hoạch');
      return true;
    }
    if (t.closest('[data-sq-x]')) {
      if (c?.src === 'ai') overlay.ai[key] = (overlay.ai[key] || []).filter((x) => x !== origin);
      else overlay.removed.push(origin);
      openGoiY.set(key, true);
      refresh();
      toast('Đã bỏ gợi ý');
      return true;
    }
    if (t.closest('[data-sq-edit]')) {
      const tx = li.querySelector('.lg-sq-text');
      tx.innerHTML = `<textarea class="textarea" rows="2" aria-label="Sửa câu hỏi gợi ý">${escapeHtml(c.text)}</textarea><div class="inline" style="margin-top:6px"><button class="btn btn-sm btn-primary" type="button" data-sq-save>${icon('plus', 'ic-sm')}Lưu &amp; thêm vào kế hoạch</button><button class="btn btn-sm btn-ghost" type="button" data-sq-cancel>Hủy</button></div>`;
      const ta = tx.querySelector('textarea');
      attachSuggest(ta, (v) => questionSuggestions(v, suggestCtx()));
      ta.focus();
      tx.querySelector('[data-sq-cancel]').addEventListener('click', refresh);
      tx.querySelector('[data-sq-save]').addEventListener('click', () => {
        const v = ta.value.trim();
        if (!v) return warnMissing('Chưa nhập nội dung câu hỏi', ta);
        if (c.src === 'ai') {
          overlay.ai[key] = (overlay.ai[key] || []).map((x) => (x === origin ? v : x));
          pickQuestions(overlay, key, [v]);
        } else {
          overlay.edited[origin] = v;
          pickQuestions(overlay, key, [origin]);
        }
        openGoiY.set(key, true);
        refresh();
        toast('Đã sửa và thêm vào kế hoạch');
      });
      return true;
    }
    return false;
  }

  /** Ngữ cảnh gợi ý khi nhập câu hỏi: dấu hiệu định tội, hành vi, người trong hồ sơ. */
  function suggestCtx() {
    const people = [...new Set(casesRepo.list((c) => (c.toiDanh || []).includes(String(sel.dieu))).flatMap((c) => (c.persons || []).map((p) => p.hoTen)))].slice(0, 6);
    return { signs: plan?.crime?.dauHieu || [], acts: (plan?.hanhVi || []).map((h) => h.ten), people };
  }
  function bindSuggestInputs(host) {
    $$('.lg-add input', host).forEach((el) => attachSuggest(el, (v) => questionSuggestions(v, suggestCtx())));
  }

  function removeQuestion(key, q, silent) {
    if (q.local) overlay.added[key] = (overlay.added[key] || []).filter((t) => t !== q.text);
    else if (q.src === 'ai') overlay.ai[key] = (overlay.ai[key] || []).filter((t) => t !== q.text);
    else if (q.src === 'tuy-chinh' && !silent) customBank.remove(plan.crime.dieu, key, q.text);
    else if (q.src === 'hoc' && !silent) learnedBank.forget(plan.crime.dieu, key, q.text);
    else if (!silent) overlay.removed.push(q.editedFrom || q.text);
  }

  async function aiMore() {
    if (!ctx.hasAI('legal')) {
      toast(ctx.can('legal.ai') ? 'Cần thêm API key AI trong Cài đặt để dùng gợi ý AI' : 'Phân hệ Tố tụng đang ở chế độ ngoại tuyến. Liên hệ quản trị để được cấp quyền dùng AI trực tuyến.', { type: 'info', timeout: 4500 });
      return;
    }
    const btn = $('[data-ai-more]', main);
    btn.disabled = true;
    btn.innerHTML = `${icon('refresh', 'ic-sm spin')}Đang phân tích…`;
    try {
      const { provider, apiKey, model } = ctx.ai('legal');
      const issues = plan.issues.map((i) => `- [${i.key}] ${i.tieuDe}: ${i.cauHoi.length} câu`).join('\n');
      const out = await streamClaude({
        provider,
        apiKey,
        model,
        system: INVESTIGATOR_SYSTEM,
        cache: true,
        messages: [{ role: 'user', content: `Tội danh: ${edLabel(plan.crime.dieu)} — ${T(plan.crime)}\nHành vi: ${plan.hanhVi.map((h) => h.ten).join('; ')}\nĐối tượng lấy lời khai: ${plan.role.ten}\nCác vấn đề hiện có:\n${issues}\n\nĐề xuất bổ sung 6–10 câu hỏi chuyên sâu, sắc bén (đặc biệt về thủ đoạn che giấu, dòng tiền, chứng cứ điện tử, kiến thức chuyên ngành) chưa có trong bộ câu hỏi. Chỉ trả về JSON: {"cauHoi":[{"issueKey":"key vấn đề phù hợp nhất","text":"câu hỏi"}]}` }],
      });
      const j = extractJson(out);
      const list = (j?.cauHoi || []).filter((x) => x.text);
      const keys = plan.issues.map((i) => i.key);
      list.forEach((x) => {
        const k = keys.includes(x.issueKey) ? x.issueKey : keys.find((kk) => kk.startsWith('hv-')) || keys[0];
        overlay.ai[k] = [...(overlay.ai[k] || []), x.text];
      });
      refresh();
      toast(isPickMode(overlay) ? `AI đã gợi ý thêm ${list.length} câu hỏi — xem trong mục “Câu hỏi gợi ý” của từng vấn đề` : `AI đã gợi ý thêm ${list.length} câu hỏi`);
    } catch (err) {
      toast(err.message, { type: 'error', timeout: 5000 });
    } finally {
      btn.disabled = false;
      btn.innerHTML = `${icon('sparkles', 'ic-sm')}AI gợi ý thêm`;
    }
  }

  /** Thêm / sửa hành vi vi phạm do người dùng tự định nghĩa. */
  function actDialog(crime, act = null) {
    const lines = (v) => String(v || '').split('\n').map((x) => x.replace(/^\s*[-•\d.)]+\s*/, '').trim()).filter(Boolean);
    ctx.modal(
      `<button class="btn btn-ghost btn-sm btn-icon modal-close" type="button" aria-label="Đóng" data-close>${icon('x')}</button>
      <h2 class="modal-title">${act ? 'Sửa hành vi' : 'Thêm hành vi vi phạm'}</h2>
      <p class="hint" style="margin-bottom:14px">Điều ${D(crime.dieu)} — ${escapeHtml(T(crime))}. Hành vi tự thêm được lưu trên máy, theo tài khoản của bạn.</p>
      <form class="auth-form" data-f>
        <div class="field"><label for="act-ten">Tên hành vi</label><input class="input" id="act-ten" name="ten" required value="${escapeHtml(act?.ten || '')}" placeholder="VD: Lập hồ sơ khống để rút tiền tạm ứng" /></div>
        <div class="field"><label for="act-q">Câu hỏi đặc thù (mỗi dòng một câu)</label><textarea class="textarea" rows="6" id="act-q" name="cauHoi">${escapeHtml((act?.cauHoi || []).join('\n'))}</textarea></div>
        <div class="field"><label for="act-tl">Tài liệu cần thu thập (mỗi dòng một mục)</label><textarea class="textarea" rows="3" id="act-tl" name="taiLieu">${escapeHtml((act?.taiLieu || []).join('\n'))}</textarea></div>
        <div class="modal-actions"><button class="btn btn-ghost" type="button" data-act-ai>${icon('sparkles', 'ic-sm')}Gợi ý câu hỏi</button><span class="spacer"></span><button class="btn" type="button" data-close>Hủy</button><button class="btn btn-primary" type="submit">${icon('save', 'ic-sm')}Lưu hành vi</button></div>
      </form>`,
      {
        label: act ? 'Sửa hành vi' : 'Thêm hành vi',
        onMount(box, close) {
          const form = box.querySelector('[data-f]');
          const aiBtn = box.querySelector('[data-act-ai]');
          aiBtn.addEventListener('click', async () => {
            const ten = form.ten.value.trim();
            if (!ten) {
              form.ten.focus();
              return toast('Nhập tên hành vi trước', { type: 'error' });
            }
            let list;
            if (ctx.hasAI('legal')) {
              aiBtn.disabled = true;
              aiBtn.innerHTML = `${icon('refresh', 'ic-sm spin')}Đang gợi ý…`;
              try {
                const { provider, apiKey, model } = ctx.ai('legal');
                const out = await streamClaude({
                  provider,
                  apiKey,
                  model,
                  system: INVESTIGATOR_SYSTEM,
                  cache: true,
                  messages: [{ role: 'user', content: `Tội danh: ${edLabel(crime.dieu)} — ${T(crime)}\nHành vi vi phạm cần làm rõ: ${ten}\nĐối tượng lấy lời khai: ${getRole(sel.roleId).ten}\nĐề xuất 6–10 câu hỏi đặc thù bám sát hành vi này và 3–5 tài liệu cần thu thập. Chỉ trả về JSON: {"cauHoi":["..."],"taiLieu":["..."]}` }],
                });
                const j = extractJson(out) || {};
                list = { cauHoi: (j.cauHoi || []).filter(Boolean), taiLieu: (j.taiLieu || []).filter(Boolean) };
              } catch (err) {
                toast(err.message, { type: 'error', timeout: 5000 });
              } finally {
                aiBtn.disabled = false;
                aiBtn.innerHTML = `${icon('sparkles', 'ic-sm')}Gợi ý câu hỏi`;
              }
            } else {
              const t = ten.charAt(0).toLowerCase() + ten.slice(1);
              list = {
                cauHoi: [
                  `Anh/chị trình bày cụ thể việc ${t}: thời gian, địa điểm, cách thức thực hiện?`,
                  `Ai chỉ đạo, ai cùng tham gia việc ${t}; vai trò của từng người?`,
                  `Việc ${t} nhằm mục đích gì; lợi ích thu được là gì, ai được hưởng?`,
                  `Việc ${t} đã gây ra hậu quả, thiệt hại gì; giá trị cụ thể?`,
                  `Những tài liệu, chứng từ, dữ liệu điện tử nào phản ánh việc ${t}; hiện ai lưu giữ?`,
                  `Có ai biết hoặc chứng kiến việc ${t} không?`,
                ],
                taiLieu: [`Tài liệu, chứng từ liên quan đến việc ${t}`, 'Dữ liệu điện tử, tin nhắn, thư điện tử liên quan'],
              };
              toast('Đã tạo gợi ý ngoại tuyến (không dùng AI)', { type: 'info' });
            }
            if (!list) return;
            const merge = (el, xs) => (el.value = [...new Set([...lines(el.value), ...xs])].join('\n'));
            merge(form.cauHoi, list.cauHoi);
            merge(form.taiLieu, list.taiLieu);
          });
          form.addEventListener('submit', (e) => {
            e.preventDefault();
            const ten = form.ten.value.trim();
            if (!ten) return warnMissing('Chưa nhập tên hành vi', form.ten);
            const rec = customActs.save(crime.dieu, { ...(act || {}), ten, cauHoi: lines(form.cauHoi.value), taiLieu: lines(form.taiLieu.value) });
            if (!sel.hanhViIds.includes(rec.id)) sel.hanhViIds = [...sel.hanhViIds, rec.id];
            persistSel();
            close();
            renderMain();
            toast(act ? 'Đã cập nhật hành vi' : 'Đã thêm hành vi — hệ thống tự sinh vấn đề cần làm rõ');
          });
        },
      },
    );
  }

  function caseOptions(selected = '') {
    return `<option value="">— Không gắn hồ sơ —</option>${casesRepo
      .list()
      .map((c) => `<option value="${c.id}" ${c.id === selected ? 'selected' : ''}>${escapeHtml(c.ten)}${c.soHoSo ? ` (${escapeHtml(c.soHoSo)})` : ''}</option>`)
      .join('')}`;
  }

  function snapshot() {
    return { dieu: sel.dieu, hanhViIds: sel.hanhViIds, dinhKhung: sel.dinhKhung, roleId: sel.roleId, lienQuan: sel.lienQuan || [], overlay };
  }

  function savePlanDialog() {
    const existing = editingPlanId ? plansRepo.get(editingPlanId) : null;
    ctx.modal(
      `<h2 class="modal-title">${existing ? 'Cập nhật kế hoạch hỏi' : 'Lưu kế hoạch hỏi'}</h2>
       <form class="auth-form" data-f>
         <div class="field"><label for="pl-title">Tên kế hoạch</label><input class="input" id="pl-title" name="title" value="${escapeHtml(existing?.title || `Điều ${D(plan.crime.dieu)} — ${plan.role.ten.split('/')[0].trim()}`)}" /></div>
         <div class="field"><label for="pl-case">Gắn vào hồ sơ vụ án</label><select class="select" id="pl-case" name="caseId">${caseOptions(existing?.caseId)}</select></div>
         <div class="modal-actions"><button class="btn" type="button" data-close>Hủy</button><button class="btn btn-primary" type="submit">${icon('save', 'ic-sm')}Lưu</button></div>
       </form>`,
      {
        label: 'Lưu kế hoạch',
        onMount(box, close) {
          box.querySelector('[data-f]').addEventListener('submit', (e) => {
            e.preventDefault();
            const f = Object.fromEntries(new FormData(e.target));
            const rec = plansRepo.save({ ...(existing || {}), ...snapshot(), title: f.title.trim() || 'Kế hoạch hỏi', caseId: f.caseId || null, stats: plan.stats });
            editingPlanId = rec.id;
            history.replaceState(null, '', `#legal/plan/${rec.id}`);
            close();
            toast('Đã lưu kế hoạch hỏi');
            $('[data-save-plan]', main).innerHTML = `${icon('save', 'ic-sm')}Cập nhật kế hoạch`;
          });
        },
      },
    );
  }

  function startDialog() {
    const cases = casesRepo.list();
    ctx.modal(
      `<h2 class="modal-title">Ghi lời khai theo kế hoạch</h2>
       <p class="hint" style="margin-bottom:14px">${escapeHtml(plan.role.ten)} · Điều ${D(plan.crime.dieu)} · ${plan.stats.questions} câu hỏi</p>
       <form class="auth-form" data-f>
         <div class="field"><label for="st-case">Hồ sơ vụ án</label><select class="select" id="st-case" name="caseId">${caseOptions(cases[0]?.id || '')}</select></div>
         <div class="field"><label for="st-person">Người khai</label><select class="select" id="st-person" name="personId"></select></div>
         <div class="field" data-new-name><label for="st-name">Họ tên người khai</label><input class="input" id="st-name" name="hoTen" placeholder="Có thể bổ sung sau" /></div>
         ${isPickMode(overlay) && plan.stats.suggestions ? `<label class="check"><input type="checkbox" name="pickAll" ${plan.stats.questions ? '' : 'checked'} />Đưa cả ${plan.stats.suggestions} câu hỏi gợi ý chưa chọn vào kế hoạch${plan.stats.questions ? '' : ' (kế hoạch đang trống)'}</label>` : ''}
         <label class="check"><input type="checkbox" name="prefill" />Đưa sẵn các câu hỏi trong kế hoạch vào biên bản (chưa trả lời)</label>
         <div class="modal-actions"><button class="btn" type="button" data-close>Hủy</button><button class="btn btn-primary" type="submit">${icon('message', 'ic-sm')}Bắt đầu ghi</button></div>
       </form>`,
      {
        label: 'Bắt đầu ghi lời khai',
        onMount(box, close) {
          const caseSel = box.querySelector('[name="caseId"]');
          const personSel = box.querySelector('[name="personId"]');
          const nameField = box.querySelector('[data-new-name]');
          const fillPersons = () => {
            const c = casesRepo.get(caseSel.value);
            const persons = c?.persons || [];
            personSel.innerHTML = `<option value="">— Người khai mới —</option>${persons.map((p) => `<option value="${p.id}" ${p.roleId === sel.roleId ? 'selected' : ''}>${escapeHtml(p.hoTen)} (${escapeHtml(getRole(p.roleId).ten.split('/')[0])})</option>`).join('')}`;
            nameField.hidden = !!personSel.value;
          };
          caseSel.addEventListener('change', fillPersons);
          personSel.addEventListener('change', () => (nameField.hidden = !!personSel.value));
          fillPersons();
          box.querySelector('[data-f]').addEventListener('submit', (e) => {
            e.preventDefault();
            const f = Object.fromEntries(new FormData(e.target));
            if (f.pickAll) {
              plan.issues.forEach((is) => pickQuestions(overlay, is.key, (is.goiY || []).map((c) => c.origin)));
              refresh();
            }
            const caseItem = casesRepo.get(f.caseId);
            const person = caseItem?.persons?.find((p) => p.id === f.personId) || null;
            const rec = newRecord({ caseItem, person, roleId: sel.roleId, plan, settings: ctx.settings() });
            rec.roleId = person?.roleId || sel.roleId;
            if (!person && f.hoTen) rec.nguoiKhai.hoTen = f.hoTen.trim();
            rec.lan = recordsRepo.list((r) => r.caseId && r.caseId === rec.caseId && r.personId && r.personId === rec.personId).length + 1;
            if (editingPlanId) rec.planId = editingPlanId;
            if (f.prefill) prefillQa(rec, uid);
            const saved = recordsRepo.save(rec);
            close();
            ctx.navigate(`#interview/${saved.id}`);
          });
        },
      },
    );
  }

  root.addEventListener('click', (e) => {
    if (e.target.closest('[data-wizard]')) renderWizard(wizardState()?.step);
  });

  renderTree();
  if (params[0] === 'vu-viec') renderWizard();
  else renderMain();
  // Đổi bộ luật: vẽ lại cây và điều đang xem (không đổi khi đang ở Phân tích vụ việc).
  const offEd = onEdition(() => {
    renderTree($('[data-q]', root)?.value || '');
    if (sel.dieu && findCrime(sel.dieu) && !$('.wz', root)) {
      renderMain();
      panes.label('main', `Điều ${D(sel.dieu)}`);
    }
  });
  return () => {
    offEd();
    treeCtl?.destroy();
  };
}
