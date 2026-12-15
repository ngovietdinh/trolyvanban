// Gom tệp của bản web vào thư mục dist-web/ cho Cloudflare Workers (tài nguyên tĩnh).
// Cloudflare chạy tự động trước mỗi lần triển khai (wrangler.jsonc → build.command); chạy tay: node scripts/cf-build.mjs
import { cpSync, rmSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WEB_FILES } from './web-manifest.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'dist-web');
rmSync(out, { recursive: true, force: true });
mkdirSync(out);
// sw.js chỉ dùng cho bản web (bộ nhớ đệm ngoại tuyến) nên không nằm trong danh sách cập nhật của bản cài đặt.
for (const f of [...WEB_FILES, 'sw.js', '_headers', '_redirects']) if (existsSync(join(root, f))) cpSync(join(root, f), join(out, f), { recursive: true });
console.log('dist-web: đã gom', [...WEB_FILES, 'sw.js'].join(', '));
