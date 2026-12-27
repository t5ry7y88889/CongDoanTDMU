const { test, expect } = require('@playwright/test');
const AxeBuilder = require('@axe-core/playwright').default;

const EXPECTED_NAV_LABELS = [
  'Trang chủ',
  'Giới thiệu',
  'Cơ cấu tổ chức',
  'Tin tức',
  'Phúc lợi đoàn viên',
  'Văn bản',
  'Biểu mẫu',
  'Liên hệ & Góp ý'
];

const PUBLIC_ROUTES = [
  { path: '/', titleContains: 'Công Đoàn' },
  { path: '/gioi-thieu', titleContains: 'Giới thiệu' },
  { path: '/co-cau-to-chuc?tab=ban-chap-hanh', titleContains: 'Cơ cấu' },
  { path: '/co-cau-to-chuc?tab=16-to-cong-doan', titleContains: 'Cơ cấu' },
  { path: '/tin-tuc', titleContains: 'Tin tức' },
  { path: '/phuc-loi-doan-vien', titleContains: 'Phúc lợi' },
  { path: '/van-ban', titleContains: 'Văn bản' },
  { path: '/bieu-mau', titleContains: 'Biểu mẫu' },
  { path: '/lien-he', titleContains: 'Liên hệ' }
];

function collectConsoleErrors(page) {
  const errors = [];
  page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      errors.push(`console.error: ${msg.text()}`);
    }
  });
  return errors;
}

test.describe('Public Portal E2E & Accessibility', () => {
  test('8-item primary navbar contract is intact', async ({ page }) => {
    await page.goto('/', { waitUntil: 'networkidle' });
    const navTexts = await page.locator('nav .nav-link, nav .dropdown-toggle').allInnerTexts();
    const cleaned = navTexts.map((t) => t.replace(/\s+/g, ' ').trim()).filter(Boolean);
    for (const label of EXPECTED_NAV_LABELS) {
      expect(cleaned.some((t) => t.includes(label)), `Missing navbar item: ${label} (got: ${cleaned.join(', ')})`).toBe(true);
    }
  });

  for (const route of PUBLIC_ROUTES) {
    test(`renders ${route.path} cleanly (0 console errors, 0 broken imgs, no overflow)`, async ({ page }) => {
      const errors = collectConsoleErrors(page);
      const res = await page.goto(route.path, { waitUntil: 'load' });
      expect(res.status()).toBeLessThan(400);
      await page.locator('h1').first().waitFor({ state: 'visible', timeout: 8000 });
      await page.waitForTimeout(400);
      const audit = await page.evaluate(() => {
        const imgs = Array.from(document.querySelectorAll('img'));
        const broken = imgs
          .filter((img) => img.offsetParent !== null && (!img.complete || img.naturalWidth === 0))
          .map((img) => img.src);
        return {
          title: document.title,
          overflowX: document.documentElement.scrollWidth > window.innerWidth,
          scrollWidth: document.documentElement.scrollWidth,
          innerWidth: window.innerWidth,
          imgCount: imgs.length,
          broken
        };
      });

      expect(audit.title.toLowerCase()).toContain(route.titleContains.toLowerCase());
      expect(audit.broken, `Broken images on ${route.path}: ${audit.broken.join(', ')}`).toEqual([]);
      expect(audit.overflowX, `Horizontal overflow on ${route.path}: ${audit.scrollWidth} > ${audit.innerWidth}`).toBe(false);
      expect(errors, `Console errors on ${route.path}: ${errors.join(' | ')}`).toEqual([]);
    });
  }

  test('mobile 390x844 has zero horizontal overflow on home and org directory', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    for (const path of ['/', '/co-cau-to-chuc?tab=ban-chap-hanh', '/co-cau-to-chuc?tab=16-to-cong-doan']) {
      await page.goto(path, { waitUntil: 'networkidle' });
      const overflow = await page.evaluate(() => ({
        overflowX: document.documentElement.scrollWidth > window.innerWidth,
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth
      }));
      expect(overflow.overflowX, `Mobile overflow on ${path}: ${overflow.scrollWidth} > ${overflow.innerWidth}`).toBe(false);
    }
  });

  test('2-tier union branch directory shows real CĐBP and masks personal mobile PII', async ({ page }) => {
    await page.goto('/co-cau-to-chuc?tab=16-to-cong-doan', { waitUntil: 'networkidle' });
    await expect(page.locator('.cdbp-card')).toHaveCount(3);
    const personalMobileLinks = await page.locator('a[href^="tel:09"], a[href^="tel:03"], a[href^="tel:08"], a[href^="tel:07"], a[href^="tel:05"]').count();
    expect(personalMobileLinks).toBe(0);
    const badTelLinks = await page.locator('a[href^="tel:"]').evaluateAll((els) =>
      els.map((el) => el.getAttribute('href') || '').filter((href) => href.replace(/^tel:/, '').length > 13)
    );
    expect(badTelLinks).toEqual([]);
    await expect(page.locator('body')).toContainText('Ngô Thị Kiều Oanh');
    await expect(page.locator('body')).toContainText('Nguyễn Thị Hương');
  });

  test('axe-core accessibility audit on Home (fails only on critical violations)', async ({ page }) => {
    await page.goto('/', { waitUntil: 'networkidle' });
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa'])
      .analyze();

    const critical = results.violations.filter((v) => v.impact === 'critical');
    const summary = results.violations.map((v) => `[${v.impact}] ${v.id}: ${v.help} (${v.nodes.length} nodes)`);
    if (summary.length > 0) {
      console.log('Axe findings on /:\n  ' + summary.join('\n  '));
    }
    expect(critical, `Critical a11y violations:\n${critical.map((v) => v.id + ': ' + v.help).join('\n')}`).toEqual([]);
  });
});
