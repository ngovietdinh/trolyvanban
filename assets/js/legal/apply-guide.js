// Gợi ý nghiên cứu, áp dụng cho Điều tra viên: từ một tội danh hoặc một chuyên ngành ra các việc cần xem xét, mỗi việc
// kèm căn cứ (điều của Bộ luật Tố tụng hình sự hoặc luật khác, mở được nguyên văn) và mẫu TT 128/2025/TT-BCA cần dùng.
// Quy tắc lấy từ nguyên văn điều luật: mức hình phạt, có phạt tiền / tịch thu, có hậu quả chết người, thương tích, thiệt hại…
// Nối mẫu ↔ điều luật dựng sẵn ở assets/data/mau-dieu.json (scripts/thu-vien/noi-mau.py). Phần mềm chỉ gợi ý, không kết luận.
import { EXPERTISE } from './expertise.js';
import { frameSummary } from './law-versions.js';
import { todayIso } from './library.js';

export const TT = 'bltths-2015';
export const CTN = 'tu-phap-nctn';
/** Hết ngày này BLTTHS 2015 thôi hiệu lực; mẫu TT 128/2025 soạn theo Bộ luật này. */
export const MAU_DEN = '2027-02-28';

/** Điều nói chung về thẩm quyền, thể thức: gần như mẫu nào cũng ghi, không dùng để gợi ý mẫu. */
export const DIEU_CHUNG = new Set(['34', '35', '36', '37', '38', '39', '40', '41', '42', '132', '133', '178']);

let mauP = null;
export function loadMauDieu() {
  if (!mauP) {
    mauP = fetch(new URL('../../data/mau-dieu.json', import.meta.url)).then((r) => {
      if (!r.ok) throw new Error(`Không tải được danh sách mẫu (${r.status})`);
      return r.json();
    });
    mauP.catch(() => (mauP = null));
  }
  return mauP;
}

/** Mẫu áp dụng một điều: [{ id, so, ten, nhom, tay }]. */
export function mauOfDieu(data, law, so) {
  const tay = new Set(data.tay);
  return (data.dieu[law]?.[so] || []).map((id) => ({ id, so: data.mau[id][0], ten: data.mau[id][1], nhom: data.mau[id][2], tay: tay.has(id) }));
}

/** Điều luật là căn cứ của một mẫu: { rieng: [[law, so]], chung: [...], tay }. */
export function dieuOfMau(data, id) {
  const all = Object.entries(data.dieu).flatMap(([law, m]) => Object.entries(m).filter(([, l]) => l.includes(id)).map(([so]) => [law, so]));
  const chung = ([law, so]) => law === TT && DIEU_CHUNG.has(so);
  return { rieng: all.filter((x) => !chung(x)), chung: all.filter(chung), tay: data.tay.includes(id) };
}

/** Mẫu theo số in trên mẫu ("27", "02A"). */
export function mauBySo(data) {
  return new Map(Object.entries(data.mau).map(([id, [so, ten, nhom]]) => [so, { id, so, ten, nhom }]));
}

const range = (s) =>
  s.split(' ').flatMap((x) => {
    const [a, b] = x.split('-');
    return b ? Array.from({ length: +b - +a + 1 }, (_, i) => String(+a + i)) : [a];
  });

/**
 * 15 chuyên ngành của Thư viện pháp luật ↔ điều BLHS 2015 (xếp theo khách thể của tội danh) và nhóm chuyên môn.
 * Một tội danh có thể thuộc nhiều lĩnh vực.
 */
export const LINH_VUC = {
  'to-tung': { toi: range('368-391'), nhom: ['tu-phap'] },
  'chuc-vu': { toi: range('353-366 219 229 230 337 338'), nhom: ['cong-vu', 'tai-chinh'] },
  'tai-chinh': { toi: range('174 175 179 198 202 205 217 217a 218-222 224 231'), nhom: ['tai-chinh', 'dau-thau', 'xay-dung'] },
  thue: { toi: range('200 203 204 223'), nhom: ['thue-hoa-don', 'tai-chinh'] },
  'ngan-hang': { toi: range('189 201 206-208 290 291 324'), nhom: ['ngan-hang', 'tai-chinh'] },
  'chung-khoan': { toi: range('209-212 174 290 324'), nhom: ['chung-khoan-bao-hiem', 'cntt'] },
  'bao-hiem': { toi: range('213-216'), nhom: ['chung-khoan-bao-hiem', 'tai-chinh'] },
  'hai-quan': { toi: range('188-193 195-198 217 217a 225 226'), nhom: ['hai-quan', 'so-huu-tri-tue'] },
  'moi-truong': { toi: range('227 232-239 242-246 309-312'), nhom: ['moi-truong', 'rung-sinh-vat'] },
  'dat-dai': { toi: range('218 219 224 228-230 298 343'), nhom: ['dat-dai', 'xay-dung'] },
  'an-ninh-mang': { toi: range('155 156 159 285-291 293 294 321 322 326 331 337 338'), nhom: ['cntt', 'an-ninh'] },
  'ma-tuy': { toi: range('247-256 256a 257-259'), nhom: ['ma-tuy'] },
  'giao-thong': { toi: range('260-263 265-275 277-284'), nhom: ['giao-thong', 'phap-y'] },
  'trat-tu': { toi: range('108-121 123-147 150-153 157 158 168-173 176-178 180-187 295-297 299-308 312-314 318-323 325 327-330 332-336 339-342 346-350'), nhom: ['hien-truong', 'phap-y', 'vu-khi', 'lao-dong-pccc', 'tai-lieu'] },
  'y-te': { toi: range('148 149 154 193 194 215 240 241 315 317'), nhom: ['y-duoc', 'thuc-pham'] },
};
export const linhVucOf = (dieu) => Object.keys(LINH_VUC).filter((k) => LINH_VUC[k].toi.includes(String(dieu)));

/** Tội pháp nhân thương mại phải chịu trách nhiệm: Điều 79 BLHS 2026 (BLHS 2015: cờ phapNhan của tội danh, theo Điều 76). */
export const PHAP_NHAN_2026 = new Set(
  range('132 133 145 157 170-181 183 186 187 190 193-195 197 198 200-202 210-212 217 219-224 229-232 234 236 237 239 280 281 284 285 288-291 308 316 346 354 355'),
);

/** Tội chỉ khởi tố theo khoản 1 khi có yêu cầu của bị hại (khoản 1 Điều 155 BLTTHS 2015). */
export const YEU_CAU_BI_HAI = new Set(range('134-136 138 139 141 143 155 156'));
/** Nhóm tội được áp dụng biện pháp điều tra tố tụng đặc biệt theo khoản 1 Điều 224 BLTTHS 2015. */
const DAC_BIET = { 'an ninh quốc gia': range('108-121'), 'ma túy': range('247-256 256a 257-259'), 'tham nhũng': range('353-359'), 'khủng bố': ['299'], 'rửa tiền': ['324'] };
export const ANQG = new Set(DAC_BIET['an ninh quốc gia']);
export const dacBietOf = (dieu) => Object.keys(DAC_BIET).find((k) => DAC_BIET[k].includes(String(dieu))) || '';

/** Hành vi tương ứng bị xử phạt hành chính theo NĐ 282/2025/NĐ-CP (an ninh, trật tự): điều BLHS → điều Nghị định. */
const XP_ANTT = Object.fromEntries(
  Object.entries({ 8: '134 155 318', 12: '304 305 306', 18: '172 173 174 176 178', 21: '347-350', 22: '337 338', 26: '330', 30: '247 249 250 255 256 256a', 32: '329', 34: '327 328', 36: '321 322', 37: '140 185', 43: '186' }).flatMap(([nd, b]) => range(b).map((x) => [x, nd])),
);

/** Nghị định xử phạt cùng lĩnh vực với tội danh: [[docId, [số điều]]]. rel: lien-quan.json. */
export function xuPhatOf(dieu, rel = {}) {
  const l = (rel[dieu] || []).filter(([id]) => id.startsWith('xp-') && id !== 'xp-antt').map(([id, sos]) => [id, sos]);
  const nd = XP_ANTT[dieu];
  const cu = (rel[dieu] || []).find(([id]) => id === 'xp-antt');
  if (nd || cu) l.unshift(['xp-antt', nd ? [nd] : cu[1]]);
  return l;
}

/* ---------------- Mức hình phạt → loại tội phạm, thời hạn ---------------- */
// Điều 9 BLHS; Điều 172, 173 BLTTHS 2015.
export const LOAI_TOI = {
  it: { ten: 'Ít nghiêm trọng', dt: '02 tháng', gdt: '1 lần, không quá 02 tháng', tg: '02 tháng', gtg: '1 lần, không quá 01 tháng' },
  nt: { ten: 'Nghiêm trọng', dt: '03 tháng', gdt: '2 lần: 03 tháng, 02 tháng', tg: '03 tháng', gtg: '1 lần, không quá 02 tháng' },
  rnt: { ten: 'Rất nghiêm trọng', dt: '04 tháng', gdt: '2 lần, mỗi lần 04 tháng', tg: '04 tháng', gtg: '1 lần, không quá 03 tháng' },
  dbnt: { ten: 'Đặc biệt nghiêm trọng', dt: '04 tháng', gdt: '3 lần, mỗi lần 04 tháng', tg: '04 tháng', gtg: '2 lần, mỗi lần 04 tháng' },
};
export function loaiOf(p) {
  if (!p) return '';
  if (p.tuHinh || p.chungThan || p.tuMax > 180) return 'dbnt';
  if (p.tuMax > 84) return 'rnt';
  if (p.tuMax > 36) return 'nt';
  return p.tuMax || p.caiTaoMax || p.phatTien ? 'it' : '';
}

/** Từng khoản có khung hình phạt: [{ k, p, loai }]. */
export function khungOf(article) {
  if (!article?.vb?.length) return [];
  let l = frameSummary(article)?.frames || [];
  // Điều không chia khoản (Điều 181, 184, 186…): cả điều là một khung.
  if (!l.length && !/^1\s*\./.test(article.vb[0])) l = (frameSummary({ ...article, vb: [`1. ${article.vb.join(' ')}`] })?.frames || []).map((f) => ({ ...f, k: '' }));
  return l.map((f) => ({ ...f, loai: loaiOf(f.p) })).filter((f) => f.loai);
}
const khoan = (l) => {
  const ks = l.map((f) => f.k).filter(Boolean);
  return ks.length ? `khoản ${ks.join(', ')}` : 'điều này';
};

/* ---------------- Gợi ý theo tội danh ---------------- */
const row = (viec, can, mau = [], extra = {}) => ({ viec, can: can.map((c) => (Array.isArray(c) ? c : [TT, c])), mau, ...extra });
const has = (crime, ...ids) => ids.some((x) => (crime.chuyenMon || []).includes(x));

/** Luật Xử lý vi phạm hành chính áp dụng tại một ngày: điều về chuyển hồ sơ có dấu hiệu tội phạm. */
export const xlvphcAt = (day = todayIso()) => (day < '2028-01-01' ? [['xlvphc', '62'], ['xlvphc', '63']] : [['xlvphc-2026', '51']]);

/**
 * Việc cần xem xét cho một tội danh. crime: tội danh (engine.js); article: nguyên văn điều đang áp dụng ({ so, vb }) của bộ luật law;
 * trả về { khung, nhom: [{ id, ten, rows: [{ viec, can: [[văn bản, điều]], mau: [số mẫu], soan?: nhóm chuyên môn, ds?: [chi tiết] }] }] }.
 */
export function crimeGuide(crime, article, { day = todayIso(), law = 'blhs-2015' } = {}) {
  const dieu = String(crime.dieu);
  const text = (article?.vb || []).join('\n');
  const phapNhan = law === 'blhs-2026' ? PHAP_NHAN_2026.has(String(article?.so)) : !!crime.phapNhan;
  const khung = khungOf(article);
  const nang = khung.filter((f) => f.p.tuMax >= 240 || f.p.chungThan || f.p.tuHinh);
  const it = khung.filter((f) => f.loai === 'it');
  const chet = /làm chết|chết \d+ người|chết người/iu.test(text) || (+dieu >= 123 && +dieu <= 131);
  const thuong = /tổn thương cơ thể|thương tích/iu.test(text);
  const taiSan = /trị giá|giá trị|thiệt hại về tài sản|thiệt hại tài sản|thu lợi bất chính/iu.test(text);
  const phat = [/phạt tiền/iu.test(text) && 'phạt tiền', /tịch thu/iu.test(text) && 'tịch thu tài sản'].filter(Boolean).join(' và ');
  const db = dacBietOf(dieu);
  const dienTu = has(crime, 'cntt', 'ma-tuy', 'tai-chinh', 'ngan-hang', 'chung-khoan-bao-hiem', 'an-ninh', 'thue-hoa-don') || dieu === '174';
  const chuyen = (crime.chuyenMon || []).filter((k) => EXPERTISE[k]);
  const batBuoc = [
    chet && 'nguyên nhân chết người (khoản 3)',
    thuong && 'tính chất thương tích, mức độ tổn hại sức khỏe (khoản 4)',
    (has(crime, 'ma-tuy') || (+dieu >= 304 && +dieu <= 306) || ['207', '309', '311'].includes(dieu)) && `${dieu === '207' ? 'tiền giả' : has(crime, 'ma-tuy') ? 'chất ma túy' : +dieu < 309 ? 'vũ khí quân dụng, vật liệu nổ' : dieu === '309' ? 'chất phóng xạ' : 'chất cháy, chất độc'} (khoản 5)`,
    dieu === '235' && 'mức độ ô nhiễm môi trường (khoản 6)',
  ].filter(Boolean);

  const nhom = [
    {
      id: 'nguon-tin',
      ten: 'Tiếp nhận nguồn tin, khởi tố',
      rows: [
        row('Tiếp nhận, phân công giải quyết nguồn tin về tội phạm. Thời hạn 20 ngày, phức tạp thì không quá 02 tháng; hết hạn mà chưa xong thì đề nghị Viện kiểm sát gia hạn', ['145', '146', '147'], ['01', '06', '17']),
        YEU_CAU_BI_HAI.has(dieu) && row('Khoản 1 chỉ được khởi tố khi có yêu cầu của bị hại hoặc người đại diện của bị hại', ['155'], ['140']),
        row('Đủ căn cứ xác định có dấu hiệu tội phạm thì khởi tố vụ án; không có thì ra quyết định không khởi tố và thông báo', ['143', '154', '157', '158'], ['27', '22', '23']),
        row('Đủ căn cứ xác định người đã thực hiện hành vi thì khởi tố bị can, gửi Viện kiểm sát phê chuẩn', ['179'], ['52', '55']),
        row('Hồ sơ do cơ quan hành chính chuyển đến, hoặc không khởi tố nhưng có vi phạm hành chính: chuyển hồ sơ đúng thủ tục', xlvphcAt(day), []),
      ],
    },
    {
      id: 'ngan-chan',
      ten: 'Thời hạn điều tra, biện pháp ngăn chặn',
      rows: [
        row('Theo dõi thời hạn điều tra; đề nghị gia hạn chậm nhất 10 ngày trước khi hết hạn', ['172'], ['63']),
        row('Tạm giam chỉ khi có căn cứ của Điều 119; đề nghị gia hạn chậm nhất 10 ngày trước khi hết hạn', ['119', '173'], ['80', '81', '83']),
        row('Chưa cần tạm giam thì xem xét bảo lĩnh, cấm đi khỏi nơi cư trú, tạm hoãn xuất cảnh', ['121', '123', '124'], ['85', '87', '91']),
        nang.length && row(`Bắt buộc có người bào chữa khi truy cứu theo ${khoan(nang)} (mức cao nhất từ 20 năm tù trở lên): chỉ định nếu họ không mời`, ['76'], ['242']),
        it.length && row(`Xem xét thủ tục rút gọn khi thuộc ${khoan(it)} và đủ bốn điều kiện của Điều 456`, ['456', '457'], ['258']),
      ],
    },
    {
      id: 'chung-cu',
      ten: 'Thu thập chứng cứ',
      rows: [
        (chet || has(crime, 'hien-truong', 'giao-thong', 'moi-truong', 'lao-dong-pccc', 'rung-sinh-vat')) && row('Khám nghiệm hiện trường, vẽ sơ đồ, chụp ảnh; báo Viện kiểm sát trước để cử Kiểm sát viên', ['201'], ['163', '167', '169']),
        has(crime, 'giao-thong') && row('Khám phương tiện liên quan đến tai nạn', ['201'], ['165']),
        chet && row('Có người chết: khám nghiệm tử thi do giám định viên pháp y tiến hành, Điều tra viên chủ trì', ['202'], ['174']),
        (thuong || has(crime, 'phap-y')) && row('Xem xét dấu vết trên thân thể, do người cùng giới tiến hành', ['203'], ['175']),
        row('Yêu cầu cơ quan, tổ chức, cá nhân cung cấp chứng cứ, tài liệu, dữ liệu điện tử', ['88'], ['157', '135']),
        row('Khám xét, tạm giữ, niêm phong đồ vật, tài liệu liên quan', ['192', '193', '195', '198', '90'], ['127', '129', '148', '150']),
        dienTu && row('Thu giữ phương tiện điện tử, sao lưu dữ liệu, niêm phong ngay; phục hồi, giám định chỉ làm trên bản sao', ['99', '107', '196'], ['150', '178']),
        row('Hỏi cung bị can, lấy lời khai người làm chứng, bị hại; đối chất, nhận dạng khi lời khai mâu thuẫn', ['183', '186', '188', '189', '190'], ['139', '140', '141', '142']),
        db
          ? row(`Tội phạm về ${db} thuộc trường hợp có thể áp dụng biện pháp điều tra tố tụng đặc biệt, sau khi đã khởi tố vụ án`, ['223', '224', '225'], ['216', '218'])
          : khung.some((f) => f.loai === 'dbnt') && row(`Biện pháp điều tra tố tụng đặc biệt chỉ xem xét khi phạm tội có tổ chức thuộc ${khoan(khung.filter((f) => f.loai === 'dbnt'))}`, ['223', '224', '225'], ['216', '218']),
      ],
    },
    {
      id: 'chuyen-mon',
      ten: 'Giám định, định giá, tài liệu chuyên ngành',
      rows: [
        batBuoc.length && row(`Bắt buộc trưng cầu giám định khi cần xác định ${batBuoc.join('; ')}`, ['205', '206'], ['178', ...(has(crime, 'ma-tuy') ? ['186'] : []), ...(+dieu >= 304 && +dieu <= 306 ? ['185'] : [])]),
        ...chuyen.map((k) => chuyenRow(k)).flat(),
        taiSan && row('Yêu cầu Hội đồng định giá tài sản để xác định giá trị tài sản, thiệt hại làm căn cứ định khung', ['215', '217'], ['192', '195']),
      ],
    },
    {
      id: 'tai-san',
      ten: 'Bảo đảm thu hồi tài sản, bồi thường',
      rows: [
        row(phat ? `Kê biên tài sản của bị can: điều luật có quy định ${phat}. Chỉ kê biên phần tương ứng với mức có thể bị phạt, tịch thu, bồi thường` : 'Kê biên tài sản của bị can để bảo đảm bồi thường thiệt hại, tương ứng với mức phải bồi thường', ['128'], ['115', '116']),
        row('Phong tỏa tài khoản khi có căn cứ xác định người bị buộc tội có tài khoản, hoặc tiền trong tài khoản người khác liên quan đến hành vi phạm tội', ['129'], ['119', '120']),
        row('Xử lý, trả lại vật chứng, tài sản', ['106'], ['158', '154']),
        +dieu >= 353 && +dieu <= 366 && row('Kiến nghị tạm đình chỉ chức vụ bị can đang đảm nhiệm', ['181'], ['57']),
      ],
    },
    {
      id: 'chu-the',
      ten: 'Chủ thể đặc biệt',
      rows: [
        phapNhan && row('Pháp nhân thương mại chịu trách nhiệm hình sự về tội này: xem xét khởi tố bị can đối với pháp nhân', [law === 'blhs-2026' ? ['blhs-2026', '79'] : ['blhs-2015', '76'], '432', '433', '434'], ['268', '269']),
        phapNhan && row('Biện pháp cưỡng chế với pháp nhân: kê biên, phong tỏa, tạm đình chỉ hoạt động, nộp tiền bảo đảm thi hành án', ['436', '437', '438', '439'], ['278', '280', '286', '288']),
        row('Có bị can, bị hại, người làm chứng dưới 18 tuổi: áp dụng thủ tục riêng; có bị can dưới 18 tuổi thì thời hạn điều tra không quá một phần hai, xem xét xử lý chuyển hướng', [[CTN, '37'], [CTN, '53'], [CTN, '129'], [CTN, '135'], [CTN, '144']], ['252', '253', '256']),
      ],
    },
    {
      id: 'ket-thuc',
      ten: 'Kết thúc điều tra',
      rows: [
        row(`Kết luận điều tra${phapNhan ? ' (mẫu 290 dùng cho pháp nhân)' : ''}, thông báo kết thúc điều tra`, ['232', '233'], phapNhan ? ['235', '290', '238'] : ['235', '238']),
        row('Tạm đình chỉ hoặc đình chỉ điều tra khi có căn cứ', ['229', '230'], ['225', '227', '236']),
      ],
    },
  ];
  return { khung, nhom: nhom.map((g) => ({ ...g, rows: g.rows.filter(Boolean) })).filter((g) => g.rows.length) };
}

/** Việc riêng của một nhóm chuyên môn: tài liệu cần thu (mẫu 157), giám định (mẫu 178). */
function chuyenRow(k) {
  const x = EXPERTISE[k];
  return [
    x.taiLieu?.length && row(`${x.ten}: tài liệu cần thu thập`, ['88'], ['157'], { soan: k, ds: x.taiLieu }),
    x.giamDinh?.length && row(`${x.ten}: nội dung giám định cần xem xét`, ['205'], ['178'], { soan: k, ds: x.giamDinh }),
  ].filter(Boolean);
}

/* ---------------- Gợi ý theo chuyên ngành ---------------- */
/** { toi: [crime], rows } — việc riêng của lĩnh vực; việc chung của mọi vụ án xem ở từng tội danh. */
export function fieldGuide(lvId, crimes, { day = todayIso() } = {}) {
  const lv = LINH_VUC[lvId];
  if (!lv) return null;
  const toi = lv.toi.map((d) => crimes.find((c) => c.dieu === d)).filter(Boolean);
  const pn = toi.filter((c) => c.phapNhan).map((c) => c.dieu);
  const db = toi.filter((c) => dacBietOf(c.dieu)).map((c) => c.dieu);
  const bh = toi.filter((c) => YEU_CAU_BI_HAI.has(c.dieu)).map((c) => c.dieu);
  const rows = [
    ...lv.nhom.flatMap(chuyenRow),
    lvId === 'moi-truong' && row('Bắt buộc trưng cầu giám định khi cần xác định mức độ ô nhiễm môi trường (khoản 6); khám nghiệm nơi xả thải, thu mẫu, niêm phong', ['206', '201', '90'], ['178', '163', '150']),
    lvId === 'ma-tuy' && row('Bắt buộc trưng cầu giám định chất ma túy (khoản 5); niêm phong ngay sau khi thu giữ', ['206', '90'], ['178', '150', '186']),
    lvId === 'giao-thong' && row('Khám nghiệm hiện trường, khám phương tiện liên quan đến tai nạn, vẽ sơ đồ', ['201'], ['163', '165', '167']),
    lvId === 'trat-tu' && row('Bắt buộc trưng cầu giám định thương tích, nguyên nhân chết người, vũ khí quân dụng, vật liệu nổ (khoản 3, 4, 5)', ['206'], ['178', '185']),
    ['an-ninh-mang', 'chung-khoan', 'ngan-hang'].includes(lvId) && row('Thu giữ phương tiện điện tử, sao lưu dữ liệu, niêm phong ngay; phục hồi, giám định chỉ làm trên bản sao', ['99', '107', '196'], ['150', '178']),
    ['ngan-hang', 'tai-chinh', 'chung-khoan', 'thue', 'chuc-vu', 'bao-hiem', 'hai-quan', 'dat-dai'].includes(lvId) && row('Kê biên tài sản, phong tỏa tài khoản để thu hồi, tương ứng với mức có thể bị phạt, tịch thu, bồi thường', ['128', '129'], ['115', '119']),
    lvId === 'chuc-vu' && row('Kiến nghị tạm đình chỉ chức vụ bị can đang đảm nhiệm', ['181'], ['57']),
    ['tai-chinh', 'hai-quan', 'dat-dai', 'moi-truong', 'chuc-vu', 'giao-thong', 'y-te', 'trat-tu'].includes(lvId) && row('Yêu cầu định giá tài sản để xác định giá trị, thiệt hại làm căn cứ định khung', ['215', '217'], ['192']),
    pn.length && row(`Pháp nhân thương mại chịu trách nhiệm hình sự về ${pn.length === 1 ? 'Điều' : 'các điều'} ${pn.join(', ')} BLHS: khởi tố bị can, kê biên, phong tỏa, tạm đình chỉ hoạt động`, [['blhs-2015', '76'], '433', '436'], ['268', '278', '280', '286']),
    db.length && row(`Có thể áp dụng biện pháp điều tra tố tụng đặc biệt với ${db.length === 1 ? 'Điều' : 'các điều'} ${gon(db)} BLHS, sau khi đã khởi tố vụ án`, ['223', '224', '225'], ['216', '218']),
    bh.length && row(`Khoản 1 ${bh.length === 1 ? 'Điều' : 'các điều'} ${bh.join(', ')} BLHS chỉ được khởi tố khi có yêu cầu của bị hại`, ['155'], ['140']),
    lvId !== 'to-tung' && row('Cơ quan quản lý chuyên ngành phát hiện vi phạm có dấu hiệu tội phạm thì chuyển hồ sơ; không khởi tố thì chuyển lại để xử phạt', xlvphcAt(day), []),
  ].filter(Boolean);
  return { toi, rows };
}
/** "353, 354, 355, 356" → "353–356". */
function gon(l) {
  const out = [];
  for (const x of l) {
    const last = out[out.length - 1];
    if (last && /^\d+$/.test(x) && +x === last.b + 1) last.b = +x;
    else out.push({ a: x, b: /^\d+$/.test(x) ? +x : NaN });
  }
  return out.map(({ a, b }) => (Number.isNaN(b) || String(b) === a ? a : +a + 1 === b ? `${a}, ${b}` : `${a}–${b}`)).join(', ');
}

/* ---------------- Soạn sẵn nội dung khi mở mẫu từ gợi ý ---------------- */
/** Giá trị điền sẵn cho mẫu theo tội danh / nhóm chuyên môn: chỉ những chỗ mẫu 157, 178 để ĐTV tự ghi. */
export function draftFor(soMau, nhom) {
  const list = (nhom || []).map((k) => EXPERTISE[k]).filter(Boolean);
  const pick = (key) => [...new Set(list.flatMap((x) => x[key] || []))];
  if (soMau === '157') {
    const l = pick('taiLieu');
    return l.length ? { k12: l.map((x) => `- ${x}`).join('\n') } : {};
  }
  if (soMau === '178') {
    const l = pick('giamDinh');
    return l.length ? { k16: l.map((x) => `- ${x}`).join('\n') } : {};
  }
  return {};
}
