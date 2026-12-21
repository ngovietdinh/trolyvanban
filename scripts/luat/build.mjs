#!/usr/bin/env node
// Dựng dữ liệu nguyên văn Bộ luật Hình sự các thời kỳ (assets/data/luat/<id>.json) từ trang văn bản đã tải về (HTML).
// Văn bản quy phạm pháp luật không thuộc đối tượng bảo hộ quyền tác giả (khoản 1 Điều 15 Luật Sở hữu trí tuệ) — chỉ lấy
// nguyên văn điều luật và chú thích hợp nhất của Văn phòng Quốc hội; không lấy nội dung biên tập, tóm tắt, bình luận của trang.
//
// Cách chạy: node scripts/luat/build.mjs <id> <tệp.html> [<id> <tệp.html> …]
//   id: blhs-1985 | blhs-1999 | blhs-2015-2017 | blhs-2015 | blhs-2026 | ttlt-… (thông tin văn bản ở LAWS bên dưới)
// Thông tư liên tịch (loai 'ttlt'): tệp Word chính thức trên Công báo → HTML đơn giản (mỗi đoạn một <p>) rồi chạy như trên.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const LAWS = {
  'blhs-1985': {
    ten: 'Bộ luật Hình sự năm 1985',
    so: 'Bộ luật Hình sự ngày 27/6/1985 (Luật số 17-LCT/HĐNN7)',
    tu: '1986-01-01',
    den: '2000-06-30',
    ghiChu: 'Nguyên văn bản ban hành năm 1985. Bộ luật được sửa đổi, bổ sung ngày 28/12/1989, 12/8/1991, 22/12/1992 và 10/5/1997 — các lần sửa đổi này chưa được hợp nhất vào dữ liệu; điều bị sửa đổi cần đối chiếu văn bản sửa đổi.',
    nguon: 'luatvietnam.vn — Luật số 17-LCT/HĐNN7',
  },
  'blhs-1999': {
    ten: 'Bộ luật Hình sự năm 1999 (sửa đổi, bổ sung năm 2009)',
    so: 'Văn bản hợp nhất số 15/VBHN-VPQH ngày 23/7/2013 (Bộ luật Hình sự số 15/1999/QH10, Luật số 37/2009/QH12)',
    tu: '2000-07-01',
    den: '2017-12-31',
    ghiChu: 'Luật số 37/2009/QH12 sửa đổi, bổ sung có hiệu lực từ 01/01/2010; hành vi trước ngày đó áp dụng bản trước sửa đổi (đối chiếu chú thích từng điều). Từ 01/7/2016 một số quy định có lợi của Bộ luật Hình sự 2015 được áp dụng (Nghị quyết số 109/2015/QH13, 144/2016/QH13).',
    nguon: 'luatvietnam.vn — Văn bản hợp nhất 15/VBHN-VPQH',
  },
  'blhs-2015-2017': {
    ten: 'Bộ luật Hình sự năm 2015 (sửa đổi, bổ sung năm 2017)',
    so: 'Văn bản hợp nhất số 01/VBHN-VPQH ngày 10/7/2017 (Bộ luật Hình sự số 100/2015/QH13, Luật số 12/2017/QH14)',
    tu: '2018-01-01',
    den: '2025-06-30',
    ghiChu: 'Bản trước các lần sửa đổi năm 2024, 2025 — áp dụng cho hành vi từ 01/01/2018 đến trước 01/7/2025.',
    nguon: 'luatvietnam.vn — Văn bản hợp nhất 01/VBHN-VPQH (2017)',
  },
  'blhs-2015': {
    ten: 'Bộ luật Hình sự năm 2015 (sửa đổi, bổ sung năm 2017, 2024, 2025)',
    so: 'Văn bản hợp nhất số 135/VBHN-VPQH ngày 05/9/2025 (Bộ luật số 100/2015/QH13; Luật số 12/2017/QH14, 59/2024/QH15, 86/2025/QH15)',
    tu: '2025-07-01',
    den: '2027-02-28',
    ghiChu: 'Luật số 86/2025/QH15 có hiệu lực từ 01/7/2025; Luật Tư pháp người chưa thành niên số 59/2024/QH15 có hiệu lực từ 01/01/2026 (điều do luật này sửa đổi chỉ áp dụng cho hành vi từ 01/01/2026, trừ quy định có lợi).',
    nguon: 'luatvietnam.vn — Văn bản hợp nhất 135/VBHN-VPQH',
  },
  'nq-54-2026': {
    ten: 'Nghị quyết số 54/2026/QH16 về việc thi hành Bộ luật Hình sự số 36/2026/QH16',
    so: 'Nghị quyết số 54/2026/QH16, Quốc hội thông qua ngày 20/11/2026',
    tu: '2026-12-03',
    den: '',
    ghiChu: 'Quy định áp dụng Bộ luật Hình sự năm 2026 theo thời gian: hành vi từ 01/3/2027; quy định có lợi áp dụng hồi tố; các điều của Bộ luật Hình sự 2015 tiếp tục áp dụng; bỏ tử hình kể từ ngày công bố Bộ luật.',
    nguon: 'luatvietnam.vn — Nghị quyết số 54/2026/QH16',
    loai: 'nghi-quyet',
  },
  'nq-37-2026': {
    ten: 'Nghị quyết số 37/2026/QH16 về cơ chế, chính sách đặc thù để xử lý vi phạm pháp luật liên quan đến kinh tế nhà nước, kinh tế tư nhân và ứng dụng khoa học, công nghệ, đổi mới sáng tạo, chuyển đổi số',
    so: 'Nghị quyết số 37/2026/QH16, Quốc hội thông qua ngày 24/8/2026',
    tu: '2026-09-01',
    den: '2029-08-31',
    ghiChu: 'Thực hiện trong 03 năm kể từ 01/9/2026 (khoản 2 Điều 12). Không truy cứu, loại trừ, tạm hoãn truy cứu trách nhiệm hình sự đối với vi phạm vì lợi ích chung, không tham nhũng; không áp dụng để xem xét lại bản án đã có hiệu lực (khoản 5 Điều 3). Vi phạm liên quan đến đất đai áp dụng Nghị quyết số 29/2026/QH16.',
    nguon: 'luatvietnam.vn — Nghị quyết số 37/2026/QH16',
    loai: 'nghi-quyet',
  },
  'cv-732-2026': {
    ten: 'Công văn số 732/TANDTC-PC ngày 03/12/2026 của Tòa án nhân dân tối cao về việc áp dụng một số quy định của Bộ luật Hình sự năm 2026 và Bộ luật Tố tụng hình sự năm 2026 từ ngày 03/12/2026',
    so: 'Công văn số 732/TANDTC-PC ngày 03/12/2026 (Phó Chánh án Nguyễn Văn Tiến ký thay Chánh án)',
    tu: '2026-12-03',
    den: '',
    ghiChu: 'Hướng dẫn áp dụng khoản 11 Điều 1 Nghị quyết số 54/2026/QH16 kể từ ngày công bố Bộ luật Hình sự 2026 (03/12/2026): bỏ tử hình 05 tội, không xử lý hình sự hành vi không còn là tội phạm (Phụ lục I, II); các quy định khác của BLHS 2026 áp dụng từ 01/3/2027.',
    nguon: 'luatvietnam.vn — Công văn số 732/TANDTC-PC',
    loai: 'cong-van',
  },
  'ttlt-01-2026': {
    ten: 'Thông tư liên tịch số 01/2026/TTLT-VKSNDTC-BCA-BQP quy định về phối hợp giữa Cơ quan điều tra và Viện kiểm sát trong việc thực hiện một số quy định của Bộ luật Tố tụng hình sự',
    so: 'Thông tư liên tịch số 01/2026/TTLT-VKSNDTC-BCA-BQP ngày 28/01/2026 của Viện kiểm sát nhân dân tối cao, Bộ Công an, Bộ Quốc phòng',
    tu: '2026-03-15',
    den: '',
    ghiChu: 'Thay thế Thông tư liên tịch số 04/2018/TTLT-VKSNDTC-BCA-BQP ngày 19/10/2018. Hướng dẫn Bộ luật Tố tụng hình sự 2015; từ 01/3/2027 Bộ luật Tố tụng hình sự số 50/2026/QH16 có hiệu lực — khi đó đối chiếu văn bản hướng dẫn mới.',
    nguon: 'Công báo Chính phủ (congbao.chinhphu.vn) — bản Word chính thức',
    loai: 'ttlt',
    nhom: 'vks',
  },
  'ttlt-14-2026': {
    ten: 'Thông tư liên tịch số 14/2026/TTLT-BCA-BQP-VKSNDTC quy định trình tự, thủ tục tố tụng và quan hệ phối hợp trong giải quyết nguồn tin về tội phạm, khởi tố, điều tra, truy tố các vụ án vi phạm pháp luật về đất đai của tổ chức, cá nhân theo quy định tại Nghị quyết số 29/2026/QH16 của Quốc hội',
    so: 'Thông tư liên tịch số 14/2026/TTLT-BCA-BQP-VKSNDTC ngày 08/10/2026 của Bộ Công an, Bộ Quốc phòng, Viện kiểm sát nhân dân tối cao',
    tu: '2026-10-08',
    den: '',
    ghiChu: 'Áp dụng cơ chế không khởi tố, tạm hoãn truy cứu trách nhiệm hình sự đối với vi phạm pháp luật về đất đai theo Nghị quyết số 29/2026/QH16; quyết định đã ban hành trước ngày 08/10/2026 tiếp tục thực hiện (Điều 12).',
    nguon: 'Công báo Chính phủ (congbao.chinhphu.vn) — bản Word chính thức',
    loai: 'ttlt',
    nhom: 'vks',
  },
  'ttlt-02-2026': {
    ten: 'Thông tư liên tịch số 02/2026/TTLT-BCA-BQP-BTP-VKSNDTC-TANDTC quy định về trưng cầu, yêu cầu giám định và đánh giá, sử dụng kết luận giám định tư pháp trong quá trình giải quyết vụ việc, vụ án hình sự',
    so: 'Thông tư liên tịch số 02/2026/TTLT-BCA-BQP-BTP-VKSNDTC-TANDTC ngày 01/5/2026 của Bộ Công an, Bộ Quốc phòng, Bộ Tư pháp, Viện kiểm sát nhân dân tối cao, Tòa án nhân dân tối cao',
    tu: '2026-05-01',
    den: '',
    ghiChu: 'Hướng dẫn Bộ luật Tố tụng hình sự 2015; từ 01/3/2027 Bộ luật Tố tụng hình sự số 50/2026/QH16 có hiệu lực — khi đó đối chiếu văn bản hướng dẫn mới.',
    nguon: 'Công báo Chính phủ (congbao.chinhphu.vn) — bản Word chính thức',
    loai: 'ttlt',
    nhom: 'vks',
  },
  'ttlt-04-2026': {
    ten: 'Thông tư liên tịch số 04/2026/TTLT-BCA-BQP-VKSNDTC-TANDTC quy định chi tiết thi hành khoản 5 Điều 131, khoản 3 Điều 132, Điều 141 Bộ luật Tố tụng hình sự (ký số, số hóa hồ sơ vụ án, thông báo văn bản tố tụng điện tử)',
    so: 'Thông tư liên tịch số 04/2026/TTLT-BCA-BQP-VKSNDTC-TANDTC ngày 15/5/2026 của Bộ Công an, Bộ Quốc phòng, Viện kiểm sát nhân dân tối cao, Tòa án nhân dân tối cao',
    tu: '2026-05-15',
    den: '',
    ghiChu: 'Có hiệu lực kể từ ngày ký. Hướng dẫn Bộ luật Tố tụng hình sự 2015; từ 01/3/2027 Bộ luật Tố tụng hình sự số 50/2026/QH16 có hiệu lực — khi đó đối chiếu văn bản hướng dẫn mới.',
    nguon: 'Công báo Chính phủ (congbao.chinhphu.vn) — bản Word chính thức',
    loai: 'ttlt',
    nhom: 'vks',
  },
  'ttlt-05-2026': {
    ten: 'Thông tư liên tịch số 05/2026/TTLT-BCA-BQP-VKSNDTC-TANDTC quy định việc phối hợp giữa cơ quan quản lý tạm giữ, tạm giam và cấm đi khỏi nơi cư trú, cơ quan thi hành tạm giữ, tạm giam với cơ quan có thẩm quyền tiến hành tố tụng và Viện kiểm sát có thẩm quyền kiểm sát quản lý, thi hành tạm giữ, tạm giam',
    so: 'Thông tư liên tịch số 05/2026/TTLT-BCA-BQP-VKSNDTC-TANDTC ngày 15/6/2026 của Bộ Công an, Bộ Quốc phòng, Viện kiểm sát nhân dân tối cao, Tòa án nhân dân tối cao',
    tu: '2026-07-01',
    den: '',
    ghiChu: 'Thông tư liên tịch số 01/2018/TTLT-BCA-BQP-TANDTC-VKSNDTC ngày 23/01/2018 hết hiệu lực từ 01/7/2026. Căn cứ Luật Thi hành tạm giữ, tạm giam và cấm đi khỏi nơi cư trú số 128/2025/QH15.',
    nguon: 'Công báo Chính phủ (congbao.chinhphu.vn) — bản Word chính thức',
    loai: 'ttlt',
    nhom: 'vks',
  },
  'ttlt-12-2025': {
    ten: 'Thông tư liên tịch số 12/2025/TTLT-VKSNDTC-TANDTC-BCA-BQP quy định chi tiết việc phối hợp giữa các cơ quan có thẩm quyền trong thực hiện một số điều của Luật Tư pháp người chưa thành niên',
    so: 'Thông tư liên tịch số 12/2025/TTLT-VKSNDTC-TANDTC-BCA-BQP ngày 18/12/2025 của Viện kiểm sát nhân dân tối cao, Tòa án nhân dân tối cao, Bộ Công an, Bộ Quốc phòng',
    tu: '2026-01-01',
    den: '',
    ghiChu: 'Căn cứ Luật Tư pháp người chưa thành niên số 59/2024/QH15 (sửa đổi bởi Luật số 85/2025/QH15): xử lý chuyển hướng, thời hạn điều tra, tách vụ án có người chưa thành niên.',
    nguon: 'Công báo Chính phủ (congbao.chinhphu.vn) — bản Word chính thức',
    loai: 'ttlt',
    nhom: 'vks',
  },
  'ttlt-05-2025': {
    ten: 'Thông tư liên tịch số 05/2025/TTLT-BCA-BQP-VKSNDTC-TANDTC quy định về phối hợp giữa các cơ quan tiến hành tố tụng trong điều tra, truy tố, xét xử vắng mặt bị can, bị cáo',
    so: 'Thông tư liên tịch số 05/2025/TTLT-BCA-BQP-VKSNDTC-TANDTC ngày 01/7/2025 của Bộ Công an, Bộ Quốc phòng, Viện kiểm sát nhân dân tối cao, Tòa án nhân dân tối cao',
    tu: '2025-07-01',
    den: '',
    ghiChu: 'Hướng dẫn Bộ luật Tố tụng hình sự 2015; từ 01/3/2027 Bộ luật Tố tụng hình sự số 50/2026/QH16 có hiệu lực — khi đó đối chiếu văn bản hướng dẫn mới.',
    nguon: 'Công báo Chính phủ (congbao.chinhphu.vn) — bản Word chính thức',
    loai: 'ttlt',
    nhom: 'vks',
  },
  'ttlt-01-2025': {
    ten: 'Thông tư liên tịch số 01/2025/TTLT-KTNN-VKSNDTC-BCA-BQP quy định về phối hợp giữa Kiểm toán nhà nước, Cơ quan điều tra, Viện kiểm sát trong việc trao đổi, chuyển thông tin và kiến nghị xem xét, khởi tố vụ việc có dấu hiệu tội phạm được phát hiện thông qua hoạt động kiểm toán của Kiểm toán nhà nước',
    so: 'Thông tư liên tịch số 01/2025/TTLT-KTNN-VKSNDTC-BCA-BQP ngày 20/01/2025 của Kiểm toán nhà nước, Viện kiểm sát nhân dân tối cao, Bộ Công an, Bộ Quốc phòng',
    tu: '2025-03-06',
    den: '',
    ghiChu: 'Có hiệu lực sau 45 ngày kể từ ngày ký (20/01/2025).',
    nguon: 'Công báo Chính phủ (congbao.chinhphu.vn) — bản Word chính thức',
    loai: 'ttlt',
    nhom: 'vks',
  },
  'blhs-2026': {
    ten: 'Bộ luật Hình sự năm 2026',
    so: 'Bộ luật Hình sự số 36/2026/QH16, Quốc hội thông qua ngày 20/11/2026',
    tu: '2027-03-01',
    den: '',
    ghiChu: 'Thay thế Bộ luật Hình sự 2015. Thi hành theo Nghị quyết số 54/2026/QH16 của Quốc hội (một số quy định có lợi được áp dụng trước ngày 01/3/2027 — xem ghi chú áp dụng).',
    nguon: 'luatvietnam.vn — Bộ luật số 36/2026/QH16',
  },
};

// Luật sửa đổi → ngày hiệu lực (nhận ra trong chú thích của văn bản hợp nhất).
const AMENDERS = [
  { re: /37\/2009\/QH12/, luat: 'Luật số 37/2009/QH12', tu: '2010-01-01' },
  { re: /12\/2017\/QH14/, luat: 'Luật số 12/2017/QH14', tu: '2018-01-01' },
  { re: /59\/2024\/QH15/, luat: 'Luật số 59/2024/QH15', tu: '2026-01-01' },
  { re: /86\/2025\/QH15/, luat: 'Luật số 86/2025/QH15', tu: '2025-07-01' },
];

const ent = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", ndash: '–', mdash: '—', hellip: '…', ldquo: '“', rdquo: '”', lsquo: '‘', rsquo: '’' };
const decode = (s) =>
  s
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d))
    .replace(/&([a-z]+);/gi, (m, n) => ent[n.toLowerCase()] ?? m);
const clean = (s) =>
  decode(s)
    .normalize('NFC')
    .replace(/\u00d0/g, '\u0110') // chữ Eth (Ð) gõ nhầm thay Đ trong một số văn bản
    .replace(/\u00f0/g, '\u0111')
    .replace(/[\u00a0\u2002-\u200b\ufeff]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** HTML trang văn bản → { lines: [chuỗi có dấu [n] chú thích], notes: { n: chuỗi } } */
export function htmlToLines(html) {
  let s = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<svg[\s\S]*?<\/svg>|<noscript[\s\S]*?<\/noscript>/gi, ' ');
  // Chú thích hợp nhất: phần thân (#_ftnrefN ở đầu đoạn) — lấy riêng, bỏ khỏi văn bản.
  const notes = {};
  s = s.replace(/<p[^>]*>\s*(?:<[^>]+>\s*)*<a[^>]*href="#_ftnref(\d+)"[^>]*>[\s\S]*?<\/a>([\s\S]*?)<\/p>/gi, (_, n, body) => {
    notes[n] = clean(body.replace(/<[^>]+>/g, ' '));
    return ' ';
  });
  // Dấu chú thích trong thân văn bản → [n]
  s = s.replace(/<a[^>]*href="#_ftn(\d+)"[^>]*>[\s\S]*?<\/a>/gi, (_, n) => `⟦${n}⟧`);
  s = s.replace(/<br\s*\/?>/gi, '\n').replace(/<\/(?:p|div|tr|h\d|li|table)>/gi, '\n').replace(/<[^>]+>/g, ' ');
  const lines = decode(s)
    .split('\n')
    .map((l) => clean(l).replace(/⟦(\d+)⟧/g, '[$1]'))
    // "CHƯƠNG VII. … Điều 57. …" cùng một dòng (Bộ luật 1985) → tách tiêu đề chương và điều.
    .flatMap((l) => {
      const m = /^(CH[ƯU]ƠNG\s+[IVXLC]+\b.*?)\s+(Điều\s+\d{1,3}[a-zđ]?\s*\..*)$/u.exec(l);
      return m ? [m[1], m[2]] : [l];
    })
    .filter((l) => l && !/^(?:Đang theo dõi|Theo dõi|Ghi chú|Bỏ theo dõi)$/i.test(l));
  return { lines, notes };
}

const ROMAN = '[IVXLC]+';
const RE_PHAN = /^PH[ẦA]N\s+(?:TH[ỨU]\s+(NHẤT|HAI|BA)|(CHUNG|CÁC TỘI PHẠM))\b\.?\s*(.*)$/iu;
const RE_CHUONG = new RegExp(`^CH[ƯU]ƠNG\\s+(${ROMAN})\\b\\.?\\s*(.*)$`, 'iu');
const RE_MUC = /^M[ỤU]C\s+(\d+)\b\.?\s*(.*)$/iu;
const RE_DIEU = /^Điều\s+(\d{1,3}[a-zđ]?)((?:\s*\[\d+\])*)\s*[.:]\s*(.*)$/u; // "Điều 317.[310] Tội…" / "Điều 317 [310]. Tội…"
const END = /^(?:(?:KT|TM)\.\s+\p{Lu}|Bộ luật này (?:đã )?được Quốc hội|Luật này (?:đã )?được Quốc hội|Nghị quyết này (?:đã )?được Quốc hội|Quy định về việc thi hành|Điều \d+ của Luật số|VĂN PHÒNG QUỐC HỘI$|Số:\s*\d+\/VBHN|CHỦ TỊCH QUỐC HỘI|XÁC THỰC VĂN BẢN HỢP NHẤT|CHỦ NHIỆM|KT\. CHỦ NHIỆM|Nơi nhận|-{5,}|_{5,})/u;

/** Dòng văn bản → điều luật. Chỉ nhận dãy số điều tăng dần của chính bộ luật (bỏ điều khoản thi hành của luật sửa đổi phía sau). */
export function linesToArticles(lines, notes = {}) {
  const num = (so) => parseInt(so, 10) + (/[a-zđ]$/.test(so) ? ('abcdđefghijklmnopqrstuvwxyz'.indexOf(so.slice(-1)) + 1) / 100 : 0);
  let phan = '';
  let chuong = '';
  let chuongTen = '';
  let muc = '';
  let cur = null;
  let pendingChuong = false;
  let started = false;
  let last = 0;
  let done = false;
  const out = [];
  const tail = [];
  const repealed = [];
  for (let i = 0; i < lines.length && !done; i++) {
    const l = lines[i];
    let m;
    if ((m = RE_PHAN.exec(l))) {
      const rest = m[3] || '';
      const inner = RE_CHUONG.exec(rest); // "PHẦN CHUNG CHƯƠNG I. ĐIỀU KHOẢN CƠ BẢN" (Bộ luật 1985) — chương nằm cùng dòng
      phan = m[1] ? `Phần thứ ${m[1].toLowerCase()}` : `Phần ${m[2].toLowerCase()}`;
      if (inner) {
        started = true;
        chuong = inner[1].toUpperCase();
        chuongTen = inner[2];
        muc = '';
        pendingChuong = !inner[2];
        continue;
      }
      if (rest) phan += `. ${rest}`;
      else if (lines[i + 1] && /^[A-ZĐÀ-Ỹ\s,;]+$/u.test(lines[i + 1]) && !RE_CHUONG.test(lines[i + 1])) phan += `. ${lines[++i]}`;
      continue;
    }
    if ((m = RE_CHUONG.exec(l)) && (started || m[1] === 'I')) {
      started = true;
      chuong = m[1].toUpperCase();
      chuongTen = m[2].replace(/\[\d+\]/g, '').trim();
      if (/bãi bỏ/i.test(m[2])) {
        const k = /\[(\d+)\]/.exec(m[2])?.[1];
        repealed.push({ chuong, note: notes[k] || '' });
      }
      muc = '';
      pendingChuong = !m[2];
      continue;
    }
    if (pendingChuong && !RE_DIEU.test(l) && !RE_MUC.test(l)) {
      chuongTen = l;
      pendingChuong = false;
      continue;
    }
    if ((m = RE_MUC.exec(l)) && started && l.length < 160) {
      muc = `Mục ${m[1]}${m[2] ? `. ${m[2]}` : ''}`;
      if (!m[2] && lines[i + 1] && !RE_DIEU.test(lines[i + 1])) muc += `. ${lines[++i]}`;
      continue;
    }
    if ((m = RE_DIEU.exec(l)) && !started && m[1] === '1' && !lines.slice(0, i).some((x) => RE_CHUONG.test(x))) started = true; // văn bản không chia chương (nghị quyết)
    if ((m = RE_DIEU.exec(l)) && started) {
      const n = num(m[1]);
      if (n <= last && out.length >= 2) {
        // Điều khoản của luật sửa đổi in sau Bộ luật (văn bản hợp nhất) — không thuộc Bộ luật.
        done = true;
        tail.push(...lines.slice(i));
        break;
      }
      last = n;
      const head = `${m[2]} ${m[3]}`;
      cur = { so: m[1], ten: m[3].replace(/\[\d+\]/g, '').trim().replace(/\s*[.;:]+$/, ''), phan, chuong, chuongTen, muc, vb: [], ftn: [...head.matchAll(/\[(\d+)\]/g)].map((x) => x[1]) };
      out.push(cur);
      continue;
    }
    if (!cur) continue;
    if (END.test(l)) {
      done = true;
      break;
    }
    cur.vb.push(l);
  }
  for (const a of out) {
    for (const l of a.vb) for (const x of l.matchAll(/\[(\d+)\]/g)) a.ftn.push(x[1]);
    a.vb = a.vb.map((l) => l.replace(/\s*\[\d+\]\s*/g, ' ').replace(/\s+([.,;:])/g, '$1').trim()).filter(Boolean);
    const ns = [...new Set(a.ftn)].map((k) => notes[k]).filter(Boolean);
    if (ns.length) a.chuThich = ns;
    const sd = [];
    for (const t of ns) for (const am of AMENDERS) if (am.re.test(t) && !sd.some((x) => x.luat === am.luat)) sd.push({ luat: am.luat, tu: am.tu });
    if (sd.length) a.suaDoi = sd;
    if (/^\(?(?:được |đã được )?bãi bỏ\)?\.?$/iu.test(a.ten) || a.vb.every((l) => /bãi bỏ/i.test(l)) && a.vb.length <= 1) a.baiBo = true;
    delete a.ftn;
    if (!a.muc) delete a.muc;
  }
  out.repealed = repealed;
  return out;
}

/**
 * Công văn (không chia điều): thân công văn từ "Kính gửi" tới trước "Nơi nhận" + các phụ lục dạng bảng
 * (STT | nội dung quy định có lợi | điều, khoản, điểm) → { vb, phuLuc: [{ ten, moTa, items: [{ stt, ten, trich, dan, dieu }] }] }.
 */
export function parseCongVan(lines) {
  const a = lines.findIndex((l) => /^Kính gửi/.test(l));
  const b = lines.findIndex((l, i) => i > a && /^Nơi nhận/.test(l));
  const vb = lines.slice(a, b > 0 ? b : undefined).map((l) => l.replace(/\s+([.,;:)])/g, '$1').replace(/\(\s+/g, '('));
  const ky = b > 0 ? lines.slice(b, b + 20).filter((l) => /^(KT\.|PHÓ|CHÁNH ÁN|Nguyễn|Trần|Lê|Phạm)/u.test(l)).slice(0, 3) : [];
  const phuLuc = [];
  const starts = lines.map((l, i) => (/^PHỤ LỤC [IVX]+$/u.test(l) ? i : -1)).filter((i) => i >= 0);
  const stop = lines.findIndex((l, i) => i > (starts[0] || 0) && /^(Bạn chưa Đăng nhập|Văn bản liên quan|Lược đồ)/.test(l));
  starts.forEach((s0, k) => {
    const end = starts[k + 1] ?? (stop > 0 ? stop : lines.length);
    const body = lines.slice(s0 + 1, end);
    const ten = body[0] || '';
    const moTa = body.find((l) => /^\(Ban hành kèm theo/.test(l)) || '';
    const items = [];
    let cur = null;
    const CITE = /^(?:Các\s+)?(?:Khoản|Điểm|Điều|khoản|điểm)\b/u;
    for (let i = body.indexOf(moTa) + 1; i < body.length; i++) {
      const l = body[i];
      if (/^(STT|NỘI DUNG QUY ĐỊNH CÓ LỢI|ĐIỀU, KHOẢN, ĐIỂM)$/u.test(l)) continue;
      if (/^\d{1,3}$/.test(l) && (!cur || cur.dan)) {
        cur = { stt: +l, ten: '', trich: [], dan: '' };
        items.push(cur);
        continue;
      }
      if (!cur) continue;
      if (CITE.test(l) && l.length < 90 && /Điều/.test(l)) {
        cur.dan = /Điều$/.test(l) && /^\d{1,3}$/.test(body[i + 1] || '') ? `${l} ${body[++i]}` : l;
        continue;
      }
      if (!cur.ten) {
        const q = l.indexOf('“');
        if (q > 0) {
          cur.ten = l.slice(0, q).trim();
          cur.trich.push(l.slice(q));
        } else cur.ten = l;
        continue;
      }
      cur.trich.push(l);
    }
    for (const it of items) it.dieu = [...it.dan.matchAll(/Điều\s+(\d{1,3}[a-zđ]?)/gu)].map((m) => m[1]);
    phuLuc.push({ ten: ten.replace(/\s+/g, ' '), moTa, items: items.filter((x) => x.dan) });
  });
  return { vb, ky, phuLuc };
}

export function buildLaw(id, html) {
  const meta = LAWS[id];
  if (!meta) throw new Error(`Không có thông tin văn bản: ${id}`);
  const { lines, notes } = htmlToLines(html);
  if (meta.loai === 'cong-van') return { id, ...meta, ...parseCongVan(lines) };
  const articles = linesToArticles(lines, notes);
  // Chương bị bãi bỏ cả chương (vd. Chương XII bị Luật 59/2024/QH15 bãi bỏ từ 01/01/2026): ghi luật và ngày hiệu lực.
  const baiBo = (articles.repealed || []).map((r) => {
    const am = AMENDERS.find((x) => x.re.test(r.note));
    return { chuong: r.chuong, luat: am?.luat || '', tu: am?.tu || '', note: r.note };
  });
  return { id, ...meta, soDieu: articles.length, ...(baiBo.length ? { baiBo } : {}), articles: [...articles] };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const args = process.argv.slice(2);
  if (!args.length || args.length % 2) {
    console.error('Cách dùng: node scripts/luat/build.mjs <id> <tệp.html> [<id> <tệp.html> …]');
    process.exit(1);
  }
  const dir = new URL('../../assets/data/luat/', import.meta.url);
  mkdirSync(dir, { recursive: true });
  for (let i = 0; i < args.length; i += 2) {
    const law = buildLaw(args[i], readFileSync(args[i + 1], 'utf8'));
    writeFileSync(new URL(`${args[i]}.json`, dir), JSON.stringify(law));
    if (!law.articles) {
      console.log(`${args[i]}: ${law.vb.length} dòng, phụ lục ${law.phuLuc.map((p) => p.items.length).join(' + ')} mục`);
      continue;
    }
    const nums = law.articles.map((a) => a.so);
    console.log(`${args[i]}: ${law.soDieu} điều (${nums[0]} → ${nums[nums.length - 1]}), ${law.articles.filter((a) => a.suaDoi).length} điều có chú thích sửa đổi`);
  }
}
