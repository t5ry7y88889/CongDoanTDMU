const { test, expect } = require('@playwright/test');

const ADMIN_EMAIL = process.env.E2E_ADMIN_EMAIL || 'admin@tdmu.edu.vn';
const ADMIN_PASSWORD = process.env.DEFAULT_SEED_PASSWORD || 'Tdmu@2026';

test.describe('Admin No-Code CMS E2E', () => {
  test.beforeEach(async ({ page, request }) => {
    const loginRes = await request.post('/api/auth/login', {
      data: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD }
    });
    expect(loginRes.status()).toBe(200);
    const loginJson = await loginRes.json();
    expect(loginJson.success).toBe(true);

    await page.addInitScript(({ token, user }) => {
      localStorage.setItem('tdmu_token', token);
      localStorage.setItem('tdmu_user', JSON.stringify(user));
    }, { token: loginJson.token, user: loginJson.user });
  });

  test('Admin Settings exposes About Page, Media Library & General Config tabs', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('/admin#settings', { waitUntil: 'networkidle' });

    await expect(page.getByRole('button', { name: /Trang Giới thiệu/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /Thư viện Media/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /Cấu hình chung/i })).toBeVisible();

    await page.getByRole('button', { name: /Thư viện Media/i }).click();
    await expect(page.locator('body')).toContainText('Thư viện hình ảnh');

    await page.getByRole('button', { name: /Trang Giới thiệu/i }).click();
    await expect(page.locator('body')).toContainText('Biên tập nội dung Trang Giới thiệu');

    await page.getByRole('button', { name: /Cấu hình chung/i }).click();
    await expect(page.locator('body')).toContainText('Cấu hình thông tin chung');

    expect(errors).toEqual([]);
  });

  test('Admin Articles exposes Trash tab & Pin toggle buttons', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('/admin#articles', { waitUntil: 'networkidle' });

    await expect(page.getByRole('button', { name: /Thùng rác/i })).toBeVisible();
    const pinCount = await page.locator('button[title*="Ghim"], button[title*="ghim"]').count();
    expect(pinCount).toBeGreaterThan(0);

    await page.getByRole('button', { name: /Thùng rác/i }).click();
    await expect(page.locator('body')).toContainText(/khôi phục/i);
    expect(errors).toEqual([]);
  });

  test('Admin Organization & Users render cleanly with 0 console errors', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));

    await page.goto('/admin#organization', { waitUntil: 'networkidle' });
    await expect(page.locator('body')).toContainText('Cơ cấu tổ chức');

    await page.goto('/admin#users', { waitUntil: 'networkidle' });
    await expect(page.locator('body')).toContainText('Quản lý tài khoản');

    await page.goto('/admin#documents', { waitUntil: 'networkidle' });
    await expect(page.locator('body')).toContainText('Quản lý kho văn bản');

    expect(errors).toEqual([]);
  });
});
