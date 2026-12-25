// Che thông tin cá nhân trước khi gửi nội dung vụ việc cho dịch vụ AI bên ngoài. Chạy trên máy; bảng đối chiếu không rời khỏi máy.
// Không bảo đảm che hết (tên viết tắt, biệt danh…), nên màn hình luôn cho người dùng đọc và sửa nội dung trước khi gửi.
const HO = 'Nguyễn|Trần|Lê|Phạm|Hoàng|Huỳnh|Phan|Vũ|Võ|Đặng|Bùi|Đỗ|Hồ|Ngô|Dương|Lý|Đinh|Đoàn|Trịnh|Trương|Mai|Đào|Cao|Lương|Lưu|Tô|Tạ|Hà|Chu|Châu|Quách|La|Thái|Tăng|Kiều|Phùng|Vương|Từ|Hứa|Giang|Nông|Triệu|Lò|Vàng|Giàng|Sùng|Thào|Quàng|Cầm|Hầu|Mã|Bế|Khổng|Nghiêm|Thân|Tống|Ninh|Doãn|Đàm|Lục|Âu|Khuất|Bạch|Cù|Diệp|Kim|Lại|Mạc|Tiêu|Ứng';
const CAP = '\\p{Lu}[\\p{Ll}\\p{M}]*';
const B = '(?<![\\p{L}\\p{N}])';
const E = '(?![\\p{L}\\p{N}])';
// Tên tỉnh, thành trùng chữ đầu với họ.
const TINH = '(?!(?:Hà (?:Nội|Nam|Giang|Tĩnh)|Hồ Chí Minh|Thái (?:Bình|Nguyên)|Cao Bằng|Ninh (?:Bình|Thuận))(?![\\p{L}]))';
const hoHoa = HO.toLocaleUpperCase('vi');

const RULES = [
  ['thư điện tử', /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/gu, 0],
  ['điện thoại', new RegExp(`${B}(?:\\+?84|0)(?:[ .-]?\\d){9}${E}`, 'gu'), 0],
  ['biển số', new RegExp(`${B}\\d{2}[ -]?[A-ZĐ]{1,2}\\d?[ -]?\\d{3}\\.?\\d{2}${E}`, 'gu'), 0],
  // Căn cước, tài khoản, số máy… : từ 8 chữ số liền nhau. Số tiền (có dấu chấm hoặc theo sau là đồng, triệu…) giữ nguyên.
  ['dãy số', new RegExp(`${B}\\d{8,}${E}(?!\\s*(?:đồng|đ${E}|VNĐ|VND|USD))`, 'gu'), 0],
  ['tổ chức', new RegExp(`${B}(?:[Cc]ông ty|[Dd]oanh nghiệp(?: tư nhân)?|[Hh]ợp tác xã)(?: (?:TNHH|cổ phần|CP|MTV|một thành viên|TM|DV|thương mại|dịch vụ|xây dựng|và|&))*((?: (?:\\p{Lu}[\\p{L}\\p{N}&.-]*))+)`, 'gu'), 1],
  ['địa danh', new RegExp(`${B}(?:thôn|xóm|ấp|bản|làng|khu phố|tổ dân phố|xã|phường|thị trấn|đường|(?<!thành )phố|ngõ|hẻm|số nhà)((?: (?:${CAP}|\\d[\\d/]*[A-Z]?))+)`, 'giu'), 1],
  ['họ tên', new RegExp(`${B}${TINH}(?:${HO})(?: ${CAP}){1,4}${E}`, 'gu'), 0],
  ['họ tên', new RegExp(`${B}(?:${hoHoa})(?: \\p{Lu}+){1,4}${E}`, 'gu'), 0],
  ['họ tên', new RegExp(`${B}(?:[Ôô]ng|[Bb]à|[Aa]nh|[Cc]hị|[Ee]m|[Cc]ô|[Cc]hú|[Bb]ác|[Cc]háu|[Bb]ị can|[Bb]ị hại|[Đđ]ối tượng)((?: ${CAP}){1,4})`, 'gu'), 1],
];

/** → { text: nội dung đã che, map: Map('[họ tên 1]' → chữ gốc), dem: { 'họ tên': 2, … } } */
export function maskText(src) {
  let text = String(src || '').normalize('NFC');
  const map = new Map();
  const by = new Map();
  const dem = {};
  const tag = (loai, goc) => {
    const key = `${loai}|${goc.toLocaleLowerCase('vi')}`;
    if (!by.has(key)) {
      dem[loai] = (dem[loai] || 0) + 1;
      const t = `[${loai} ${dem[loai]}]`;
      by.set(key, t);
      map.set(t, goc);
    }
    return by.get(key);
  };
  for (const [loai, re, g] of RULES) {
    text = text.replace(re, (m, a) => {
      if (!g) return tag(loai, m);
      const goc = a.trim();
      return m.slice(0, m.length - a.length) + ' ' + tag(loai, goc);
    });
  }
  // Đã che "Trần Văn Bình" thì "Bình" đứng riêng ở câu sau cũng là người đó.
  for (const [t, goc] of [...map]) {
    if (!t.startsWith('[họ tên')) continue;
    const ten = goc.split(' ').at(-1);
    if (ten.length < 2 || goc === ten) continue;
    text = text.replace(new RegExp(`(?<![\\p{L}\\p{N}] ?\\p{Lu}[\\p{Ll}]* |[\\p{L}\\p{N}])${ten}(?![\\p{L}\\p{N}]| \\p{Lu})`, 'gu'), t);
  }
  return { text, map, dem };
}

/** Trả lại chữ gốc trong câu AI viết để hiện trên máy. */
export const unmask = (s, map) => String(s || '').replace(/\[(?:thư điện tử|điện thoại|biển số|dãy số|tổ chức|địa danh|họ tên) \d+\]/g, (t) => map.get(t) ?? t);
