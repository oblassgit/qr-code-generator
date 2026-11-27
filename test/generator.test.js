const assert = require('node:assert/strict');
const { test } = require('node:test');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
const { readFile } = require('node:fs/promises');
const { chromium } = require('playwright');
const jsQR = require('jsqr');
const { PNG } = require('pngjs');

const pageUrl = pathToFileURL(path.resolve(__dirname, '../index.html')).href;

function decodePng(buffer) {
  const image = PNG.sync.read(buffer);
  const decoded = jsQR(new Uint8ClampedArray(image.data), image.width, image.height);
  assert.ok(decoded, 'The image must be independently decodable');
  return { image, text: decoded.data };
}

async function canvasPng(page) {
  const data = await page.locator('canvas').evaluate((canvas) => canvas.toDataURL('image/png'));
  return Buffer.from(data.split(',')[1], 'base64');
}

test('browser-only QR generator', async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());

  async function openPage() {
    const page = await browser.newPage();
    t.after(() => page.close());
    await page.context().setOffline(true);
    page.on('pageerror', (error) => assert.fail(error.message));
    page.on('request', (request) => {
      assert.equal(new URL(request.url()).protocol, 'file:', 'No network service should be used');
    });
    await page.goto(pageUrl);
    return page;
  }

  await t.test('empty input gives accessible feedback and supports keyboard navigation', async () => {
    const page = await openPage();
    assert.equal(await page.locator('#download').isDisabled(), true);
    assert.equal(await page.locator('canvas').isVisible(), false);
    await page.keyboard.press('Tab');
    assert.equal(await page.locator('#content').evaluate((el) => el === document.activeElement), true);
    await page.locator('#content').fill(' \n\t ');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Enter');
    assert.match(await page.locator('#status').textContent(), /Add a link or some text/);
    assert.equal(await page.locator('#content').getAttribute('aria-invalid'), 'true');
    assert.equal(await page.locator('#content').evaluate((el) => el === document.activeElement), true);
    assert.equal(await page.locator('#download').isDisabled(), true);
  });

  await t.test('URL, exact whitespace, multiline text, and Unicode payloads scan correctly', async () => {
    const page = await openPage();
    for (const text of [
      'https://example.com/path?one=1&two=2#section',
      '  Hello, QR!\nA second line.  ',
      'Gr\u00fc\u00dfe \u4f60\u597d \u{1f680} caf\u00e9',
    ]) {
      await page.locator('#content').fill(text);
      assert.equal(await page.locator('canvas').isVisible(), false);
      await page.getByRole('button', { name: 'Generate QR code' }).click();
      assert.equal(await page.locator('canvas').isVisible(), true);
      assert.equal(await page.locator('#download').isEnabled(), true);
      const { image, text: decoded } = decodePng(await canvasPng(page));
      assert.equal(decoded, text);
      assert.equal(image.width, image.height);
      assert.ok(image.width >= 768);
      assert.deepEqual([...image.data.subarray(0, image.width * 4)], Array(image.width * 4).fill(255));
    }
  });

  await t.test('downloaded PNG preserves the generated payload and resolution', async () => {
    const page = await openPage();
    const text = 'https://example.org/download';
    await page.locator('#content').fill(text);
    await page.getByRole('button', { name: 'Generate QR code' }).click();
    const downloadEvent = page.waitForEvent('download');
    await page.locator('#download').click();
    const download = await downloadEvent;
    assert.equal(download.suggestedFilename(), 'qr-code.png');
    const buffer = await readFile(await download.path());
    assert.equal(decodePng(buffer).text, text);
    assert.deepEqual(buffer, await canvasPng(page));
  });

  await t.test('edits invalidate results, overflow is recoverable, and regeneration replaces the code', async () => {
    const page = await openPage();
    const generate = page.getByRole('button', { name: 'Generate QR code' });
    await page.locator('#content').fill('first result');
    await generate.click();
    await page.locator('#content').fill('x'.repeat(3000));
    assert.equal(await page.locator('#download').isDisabled(), true);
    assert.equal(await page.locator('canvas').isVisible(), false);
    assert.equal(await page.locator('#placeholder').isVisible(), true);
    await generate.click();
    assert.match(await page.locator('#status').textContent(), /Try shorter text/);
    assert.equal(await page.locator('#download').isDisabled(), true);
    await page.locator('#content').fill('replacement');
    await generate.click();
    await generate.click();
    assert.equal(await page.locator('canvas').count(), 1);
    assert.equal(decodePng(await canvasPng(page)).text, 'replacement');
    assert.equal(await page.locator('#status').evaluate((el) => el.classList.contains('error')), false);
  });

  await t.test('mobile and desktop layouts keep input, preview, and controls within the viewport', async () => {
    const page = await openPage();
    for (const width of [320, 390, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      await page.locator('#content').fill('Mobile preview');
      await page.getByRole('button', { name: 'Generate QR code' }).click();
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      for (const selector of ['#content', 'canvas', '#download']) {
        const bounds = await page.locator(selector).boundingBox();
        assert.ok(bounds.width > 0 && bounds.x >= 0 && bounds.x + bounds.width <= width);
      }
    }
  });
});
