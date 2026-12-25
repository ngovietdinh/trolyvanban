// Khung "Gợi ý nghiên cứu, áp dụng" (Cây hỏi đáp, trang điều BLHS, Thư viện, hồ sơ vụ án) và khung mẫu văn bản của từng điều
// Bộ luật Tố tụng hình sự. Quy tắc ở legal/apply-guide.js; phần này chỉ hiển thị và dựng đường dẫn mở mẫu.
import { icon, escapeHtml } from '../ui.js';
import { findCrime, ALL_CRIMES } from '../legal/engine.js';
import { loadCatalog, loadTitles, loadRelated, todayIso } from '../legal/library.js';
import { loadMap, loadVersion, mapNumber, frameSummary, penaltyText } from '../legal/law-versions.js';
import { TT, CTN, MAU_DEN, ANQG, LOAI_TOI, DIEU_CHUNG, loadMauDieu, mauBySo, mauOfDieu, dieuOfMau, crimeGuide, fieldGuide, xuPhatOf, khungOf } from '../legal/apply-guide.js';
import { docHref, relatedTable } from './thu-vien.js';

const FAM_2015 = new Set(['blhs-2015', 'blhs-2015-2017']);
const enc = encodeURIComponent;
const NGAN = { [TT]: 'BLTTHS', [CTN]: 'Luật Tư pháp người chưa thành niên', 'blhs-2015': 'BLHS', 'blhs-2026': 'BLHS 2026', xlvphc: 'Luật Xử lý vi phạm hành chính', 'xlvphc-2026': 'Luật Xử lý vi phạm hành chính 2026' };

/** Mở mẫu, mang theo tội danh, nhóm chuyên môn, hồ sơ để tự điền. */
export function mauHref(id, { dieu = '', cm = '', vu = '' } = {}) {
  const q = [dieu && `dieu=${enc(dieu)}`, cm && `cm=${enc(cm)}`, vu && `vu=${enc(vu)}`].filter(Boolean).join('&');
  return `#forms/${id}${q ? `?${q}` : ''}`;
}

/** Nhắc phạm vi áp dụng của mẫu (BLTTHS 2015). */
export function mauDenHtml(day = todayIso()) {
  return day > MAU_DEN
    ? `<p class="note warn">${icon('alert', 'ic-sm')}<span>Bộ luật Tố tụng hình sự 2015 đã hết hiệu lực từ 01/03/2027. Mẫu TT 128/2025/TT-BCA và số điều dưới đây soạn theo Bộ luật cũ: đối chiếu Bộ luật mới và thông tư thay thế trước khi dùng.</span></p>`
    : '';
}

const loadAll = () => Promise.all([loadMauDieu(), loadCatalog(), loadTitles(), loadRelated()]).then(([data, cat, titles, rel]) => ({ data, cat, titles, rel, so: mauBySo(data) }));

function canHtml(d, can) {
  const by = [];
  for (const [law, so] of can) {
    const g = by.find((x) => x.law === law);
    if (g) g.so.push(so);
    else by.push({ law, so: [so] });
  }
  const ten = (law, so) => (d.titles[law] || []).find((x) => x[0] === so)?.[1] || '';
  return by
    .map(({ law, so }) => {
      const doc = d.cat.byId.get(law);
      const a = so.map((x) => `<a href="${doc ? docHref(doc, x) : `#thu-vien/vb/${law}/${enc(x)}`}" title="${escapeHtml(`Điều ${x}. ${ten(law, x)}`)}">${escapeHtml(x)}</a>`).join('<span class="ag-phay">, </span>');
      return `<span class="ag-can">Điều ${a} ${escapeHtml(NGAN[law] || doc?.ten || '')}</span>`;
    })
    .join(' ');
}
function mauHtml(d, soList, q, done) {
  const l = soList.map((so) => d.so.get(so)).filter(Boolean);
  if (!l.length) return '<span class="muted">—</span>';
  return `<ul class="ag-mau">${l.map((m) => `<li><a href="${mauHref(m.id, q)}"><b>${escapeHtml(m.so)}</b><span>${escapeHtml(m.ten)}${done?.has(m.id) ? ' <em>đã lập</em>' : ''}</span></a></li>`).join('')}</ul>`;
}
const rowsHtml = (d, rows, q, done) =>
  `<div class="tt-table-wrap"><table class="cf-table ag-table"><thead><tr><th>Việc cần xem xét</th><th>Căn cứ</th><th>Mẫu TT 128/2025</th></tr></thead><tbody>${rows
    .map((r) => `<tr><td>${escapeHtml(r.viec)}${r.ds ? `<ul class="ag-ds">${r.ds.map((x) => `<li>${escapeHtml(x)}</li>`).join('')}</ul>` : ''}</td><td>${canHtml(d, r.can)}</td><td>${mauHtml(d, r.mau, { ...q, cm: r.soan || q.cm }, done)}</td></tr>`)
    .join('')}</tbody></table></div>`;

/** Đủ các hình phạt chính của khung: "phạt tiền, cải tạo không giam giữ đến 3 năm, tù 6 tháng – 3 năm". */
function hinhPhat(p) {
  const co = p.tuMax || p.chungThan || p.tuHinh;
  const l = [p.phatTien && 'phạt tiền', co && p.caiTaoMax && penaltyText({ caiTaoMax: p.caiTaoMax }), (co || !p.phatTien || p.caiTaoMax) && penaltyText({ ...p, phatTien: 0 })];
  return l.filter(Boolean).join(', ');
}

/** Khoản → khung hình phạt, loại tội phạm, thời hạn điều tra, tạm giam. */
function khungHtml(khung, dieu) {
  if (!khung.length) return '';
  const co = (id) => khung.some((f) => f.loai === id);
  const note = [
    co('dbnt') && 'Tội phạm đặc biệt nghiêm trọng: hết thời hạn gia hạn điều tra, Viện trưởng Viện kiểm sát nhân dân tối cao có thể gia hạn thêm một lần không quá 04 tháng (khoản 3 Điều 172).',
    ANQG.has(String(dieu)) && 'Tội xâm phạm an ninh quốc gia: Viện trưởng Viện kiểm sát nhân dân tối cao có quyền gia hạn thêm (khoản 3 Điều 172, khoản 5 Điều 173).',
  ].filter(Boolean);
  return `<div class="tt-table-wrap"><table class="cf-table ag-khung"><thead><tr><th>Khoản</th><th>Hình phạt</th><th>Loại tội phạm</th><th>Thời hạn điều tra</th><th>Thời hạn tạm giam</th></tr></thead><tbody>${khung
    .map((f) => {
      const l = LOAI_TOI[f.loai];
      return `<tr><td>${f.k ? `Khoản ${f.k}` : 'Cả điều'}</td><td>${escapeHtml(hinhPhat(f.p))}</td><td>${l.ten}</td><td>${l.dt}<small>Gia hạn ${l.gdt}</small></td><td>${l.tg}<small>Gia hạn ${l.gtg}</small></td></tr>`;
    })
    .join('')}</tbody></table></div>
    <p class="hint">Theo Điều 9 BLHS, <a href="#thu-vien/vb/${TT}/172">Điều 172</a>, <a href="#thu-vien/vb/${TT}/173">Điều 173</a> BLTTHS 2015. ${note.join(' ')}</p>`;
}

/** Nội dung khung gợi ý của một tội danh. o: { so (số điều để hiện), vu (id hồ sơ), done (Set id mẫu đã lập), open } */
export function crimeGuideHtml(d, crime, article, o = {}) {
  const G = crimeGuide(crime, article, { law: o.law });
  // Phân loại tội phạm ở Điều 9 là của BLHS 2015 trở đi: BLHS 1985, 1999 không hiện bảng thời hạn.
  if (/^blhs-(1985|1999)/.test(o.law || '')) G.khung = [];
  const xp = xuPhatOf(crime.dieu, d.rel);
  const q = { dieu: crime.dieu, vu: o.vu || '' };
  const fold = (ten, n, html, open) => `<details class="ag-grp"${open ? ' open' : ''}><summary>${escapeHtml(ten)}${n ? ` <small>${n}</small>` : ''}</summary>${html}</details>`;
  return `${mauDenHtml()}
    ${G.khung.length ? fold('Khung hình phạt và thời hạn', '', khungHtml(G.khung, crime.dieu), true) : ''}
    ${G.nhom.map((g) => fold(g.ten, `${g.rows.length} việc`, rowsHtml(d, g.rows, q, o.done), o.open)).join('')}
    ${xp.length ? fold('Đối chiếu với xử phạt hành chính', `${xp.length} nghị định`, `<p class="hint">Hành vi chưa đủ dấu hiệu của khoản 1 thì đối chiếu mức xử phạt hành chính cùng lĩnh vực. Điều nêu dưới đây do phần mềm chọn, đọc nguyên văn trước khi viện dẫn.</p>${relatedTable(d.cat, d.titles, xp)}`, o.open) : ''}`;
}

/** Vẽ khung gợi ý vào box. Lỗi tải: để trống, trang chính vẫn dùng được. */
export async function fillGuide(box, crime, { article, title, alive = () => true, ...o } = {}) {
  if (!box) return;
  box.innerHTML = '';
  let d;
  try {
    d = await loadAll();
  } catch {
    return;
  }
  const art = article || (await baseArticle(crime.dieu));
  if (!alive() || !box.isConnected) return;
  box.innerHTML = `<section class="al-rel-sec tv-rel-sec ag-sec" data-no-law-link><h2>${icon('layers', 'ic-sm')}Gợi ý nghiên cứu, áp dụng ${escapeHtml(title)}</h2>
    <p class="hint">Việc nên xem xét, căn cứ và mẫu văn bản để Điều tra viên đối chiếu. Phần mềm gợi ý theo nội dung điều luật; người tiến hành tố tụng quyết định.</p>
    ${crimeGuideHtml(d, crime, art, o)}</section>`;
}
const baseArticle = (so) =>
  loadVersion('blhs-2015')
    .then((b) => b.articles.find((a) => a.so === String(so)) || null)
    .catch(() => null);

/** Trang đọc điều BLHS bất kỳ: đổi về số điều BLHS 2015 để tra, khung hình phạt lấy theo điều đang đọc. */
export async function guideForArticle(box, lawId, art, alive) {
  if (!box) return;
  let so = art.so;
  if (!FAM_2015.has(lawId)) {
    const map = await loadMap().catch(() => null);
    so = mapNumber(map, lawId, art.so, 'blhs-2015')?.so || '';
    if (!alive()) return;
  }
  const crime = so && findCrime(so);
  if (crime) fillGuide(box, crime, { article: art, law: lawId, title: `Điều ${art.so}`, alive });
}

/* ---------------- Thư viện: điều BLTTHS → mẫu; chuyên ngành → tội danh, việc cần làm ---------------- */
export async function fillMauOfDieu(box, law, so, alive) {
  if (!box || (law !== TT && law !== CTN)) return;
  const data = await loadMauDieu().catch(() => null);
  if (!data || !alive() || !box.isConnected) return;
  const l = mauOfDieu(data, law, so);
  if (!l.length) return;
  const chung = law === TT && DIEU_CHUNG.has(so);
  const list = `<ul class="ag-mau ag-mau-col">${l.map((m) => `<li><a href="${mauHref(m.id)}"><b>${escapeHtml(m.so)}</b><span>${escapeHtml(m.ten)}${m.tay ? ' <em>phần mềm gợi ý</em>' : ''}</span></a></li>`).join('')}</ul>`;
  box.innerHTML = `<section class="al-rel-sec ag-sec"><h2>${icon('clipboard', 'ic-sm')}Mẫu văn bản áp dụng Điều ${escapeHtml(so)} <small>${l.length} mẫu</small></h2>
    <p class="hint">${chung ? 'Điều chung về thẩm quyền, thể thức nên nhiều mẫu cùng ghi. ' : ''}Lấy từ phần căn cứ ghi trong mẫu ban hành kèm TT 128/2025/TT-BCA${l.some((m) => m.tay) ? '; mẫu không ghi căn cứ được nối theo tên, có chữ “phần mềm gợi ý”' : ''}.</p>
    ${mauDenHtml()}${chung ? `<details class="ag-grp"><summary>Xem ${l.length} mẫu</summary>${list}</details>` : list}</section>`;
}

/** Tab "Tội danh" và "Việc cần làm, mẫu" của một chuyên ngành. */
export async function fieldPanelHtml(lv, muc) {
  const [d, blhs] = await Promise.all([loadAll(), loadVersion('blhs-2015')]);
  const g = fieldGuide(lv.id, ALL_CRIMES);
  if (muc === 'viec') {
    return `<p class="hint">Việc riêng của lĩnh vực ${escapeHtml(lv.ten.toLocaleLowerCase('vi-VN'))}. Việc chung của mọi vụ án (nguồn tin, khởi tố, ngăn chặn, kết luận) xem ở từng tội danh. Mở mẫu 157, 178 từ đây có sẵn danh mục tài liệu, nội dung giám định để sửa.</p>${mauDenHtml()}${rowsHtml(d, g.rows, {})}`;
  }
  const chap = [];
  for (const c of g.toi) {
    const a = blhs.articles.find((x) => x.so === c.dieu);
    const key = a ? `Chương ${a.chuong}. ${a.chuongTen}` : c.chuong;
    let x = chap.find((y) => y.key === key);
    if (!x) chap.push((x = { key, items: [] }));
    x.items.push({ c, a });
  }
  return `<p class="hint">Tội danh trong BLHS 2015 thường gặp ở lĩnh vực này. Bấm tội danh để xem việc cần làm, văn bản chuyên ngành và mẫu.</p>
    <div class="tt-table-wrap"><table class="cf-table ag-toi"><thead><tr><th>Tội danh</th><th>Mức cao nhất</th><th class="num-r">Văn bản</th></tr></thead><tbody>${chap
      .map(
        (x) => `<tr class="cf-cap"><th colspan="3" scope="colgroup">${escapeHtml(x.key)}</th></tr>${x.items
          .map(({ c, a }) => {
            const f = khungOf(a);
            const max = a && (frameSummary(a)?.max?.p || f[f.length - 1]?.p);
            return `<tr><td><a href="#thu-vien/toi/${enc(c.dieu)}">Điều ${escapeHtml(c.dieu)}. ${escapeHtml(a?.ten || c.ten)}</a>${c.phapNhan ? '<small>Pháp nhân thương mại cũng chịu trách nhiệm hình sự</small>' : ''}</td><td>${escapeHtml(penaltyText(max))}</td><td class="num">${d.rel[c.dieu]?.length || 0}</td></tr>`;
          })
          .join('')}`,
      )
      .join('')}</tbody></table></div>`;
}
export const fieldCount = (lvId) => {
  const g = fieldGuide(lvId, ALL_CRIMES);
  return { toi: g?.toi.length || 0, viec: g?.rows.length || 0 };
};

/* ---------------- Trình điền mẫu: căn cứ của mẫu ---------------- */
export async function fillCanCuMau(box, id) {
  if (!box) return;
  const d = await loadAll().catch(() => null);
  if (!d || !box.isConnected || !d.data.mau[id]) return;
  const x = dieuOfMau(d.data, id);
  if (!x.rieng.length && !x.chung.length) return;
  const main = x.rieng.length ? x.rieng : x.chung;
  box.innerHTML = `<p>${x.tay ? 'Điều luật nên đọc (mẫu không ghi căn cứ, phần mềm gợi ý)' : 'Căn cứ ghi trong mẫu'}: ${canHtml(d, main)}${x.rieng.length && x.chung.length ? `. Điều chung: ${canHtml(d, x.chung)}` : ''}</p>${mauDenHtml()}`;
}
