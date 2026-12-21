// Tải ứng dụng máy tính ngay trong phần mềm: nhận biết hệ điều hành (Windows / macOS chip Apple / macOS Intel),
// lấy bản phát hành mới nhất trên GitHub và tải thẳng bộ cài phù hợp.
import { icon, escapeHtml } from './ui.js';
import { APP_VERSION } from './version.js';

const REPO = 'ngovietdinh/trolyvanban';
export const RELEASES_URL = `https://github.com/${REPO}/releases/latest`;

/** 'win' | 'mac' | 'linux' | 'mobile' | 'other'. */
export function detectOs() {
  const ua = navigator.userAgent || '';
  const p = navigator.userAgentData?.platform || navigator.platform || '';
  if (/Android|iPhone|iPad|iPod/i.test(ua) || (/Mac/.test(p) && navigator.maxTouchPoints > 1)) return 'mobile';
  if (/Win/i.test(p) || /Windows/i.test(ua)) return 'win';
  if (/Mac/i.test(p) || /Mac OS X/i.test(ua)) return 'mac';
  if (/Linux/i.test(p)) return 'linux';
  return 'other';
}

/** Mac chip Apple ('arm') hay Intel ('x64'); null nếu không xác định được. */
export async function detectMacArch() {
  try {
    const v = await navigator.userAgentData?.getHighEntropyValues?.(['architecture']);
    if (v?.architecture) return /arm/i.test(v.architecture) ? 'arm' : 'x64';
  } catch {}
  try {
    const gl = document.createElement('canvas').getContext('webgl');
    const ext = gl?.getExtension('WEBGL_debug_renderer_info');
    const r = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : '';
    if (/Apple M\d|Apple GPU/i.test(r)) return 'arm';
    if (/Intel|AMD|Radeon/i.test(r)) return 'x64';
  } catch {}
  return null;
}

// Tên tệp bộ cài (xem desktop/package.json artifactName và .github/workflows/desktop.yml).
const FILES = {
  win: (v) => `TroLyVanBan-${v}-win-x64.exe`,
  winSecure: (v) => `TroLyVanBan-${v}-bao-mat-win-x64.exe`,
  macArm: (v) => `TroLyVanBan-${v}-mac-arm64.dmg`,
  macIntel: (v) => `TroLyVanBan-${v}-mac-x64.dmg`,
};
const assetUrl = (v, name) => `https://github.com/${REPO}/releases/download/v${v}/${name}`;

/** Link tải thẳng bộ cài của một phiên bản (không cần GitHub API, không phải đăng nhập). */
export function directInstallers(v = APP_VERSION) {
  const assets = {};
  for (const [k, f] of Object.entries(FILES)) assets[k] = { name: f(v), url: assetUrl(v, f(v)), size: 0 };
  return { version: v, url: `https://github.com/${REPO}/releases/tag/v${v}`, assets, direct: true };
}

/**
 * Bộ cài của bản phát hành mới nhất: { version, url, assets: { win, winSecure, macArm, macIntel } }.
 * GitHub API giới hạn 60 lượt/giờ mỗi địa chỉ mạng (nhà mạng dùng chung địa chỉ nên hay hết lượt): lỗi thì dùng link
 * tải thẳng theo phiên bản đang chạy — không bao giờ đưa người dùng sang trang GitHub (trang đó có thể đòi đăng nhập).
 */
export async function latestInstallers() {
  try {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 6000);
    const res = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, { headers: { accept: 'application/vnd.github+json' }, signal: ctl.signal }).finally(() => clearTimeout(t));
    if (!res.ok) throw new Error(`GitHub ${res.status}`);
    const j = await res.json();
    const v = String(j.tag_name || '').replace(/^v/, '');
    const fallback = directInstallers(v || APP_VERSION);
    const assets = {};
    for (const [k, f] of Object.entries(FILES)) {
      const a = (j.assets || []).find((x) => x.name === f(v));
      assets[k] = a ? { name: a.name, url: a.browser_download_url, size: a.size } : fallback.assets[k];
    }
    return { version: v, url: j.html_url || fallback.url, assets };
  } catch {
    return directInstallers();
  }
}

const mb = (n) => `${Math.round(n / 1048576)} MB`;

export function openDownloadApp(ctx, { reason = '' } = {}) {
  const os = detectOs();
  ctx.modal(
    `<button class="btn btn-ghost btn-sm btn-icon modal-close" type="button" aria-label="Đóng" data-close>${icon('x')}</button>
    <h2 class="modal-title">${reason ? 'Cài bộ cài mới (một lần)' : 'Tải ứng dụng máy tính'}</h2>
    ${reason ? `<p class="note">${icon('info', 'ic-sm')}<span>${escapeHtml(reason)}</span></p>` : ''}
    <p class="hint">Cài lên Windows hoặc macOS: chạy như phần mềm riêng, dùng được khi mất mạng, tự cập nhật (chỉ tải phần thay đổi), tài khoản tạo mới có toàn quyền. Dữ liệu bản web và bản cài đặt tách riêng — chuyển bằng Xuất sao lưu / Khôi phục.</p>
    <div class="dl-body" data-dl-body><p class="hint">${icon('refresh', 'ic-sm spin')}Đang lấy bản mới nhất…</p></div>`,
    {
      className: 'dl-modal',
      label: 'Tải ứng dụng máy tính',
      async onMount(box) {
        const body = box.querySelector('[data-dl-body]');
        const arch = os === 'mac' ? await detectMacArch() : null;
        const rel = await latestInstallers();
        const rec = os === 'win' ? 'win' : os === 'mac' ? (arch === 'x64' ? 'macIntel' : arch === 'arm' ? 'macArm' : null) : null;
        const card = (key, title, sub, ic) => {
          const a = rel.assets[key];
          return `<a class="dl-card ${rec === key ? 'rec' : ''}" href="${escapeHtml(a.url)}" download data-dl="${key}">
            ${icon(ic)}<span><strong>${title}</strong><small>${sub}${a.size ? ` · ${mb(a.size)}` : ''}</small></span>
            ${rec === key ? '<em class="badge badge-success">Phù hợp máy này</em>' : ''}${icon('download', 'ic-sm')}</a>`;
        };
        body.innerHTML = `
          ${os === 'mobile' ? `<p class="note">${icon('info', 'ic-sm')}<span>Điện thoại, máy tính bảng: dùng bản web; trên trình duyệt chọn “Thêm vào màn hình chính” để mở như ứng dụng.</span></p>` : ''}
          ${os === 'mac' && !arch ? `<p class="note">${icon('info', 'ic-sm')}<span>Chưa xác định được chip của máy Mac. Xem tại  → Giới thiệu về máy Mac này: “Chip Apple M…” chọn bản chip Apple, “Bộ xử lý Intel” chọn bản Intel.</span></p>` : ''}
          <div class="dl-cards">
            ${card('win', 'Windows', 'Windows 10, 11 (64-bit) · .exe', 'panel')}
            ${card('macArm', 'macOS — chip Apple', 'M1, M2, M3, M4… · .dmg', 'command')}
            ${card('macIntel', 'macOS — chip Intel', 'macOS 13 trở lên · .dmg', 'command')}
          </div>
          <p class="hint">Phiên bản <strong>v${escapeHtml(rel.version)}</strong>. Máy trạm trong cơ quan cần chế độ bảo mật luôn bật (không kết nối Internet, không tự cập nhật): <a class="link" href="${escapeHtml(rel.assets.winSecure.url)}" download data-dl="winSecure">tải bản bảo mật cho Windows</a>.</p>
          <details class="dl-help" ${os === 'mac' || os === 'win' ? 'open' : ''}><summary>Hướng dẫn cài đặt</summary>
            <ul>
              <li><strong>Windows:</strong> chạy tệp .exe. Nếu SmartScreen cảnh báo, chọn <em>Thông tin thêm → Vẫn chạy</em>.</li>
              <li><strong>macOS:</strong> mở tệp .dmg, kéo ứng dụng vào Applications. Lần đầu mở bị chặn: mở Terminal, chạy <code>sudo xattr -cr "/Applications/Tro Ly Van Ban AI.app"</code> rồi mở lại (hoặc Cài đặt hệ thống → Quyền riêng tư &amp; Bảo mật → Vẫn mở).</li>
              <li>Đã cài rồi: ứng dụng tự báo bản mới — bấm <em>Cập nhật ngay</em>, không cần tải lại.</li>
            </ul>
          </details>`;
      },
    },
  );
}
