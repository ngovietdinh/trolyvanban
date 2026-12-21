// Tài liệu trên máy (bản cài): người dùng chọn thư mục bằng hộp chọn của hệ điều hành; mã web chỉ được đọc bên trong
// các thư mục đã chọn đó — không ghi, không xóa, không đổi tên, không di chuyển tệp.
// Danh sách thư mục được cấp quyền lưu ở folders.json trong thư mục dữ liệu ứng dụng (chỉ thêm được qua hộp chọn).
const path = require('node:path');
const fs = require('node:fs/promises');
const fsSync = require('node:fs');

const MAX_FILES = 20000;
const MAX_DEPTH = 12;
const MAX_READ = 50 * 1024 * 1024;
// Thư mục hệ thống, thư mục ẩn, thư mục tạm của Word — bỏ qua khi quét.
const SKIP_DIR = /^(?:\.|\$|node_modules$|System Volume Information$|__MACOSX$)/i;
const SKIP_FILE = /^(?:\.|~\$|Thumbs\.db$|desktop\.ini$)/i;

/** Đường dẫn rel nằm trong root (sau khi phân giải liên kết)? Trả đường dẫn thật hoặc ném lỗi. */
async function inside(root, rel) {
  const realRoot = await fs.realpath(root);
  const target = path.resolve(realRoot, String(rel || ''));
  const real = await fs.realpath(target);
  const base = realRoot.endsWith(path.sep) ? realRoot : realRoot + path.sep;
  if (real !== realRoot && !real.startsWith(base)) throw new Error('Tệp nằm ngoài thư mục đã chọn');
  return real;
}

/** Quét thư mục → [{ rel, name, ext, size, mtime }] (tối đa MAX_FILES tệp). */
async function scan(root) {
  const realRoot = await fs.realpath(root);
  const out = [];
  let truncated = false;
  async function walk(dir, depth) {
    if (out.length >= MAX_FILES) return (truncated = true);
    let ents;
    try {
      ents = await fs.readdir(dir, { withFileTypes: true });
    } catch {
      return; // thư mục con không có quyền đọc → bỏ qua
    }
    for (const e of ents) {
      if (out.length >= MAX_FILES) return (truncated = true);
      const full = path.join(dir, e.name);
      if (e.isDirectory()) {
        if (!SKIP_DIR.test(e.name) && depth < MAX_DEPTH) await walk(full, depth + 1);
      } else if (e.isFile() && !SKIP_FILE.test(e.name)) {
        try {
          const st = await fs.stat(full);
          out.push({ rel: path.relative(realRoot, full).split(path.sep).join('/'), name: e.name, ext: path.extname(e.name).slice(1).toLowerCase(), size: st.size, mtime: st.mtimeMs });
        } catch {}
      }
    }
  }
  await walk(realRoot, 0);
  return { files: out, truncated };
}

function createFiles({ userData, dialog, shell, isTrusted }) {
  const file = path.join(userData, 'folders.json');
  let roots = [];
  try {
    roots = JSON.parse(fsSync.readFileSync(file, 'utf8')).filter((x) => typeof x === 'string');
  } catch {}
  const save = () => {
    try {
      fsSync.writeFileSync(file, JSON.stringify(roots));
    } catch {}
  };
  const granted = (root) => {
    if (!roots.includes(root)) throw new Error('Thư mục chưa được chọn trong phần mềm');
    return root;
  };
  const guard = (fn) => async (e, ...args) => {
    if (!isTrusted(e)) throw new Error('Không được phép');
    return fn(...args);
  };
  return {
    roots: () => [...roots],
    handlers: {
      'tlvb:files-pick': guard(async () => {
        const r = await dialog.showOpenDialog({ title: 'Chọn thư mục tài liệu', properties: ['openDirectory'] });
        if (r.canceled || !r.filePaths[0]) return null;
        const root = await fs.realpath(r.filePaths[0]);
        if (!roots.includes(root)) {
          roots.push(root);
          save();
        }
        return { root, name: path.basename(root) || root };
      }),
      'tlvb:files-forget': guard(async (root) => {
        roots = roots.filter((x) => x !== root);
        save();
        return true;
      }),
      'tlvb:files-granted': guard(async () => [...roots]),
      'tlvb:files-list': guard(async (root) => scan(granted(String(root)))),
      'tlvb:files-open': guard(async (root, rel) => {
        const err = await shell.openPath(await inside(granted(String(root)), rel));
        if (err) throw new Error(err);
        return true;
      }),
      'tlvb:files-show': guard(async (root, rel) => {
        shell.showItemInFolder(await inside(granted(String(root)), rel));
        return true;
      }),
      'tlvb:files-read': guard(async (root, rel) => {
        const real = await inside(granted(String(root)), rel);
        const st = await fs.stat(real);
        if (!st.isFile()) throw new Error('Không phải tệp');
        if (st.size > MAX_READ) throw new Error('Tệp lớn hơn 50 MB');
        return new Uint8Array(await fs.readFile(real));
      }),
    },
  };
}

module.exports = { createFiles, inside, scan, MAX_FILES };
