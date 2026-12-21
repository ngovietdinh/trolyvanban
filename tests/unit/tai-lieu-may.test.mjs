// v2.57: Tài liệu trên máy — vỏ ứng dụng chỉ đọc trong thư mục đã chọn (desktop/files.cjs); lọc, phân loại tệp.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { createFiles, inside, scan } = require('../../desktop/files.cjs');

function fixture() {
  const base = mkdtempSync(join(tmpdir(), 'tlm-'));
  const root = join(base, 'HoSo');
  mkdirSync(join(root, 'Vu an A', 'Loi khai'), { recursive: true });
  mkdirSync(join(root, '.an'), { recursive: true });
  writeFileSync(join(root, 'Vu an A', 'Ket luan.docx'), 'x');
  writeFileSync(join(root, 'Vu an A', 'Loi khai', 'BB hoi cung.pdf'), 'yy');
  writeFileSync(join(root, 'Vu an A', '~$Ket luan.docx'), 'tam');
  writeFileSync(join(root, '.an', 'bi-mat.txt'), 'z');
  writeFileSync(join(base, 'ngoai.txt'), 'ngoai');
  symlinkSync(join(base, 'ngoai.txt'), join(root, 'lien-ket.txt'));
  return { base, root };
}

test('quét thư mục: bỏ tệp ẩn, tệp tạm của Word; đường dẫn dạng a/b', async () => {
  const { root } = fixture();
  const { files, truncated } = await scan(root);
  assert.equal(truncated, false);
  const rels = files.map((f) => f.rel).sort();
  assert.deepEqual(rels, ['Vu an A/Ket luan.docx', 'Vu an A/Loi khai/BB hoi cung.pdf']);
  assert.equal(files.find((f) => f.ext === 'pdf').size, 2);
});

test('chỉ đọc trong thư mục đã chọn: chặn ../ và liên kết trỏ ra ngoài', async () => {
  const { root } = fixture();
  assert.match(await inside(root, 'Vu an A/Ket luan.docx'), /Ket luan\.docx$/);
  await assert.rejects(inside(root, '../ngoai.txt'), /ngoài thư mục/);
  await assert.rejects(inside(root, 'lien-ket.txt'), /ngoài thư mục/);
});

test('kênh IPC: chỉ thư mục đã chọn qua hộp chọn, chỉ từ trang của ứng dụng; không có lệnh ghi, xóa', async () => {
  const { base, root } = fixture();
  let picked = root;
  const opened = [];
  const f = createFiles({
    userData: base,
    dialog: { showOpenDialog: async () => ({ canceled: false, filePaths: [picked] }) },
    shell: { openPath: async (p) => (opened.push(p), ''), showItemInFolder: () => {} },
    isTrusted: (e) => e.trusted,
  });
  const ok = { trusted: true };
  const h = f.handlers;
  assert.deepEqual(Object.keys(h).sort(), ['tlvb:files-forget', 'tlvb:files-granted', 'tlvb:files-list', 'tlvb:files-open', 'tlvb:files-pick', 'tlvb:files-read', 'tlvb:files-show']);
  await assert.rejects(h['tlvb:files-list']({ trusted: false }, root), /Không được phép/);
  await assert.rejects(h['tlvb:files-list'](ok, root), /chưa được chọn/);
  const r = await h['tlvb:files-pick'](ok);
  assert.equal(r.name, 'HoSo');
  assert.equal((await h['tlvb:files-list'](ok, r.root)).files.length, 2);
  assert.equal(new TextDecoder().decode(await h['tlvb:files-read'](ok, r.root, 'Vu an A/Loi khai/BB hoi cung.pdf')), 'yy');
  await assert.rejects(h['tlvb:files-read'](ok, r.root, '../ngoai.txt'), /ngoài thư mục/);
  await h['tlvb:files-open'](ok, r.root, 'Vu an A/Ket luan.docx');
  assert.equal(opened.length, 1);
  // Thư mục cha của thư mục đã chọn không được đọc.
  await assert.rejects(h['tlvb:files-list'](ok, base), /chưa được chọn/);
  // Quyền được ghi nhớ cho lần mở sau.
  const again = createFiles({ userData: base, dialog: {}, shell: {}, isTrusted: () => true });
  assert.deepEqual(again.roots(), [r.root]);
});
