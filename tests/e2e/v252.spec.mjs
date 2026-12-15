// v2.52: Bộ luật Hình sự các thời kỳ — nguyên văn BLHS 1985, 1999, 2015, 2026; ngày thực hiện hành vi → đúng bộ luật và điều
// tương ứng; bảng đối chiếu; quy định có lợi; Phân tích vụ việc đối chiếu điều đề xuất theo ngày.
import { test, expect } from '@playwright/test';
import { trackErrors, freshApp } from './helpers.mjs';

test.describe('v2.52 — Bộ luật Hình sự các thời kỳ', () => {
  test('mở điều theo bộ luật, nhập ngày thực hiện hành vi → chuyển sang BLHS 1999 Điều 104, đối chiếu và quy định có lợi', async ({ page }) => {
    const t = trackErrors(page);
    await freshApp(page, '#bo-luat/blhs-2015/134');
    await expect(page.locator('[data-bluat-article="134"] .bl-title')).toContainText('Điều 134. Tội cố ý gây thương tích');
    await expect(page.locator('[data-bluat-ver="blhs-2015"]')).toHaveAttribute('aria-pressed', 'true');
    const map = page.locator('.bluat-map');
    await expect(map).toContainText('Điều 116');
    await expect(map).toContainText('Điều 104');
    await expect(map).toContainText('Điều 109');
    await expect(page.locator('.bluat-time')).toContainText('Nhập ngày thực hiện hành vi');
    // Ngày 12/05/2016 → BLHS 1999, điều tương ứng 104.
    await page.fill('[data-bluat-date]', '2016-05-12');
    await page.locator('[data-bluat-date]').dispatchEvent('change');
    await expect(page).toHaveURL(/#bo-luat\/blhs-1999\/104$/);
    await expect(page.locator('[data-bluat-article="104"]')).toBeVisible();
    await expect(page.locator('[data-bluat-ver="blhs-1999"] .badge')).toHaveText('Theo ngày');
    await expect(page.locator('[data-bluat-applied]')).toContainText('Bộ luật Hình sự năm 1999');
    const time = page.locator('.bluat-time');
    await expect(time).toContainText('Hành vi thực hiện ngày 12/05/2016: áp dụng Bộ luật Hình sự năm 1999');
    await expect(time.locator('.bluat-cmp')).toContainText('BLHS 2015 (bản 2025) Điều 134');
    await expect(time.locator('.bluat-cmp')).toContainText('nặng hơn');
    // Ngày được nhớ: tải lại vẫn ở đúng chỗ.
    await page.reload();
    await expect(page.locator('[data-bluat-date]')).toHaveValue('2016-05-12');
    await expect(page.locator('[data-bluat-article="104"]')).toBeVisible();
    // Chuyển sang BLHS 2026 bằng nút bộ luật, tìm theo tên tội và số điều.
    await page.click('[data-bluat-ver="blhs-2026"]');
    await expect(page).toHaveURL(/#bo-luat\/blhs-2026$/);
    await expect(page.locator('.bluat-info')).toContainText('36/2026/QH16');
    await page.fill('[data-bluat-q]', 'giet nguoi');
    await expect(page.locator('.bl-results')).toContainText('Điều 105. Tội giết người');
    await page.fill('[data-bluat-q]', '');
    await page.locator('[data-bluat-q]').fill('237');
    await page.locator('[data-bluat-q]').press('Enter');
    await expect(page).toHaveURL(/#bo-luat\/blhs-2026\/237$/);
    await expect(page.locator('[data-bluat-article="237"] .bl-title')).toContainText('ma túy');
    t.assertClean();
  });

  test('bản 2015 hiện hành: điều bị sửa đổi có nhãn và chú thích hợp nhất; chương bị bãi bỏ mở bản trước khi bãi bỏ theo ngày', async ({ page }) => {
    await freshApp(page, '#bo-luat/blhs-2015/251');
    await expect(page.locator('.bluat-badges')).toContainText('Sửa đổi bởi Luật số 86/2025/QH15');
    await page.locator('.bluat-notes summary').click();
    await expect(page.locator('.bluat-notes li').first()).toContainText('Luật số 86/2025/QH15');
    // Ngày 01/06/2026, giải quyết 01/4/2027: BLHS 2026 bỏ tử hình ở điều tương ứng (Điều 237) — Nghị quyết 54.
    await page.fill('[data-bluat-date]', '2026-06-01');
    await page.locator('[data-bluat-date]').dispatchEvent('change');
    await page.fill('[data-bluat-xx]', '2027-04-01');
    await page.locator('[data-bluat-xx]').dispatchEvent('change');
    await expect(page.locator('.bluat-time')).toContainText('bỏ hình phạt tử hình');
    await expect(page.locator('.bluat-time')).toContainText('Nghị quyết 54/2026/QH16');
    // Điều 91 (Chương XII, bãi bỏ từ 01/01/2026): hành vi 2025 → nguyên văn trước khi bãi bỏ.
    await page.goto('/app.html#bo-luat/blhs-2015-2017/91');
    await page.fill('[data-bluat-date]', '2025-09-01');
    await page.locator('[data-bluat-date]').dispatchEvent('change');
    await expect(page.locator('.bluat-time')).toContainText('bị bãi bỏ bởi Luật số 59/2024/QH15 từ 01/01/2026');
  });

  test('Phân tích vụ việc: ngày thực hiện hành vi → điều đề xuất được đối chiếu sang bộ luật có hiệu lực', async ({ page }) => {
    await freshApp(page, '#legal/vu-viec');
    await page.fill('[data-manual]', 'Nguyễn Văn A dùng dao đâm anh B gây thương tích, tỷ lệ tổn thương cơ thể 25%.');
    await page.fill('[data-wz-date]', '2016-05-12');
    await page.locator('[data-wz-date]').dispatchEvent('change');
    await expect(page.locator('[data-wz-date-say]')).toContainText('Bộ luật Hình sự năm 1999');
    await page.click('[data-analyze]');
    const card = page.locator('[data-crime-card="134"]');
    await expect(card).toBeVisible({ timeout: 20000 });
    await expect(card.locator('[data-wz-lt]')).toContainText('BLHS 1999 — Điều 104');
    await expect(card.locator('[data-wz-lt] a')).toHaveAttribute('href', '#bo-luat/blhs-1999/104');
  });

  test('điện thoại 375px: không cuộn ngang, bảng đối chiếu xếp dọc', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 800 });
    await freshApp(page, '#bo-luat/blhs-2015/173');
    await expect(page.locator('.bluat-map table')).toBeVisible();
    const sw = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(sw).toBeLessThanOrEqual(375);
    await expect(page.locator('.bluat-map thead')).toBeHidden();
  });
  test('v2.53 — Công văn 732/TANDTC-PC: phụ lục, liên kết điều BLHS 2026, ghi chú trong điều luật; Nghị quyết 37', async ({ page }) => {
    const t = trackErrors(page);
    await freshApp(page, '#bo-luat/vb/cv-732-2026');
    await expect(page.locator('.page-title')).toHaveText('Công văn 732/TANDTC-PC');
    const pl = page.locator('.bluat-pl');
    await expect(pl).toHaveCount(2);
    await expect(pl.nth(1).locator('tbody tr')).toHaveCount(85);
    await expect(pl.nth(1)).toContainText('Tội trộm cắp tài sản');
    await pl.nth(1).locator('tbody tr').nth(2).getByRole('link', { name: '156' }).click();
    await expect(page).toHaveURL(/#bo-luat\/blhs-2026\/156$/);
    await expect(page.locator('.bluat-cv')).toContainText('Phụ lục II, mục 3');
    await page.goto('/app.html#bo-luat/blhs-2026/237');
    await expect(page.locator('.bluat-cv')).toContainText('hình phạt tử hình bị bỏ');
    await page.click('[data-bluat-guide="nq-37-2026"]');
    await expect(page).toHaveURL(/#bo-luat\/vb\/nq-37-2026$/);
    await expect(page.locator('[data-bluat-article="5"] .bl-title')).toContainText('Điều 5.');
    await expect(page.locator('.bluat-info')).toContainText('31/08/2029');
    t.assertClean();
  });
});
