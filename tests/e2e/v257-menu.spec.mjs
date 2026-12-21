// v2.57: thanh menu gộp thành nhóm sổ ra; Tài liệu trên máy (bản cài, chỉ đọc) — giả lập vỏ ứng dụng.
import { test, expect } from '@playwright/test';
import { freshApp, trackErrors } from './helpers.mjs';

/** Vỏ ứng dụng giả: một thư mục "HoSo" có 3 tệp; ghi lại thao tác mở / hiện trong thư mục. */
const fakeDesktop = () => {
  const files = [
    { rel: 'Vu an A/Ket luan dieu tra.docx', name: 'Ket luan dieu tra.docx', ext: 'docx', size: 48213, mtime: Date.UTC(2026, 11, 10) },
    { rel: 'Vu an A/Loi khai/BB hoi cung lan 1.pdf', name: 'BB hoi cung lan 1.pdf', ext: 'pdf', size: 1288000, mtime: Date.UTC(2026, 11, 12) },
    { rel: 'Anh hien truong.jpg', name: 'Anh hien truong.jpg', ext: 'jpg', size: 512, mtime: Date.UTC(2026, 10, 2) },
  ];
  window.__tlmLog = [];
  window.tlvbDesktop = Object.freeze({
    platform: 'win32',
    os: 'Windows',
    ready: () => {},
    version: async () => ({ web: '0', packaged: '0', shell: '0' }),
    update: { check: async () => ({ available: false, notes: [] }), apply: async () => ({}), onProgress: () => () => {} },
    files: {
      pick: async () => ({ root: 'D:\\HoSo', name: 'HoSo' }),
      forget: async () => true,
      granted: async () => ['D:\\HoSo'],
      list: async () => ({ files, truncated: false }),
      open: async (root, rel) => (window.__tlmLog.push(['open', rel]), true),
      show: async (root, rel) => (window.__tlmLog.push(['show', rel]), true),
      read: async () => new Uint8Array([1, 2, 3]),
    },
  });
};

test.describe('Thanh menu theo nhóm', () => {
  test('nhóm sổ ra / thu lại, nhóm của trang đang mở tự sổ, ghi nhớ sau khi tải lại', async ({ page, isMobile }) => {
    test.skip(isMobile, 'thanh bên trên máy tính');
    const t = trackErrors(page);
    await freshApp(page, '#bo-luat/ttlt-01-2026');
    const phapLuat = page.locator('[data-sb-toggle="phap-luat"]');
    await expect(phapLuat).toHaveAttribute('aria-expanded', 'true');
    await expect(page.locator('.sidebar [data-nav="bo-luat/vks"]')).toHaveAttribute('aria-current', 'page');
    const congCu = page.locator('[data-sb-toggle="cong-cu"]');
    await expect(congCu).toHaveAttribute('aria-expanded', 'false');
    await expect(page.locator('.sidebar [data-nav="spell"]')).toBeHidden();
    await congCu.click();
    await expect(page.locator('.sidebar [data-nav="spell"]')).toBeVisible();
    await page.reload();
    await expect(page.locator('[data-sb-toggle="cong-cu"]')).toHaveAttribute('aria-expanded', 'true');
    // Bàn phím: Enter trên tên nhóm.
    await page.locator('[data-sb-toggle="cong-cu"]').focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('[data-sb-toggle="cong-cu"]')).toHaveAttribute('aria-expanded', 'false');
    // Bản web không có mục Tài liệu trên máy.
    await page.locator('[data-sb-toggle="van-ban"]').click();
    await expect(page.locator('.sidebar [data-nav="docs"]')).toBeVisible();
    await expect(page.locator('.sidebar [data-nav="tai-lieu-may"]')).toBeHidden();
    t.assertClean();
  });

  test('bản web mở Tài liệu trên máy: báo chỉ có ở bản cài', async ({ page }) => {
    await freshApp(page, '#tai-lieu-may');
    await expect(page.locator('.tlm-page h3')).toHaveText('Chỉ có ở bản cài trên máy tính');
  });
});

test.describe('Tài liệu trên máy (bản cài)', () => {
  test('chọn thư mục, tìm, lọc, mở tệp, gắn vào hồ sơ, xem ở hồ sơ vụ án', async ({ page }) => {
    const t = trackErrors(page);
    await page.addInitScript(fakeDesktop);
    await freshApp(page, '#cases');
    await page.evaluate(async () => {
      const { casesRepo } = await import('/assets/js/legal/repo.js');
      casesRepo.save({ id: 'vu-a', ten: 'Vụ trộm cắp tài sản tại xã A', persons: [] });
    });
    await page.goto('/app.html#tai-lieu-may');
    await expect(page.locator('.sidebar [data-nav="tai-lieu-may"]')).toHaveAttribute('aria-current', 'page');
    await expect(page.locator('.tlm-page .empty h3')).toHaveText('Chưa có thư mục nào');
    await page.locator('.empty [data-tlm-add]').click();
    await expect(page).toHaveURL(/#tai-lieu-may\/0$/);
    await expect(page.locator('.tlm-table tbody tr')).toHaveCount(3);
    await expect(page.locator('.tlm-table tbody tr').first()).toContainText('BB hoi cung lan 1.pdf');
    await expect(page.locator('.tlm-table tbody tr').first()).toContainText('1,2 MB');
    await page.fill('[data-tlm-q]', 'ket luan');
    await expect(page.locator('.tlm-table tbody tr')).toHaveCount(1);
    await page.fill('[data-tlm-q]', '');
    await page.click('[data-tlm-type="pdf"]');
    await expect(page.locator('.tlm-table tbody tr')).toHaveCount(1);
    await page.click('[data-tlm-type=""]');
    await page.locator('.tlm-table [data-tlm-open]', { hasText: 'Ket luan dieu tra.docx' }).click();
    await expect.poll(() => page.evaluate(() => window.__tlmLog)).toEqual([['open', 'Vu an A/Ket luan dieu tra.docx']]);
    // Gắn vào hồ sơ: chọn hồ sơ rồi bấm Gắn.
    await page.selectOption('[data-tlm-case]', 'vu-a');
    const row = page.locator('.tlm-table tr', { hasText: 'Ket luan dieu tra.docx' });
    await row.locator('[data-tlm-link]').click();
    await expect(row.locator('.tlm-gan')).toContainText('Vụ trộm cắp tài sản tại xã A');
    await page.check('[data-tlm-only]');
    await expect(page.locator('.tlm-table tbody tr')).toHaveCount(1);
    // Hồ sơ vụ án có tab Tệp trên máy.
    await page.goto('/app.html#cases/vu-a/tep-may');
    await expect(page.locator('[data-tab="tep-may"]')).toHaveText('Tệp trên máy (1)');
    await page.locator('[data-tep-show]').click();
    await expect.poll(() => page.evaluate(() => window.__tlmLog.at(-1))).toEqual(['show', 'Vu an A/Ket luan dieu tra.docx']);
    t.assertClean();
  });

  test('điện thoại 375px: không cuộn ngang', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 800 });
    await page.addInitScript(fakeDesktop);
    await freshApp(page, '#tai-lieu-may');
    await page.locator('.empty [data-tlm-add]').click();
    await expect(page.locator('.tlm-table tbody tr')).toHaveCount(3);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  });
});
