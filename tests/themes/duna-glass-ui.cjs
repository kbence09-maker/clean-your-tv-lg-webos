const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const url = process.env.DUNA_PREVIEW || 'http://127.0.0.1:3000/launcher/';
const output = process.env.DUNA_SCREENSHOTS;

async function verify(browser, width, height) {
  const page = await browser.newPage({
    viewport: { width, height },
    locale: 'en-US',
    timezoneId: 'Europe/Budapest'
  });
  try {
    const errors = [];
    page.setDefaultTimeout(8000);
    page.on('pageerror', (error) => errors.push(error.message));
    await page.route(/^https:\/\//, (route) => route.abort());
    await page.clock.setFixedTime(new Date('2026-11-30T17:42:00Z'));
    await page.goto(url);
    await page.waitForFunction(() => !!window.HomeUIReady);
    await page.evaluate(() => Promise.all([HomeUIReady, document.fonts.ready]));
    assert.equal(await page.locator('html').getAttribute('lang'), 'hu');
    assert.equal(
      await page.evaluate(() => ThemeManager.current().id),
      'builtin:duna-glass'
    );
    assert.equal(await page.locator('#btnSettings').innerText(), 'Beállítások');
    assert.equal(await page.locator('#btnInputs').innerText(), 'Bemenetek');
    const scene = await page.locator('#homeSurface').boundingBox();
    assert.ok(Math.abs(scene.width - width) < 1);
    assert.ok(Math.abs(scene.height - height) < 1);
    const tiles = page.locator('#tiles .item');
    assert.ok((await tiles.count()) > 5);
    const firstRow = await tiles.nth(0).boundingBox();
    const secondRow = await tiles.nth(5).boundingBox();
    assert.ok(
      secondRow.y > firstRow.y && secondRow.y + secondRow.height < height
    );

    await page.mouse.move(0, 0);
    const focused = page.locator('#tiles .focused');
    const original = await focused.getAttribute('data-app-id');
    await page.keyboard.press('ArrowRight');
    assert.notEqual(await focused.getAttribute('data-app-id'), original);
    await page.keyboard.press('ArrowLeft');
    assert.equal(await focused.getAttribute('data-app-id'), original);
    await page.keyboard.press('ArrowDown');
    assert.equal(
      await focused.getAttribute('data-app-id'),
      await tiles.nth(5).getAttribute('data-app-id')
    );
    await tiles.nth(1).hover();
    assert.equal(
      await focused.getAttribute('data-app-id'),
      await tiles.nth(1).getAttribute('data-app-id')
    );
    if (output) {
      fs.mkdirSync(output, { recursive: true });
      await page.screenshot({
        path: path.join(output, 'duna-home-' + height + 'p.png'),
        animations: 'disabled'
      });
    }

    await page.keyboard.press('Enter');
    await page
      .locator('#toast')
      .getByText(/Preview ·/)
      .waitFor();
    await page.locator('#btnSettings').click();
    await page.getByText('Háttérképek', { exact: true }).first().waitFor();
    await page.locator('[data-category=wallpapers]').click();
    await page.getByRole('button', { name: 'Fájl hozzáadása' }).click();
    await page.locator('#wallpaperPhone').waitFor();
    await page.evaluate(async () => {
      const canvas = document.createElement('canvas');
      canvas.width = 1280;
      canvas.height = 720;
      const paint = canvas.getContext('2d');
      paint.fillStyle = '#182d4d';
      paint.fillRect(0, 0, canvas.width, canvas.height);
      const data = canvas.toDataURL('image/jpeg').split(',')[1];
      const bytes = Uint8Array.from(atob(data), (byte) => byte.charCodeAt(0));
      await PersonalWallpaper.receive({
        schemaVersion: 1,
        kind: 'wallpaper',
        source: 'phone',
        image: {
          mediaType: 'image/jpeg',
          width: canvas.width,
          height: canvas.height,
          size: bytes.length,
          sha256: ThemeData.hash(bytes),
          data
        },
        variants: []
      });
    });
    await page.locator('#wallpaperApply').waitFor();
    if (output && height === 1080) {
      await page.screenshot({
        path: path.join(output, 'duna-wallpaper-1080p.png'),
        animations: 'disabled'
      });
    }
    await page.locator('#wallpaperApply').click();
    await page.waitForFunction(
      () => HomeWallpaper.state().source === 'personal'
    );
    await page.reload();
    await page.waitForFunction(() => !!window.HomeUIReady);
    await page.evaluate(() => HomeUIReady);
    assert.equal(
      await page.evaluate(() => HomeWallpaper.state().source),
      'personal'
    );
    assert.deepEqual(errors, []);
    console.log(
      'PASS Duna Glass, Hungarian UI, remote focus, pointer and saved wallpaper setting at ' +
        width +
        '×' +
        height
    );
  } finally {
    await page.close();
  }
}

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.DUNA_CHROMIUM
  });
  try {
    await verify(browser, 1280, 720);
    await verify(browser, 1920, 1080);
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
