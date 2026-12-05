#!/usr/bin/env node
// Dựng dữ liệu nguyên văn Bộ luật Hình sự các thời kỳ (assets/data/luat/<id>.json) từ trang văn bản đã tải về (HTML).
// Văn bản quy phạm pháp luật không thuộc đối tượng bảo hộ quyền tác giả (khoản 1 Điều 15 Luật Sở hữu trí tuệ) — chỉ lấy
// nguyên văn điều luật và chú thích hợp nhất của Văn phòng Quốc hội; không lấy nội dung biên tập, tóm tắt, bình luận của trang.
//
// Cách chạy: node scripts/luat/build.mjs <id> <tệp.html> [<id> <tệp.html> …]
//   id: blhs-1985 | blhs-1999 | blhs-2015-2017 | blhs-2015 | blhs-2026 (thông tin văn bản ở LAWS bên dưới)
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
const END = /^(?:Bộ luật này (?:đã )?được Quốc hội|Luật này (?:đã )?được Quốc hội|Nghị quyết này (?:đã )?được Quốc hội|Quy định về việc thi hành|Điều \d+ của Luật số|VĂN PHÒNG QUỐC HỘI$|Số:\s*\d+\/VBHN|CHỦ TỊCH QUỐC HỘI|XÁC THỰC VĂN BẢN HỢP NHẤT|CHỦ NHIỆM|KT\. CHỦ NHIỆM|Nơi nhận|-{5,}|_{5,})/u;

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

export function buildLaw(id, html) {
  const meta = LAWS[id];
  if (!meta) throw new Error(`Không có thông tin văn bản: ${id}`);
  const { lines, notes } = htmlToLines(html);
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
    const nums = law.articles.map((a) => a.so);
    console.log(`${args[i]}: ${law.soDieu} điều (${nums[0]} → ${nums[nums.length - 1]}), ${law.articles.filter((a) => a.suaDoi).length} điều có chú thích sửa đổi`);
  }
}
