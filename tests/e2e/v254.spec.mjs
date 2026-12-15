// v2.54: ô Bộ luật dùng chung — cây hỏi đáp, phân tích vụ việc, bình luận theo bộ luật được chọn (BLHS 1985, 1999, 2015, 2026).
import { test, expect } from '@playwright/test';
import { trackErrors, freshApp } from './helpers.mjs';

// Sách mẫu tự tạo (không phải sách thật), đủ 55 điều để nạp được.
const BOOK = ['BÌNH LUẬN KHOA HỌC', 'BỘ LUẬT HÌNH SỰ MẪU', 'PHẦN THỨ HAI', 'CÁC TỘI PHẠM', 'CHƯƠNG XX', 'CÁC TỘI PHẠM VỀ MA TÚY', ...Array.from({ length: 55 }, (_, i) => `Điều ${230 + i}. Tội mẫu số ${230 + i}\nNội dung điều luật mẫu ${230 + i}.\nBình luận\nBình luận mẫu của điều ${230 + i}.`)].join('\n');

test.describe('v2.54 — chọn bộ luật cho mọi mục liên quan đến luật', () => {
  test('cây hỏi đáp: số điều, tên tội, nguyên văn theo bộ luật chọn; tội mới của BLHS 2026; tội bị bãi bỏ ẩn đi', async ({ page }) => {
    const t = trackErrors(page);
    await freshApp(page, '#legal/251');
    const pick = page.locator('[data-edition-sel]');
    await expect(pick).toBeVisible();
    await expect(page.locator('.lg-crime-art strong')).toHaveText('251');
    await pick.selectOption('blhs-1999');
    await expect(page.locator('.lg-crime-art strong')).toHaveText('194');
    await expect(page.locator('.lg-crime h1')).toContainText('chiếm đoạt chất ma túy');
    await expect(page.locator('.lg-nguyen-van summary')).toContainText('Nguyên văn Điều 194 BLHS 1999');
    await expect(page.locator('.lg-crime .note').filter({ hasText: 'tương ứng Điều 251 BLHS 2015' })).toHaveCount(1);
    await pick.selectOption('blhs-2026');
    await expect(page.locator('.lg-crime-art strong')).toHaveText('237');
    // Tìm theo số điều BLHS 2026 và tội chỉ có trong BLHS 2026.
    await page.fill('[data-q]', '190');
    await expect(page.locator('.lg-hits')).toContainText('tài sản mã hóa');
    await page.fill('[data-q]', 'tao hon');
    await expect(page.locator('.lg-hits')).toHaveCount(0);
    await page.fill('[data-q]', '');
    await expect(page.locator('.lg-ed-note')).toContainText('BLHS 2026');
    // Lựa chọn được nhớ; màn hình không liên quan đến luật thì ẩn ô chọn.
    await page.reload();
    await expect(page.locator('[data-edition-sel]')).toHaveValue('blhs-2026');
    await expect(page.locator('.lg-crime-art strong')).toHaveText('237');
    await page.goto('/app.html#dashboard');
    await expect(page.locator('[data-edition-pick]')).toBeHidden();
    t.assertClean();
  });

  test('phân tích vụ việc theo ngày hành vi: tự chọn BLHS 1999; BLHS 2026 nhận tội mới', async ({ page }) => {
    const t = trackErrors(page);
    await freshApp(page, '#legal/vu-viec');
    await page.fill('[data-manual]', 'A bán trái phép 2 gam heroin cho B lấy 1.000.000 đồng thì bị bắt quả tang.');
    await page.fill('[data-wz-date]', '2016-05-12');
    await page.locator('[data-wz-date]').dispatchEvent('change');
    await expect(page.locator('[data-edition-sel] option[value="auto"]')).toContainText('BLHS 1999');
    await page.click('[data-analyze]');
    await expect(page.locator('[data-crime-card] .wz-art strong').first()).toHaveText('194');
    await expect(page.locator('.wz-body, [data-wz-body]').first()).toContainText('Đề xuất theo BLHS 1999');
    await page.click('[data-redo]');
    await page.fill('[data-manual]', 'Nguyễn Văn A thao túng thị trường tài sản mã hóa, tạo giao dịch ảo đẩy giá rồi bán tài sản mã hóa thu lợi bất chính.');
    await page.locator('[data-edition-sel]').selectOption('blhs-2026');
    await page.click('[data-analyze]');
    await expect(page.locator('[data-crime-card="blhs-2026:190"] .wz-art strong')).toHaveText('190');
    t.assertClean();
  });

  test('bình luận theo bộ luật: sách BLHS 2026 chưa nạp → hướng dẫn; bấm điều BLHS 2026 → bình luận điều tương ứng BLHS 2015', async ({ page }) => {
    const t = trackErrors(page);
    await freshApp(page, '#binh-luan/blhs-2015');
    await page.locator('[data-bl-file]').setInputFiles({ name: 'binh-luan-mau.txt', mimeType: 'text/plain', buffer: Buffer.from(BOOK) });
    await expect(page.locator('.bl-toc')).toContainText('Điều 251.');
    await page.goto('/app.html#binh-luan/blhs-2026');
    await expect(page.locator('.bl-empty h2')).toHaveText('Chưa nạp sách bình luận BLHS 2026');
    await expect(page.locator('.bl-eds a[aria-current="page"]')).toContainText('Sách BLHS 2026');
    await page.goto('/app.html#legal/251');
    await page.locator('[data-edition-sel]').selectOption('blhs-2026');
    await expect(page.locator('.lg-crime-art strong')).toHaveText('237');
    await page.locator('.bl-badge').click();
    const modal = page.locator('.bl-modal');
    await expect(modal).toContainText('đang hiện bình luận Điều 251 BLHS 2015');
    await expect(modal).toContainText('Bình luận mẫu của điều 251.');
    t.assertClean();
  });
});
