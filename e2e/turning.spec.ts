import { expect, test, type Page } from '@playwright/test'

async function expectFixedWheel(page: Page) {
  // Focus navigation can ask the browser to center an edge control.
  // The decorative background extends beyond the viewport.
  await page.getByRole('button', { name: '作品架', exact: true }).evaluate((button) => {
    button.scrollIntoView({ block: 'center', inline: 'center' })
  })
  expect(await page.getByLabel('陶轮与陶泥').boundingBox()).toMatchObject({ x: 0, y: 0 })
}

test('桌面转动与暂停共用同一抓取点，切换镜头和窗口不残留旧坯', async ({ page }, info) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (message) => {
    if (message.type() === 'error' || message.text().includes('Falling back to WebGL'))
      errors.push(message.text())
  })
  const click = (name: string) => page.getByRole('button', { name, exact: true }).click()
  const canvas = page.locator('canvas[aria-label="陶轮与陶泥"]')
  const overlay = page.locator('canvas[aria-hidden]:not([hidden])')
  const full = async () => {
    await expect(canvas).toHaveCSS('opacity', '1')
    await expect(overlay).toHaveCount(0)
  }
  const shot = (name: string) => page.screenshot({ path: info.outputPath(name + '.png') })
  await page.goto('/')
  await page.waitForLoadState('networkidle')
  await click('跳过引导')
  await expectFixedWheel(page)
  await page.mouse.move(720, 368)
  await page.mouse.down()
  await page.mouse.move(720, 484, { steps: 7 })
  await page.mouse.up()
  await expect(page.getByRole('button', { name: '修坯', exact: true })).toBeEnabled()
  await page.waitForTimeout(900)
  const read = () => page.locator('output').textContent()
  const before = await read()
  const layered = (await overlay.count()) > 0
  if (layered) {
    await expect(overlay).toHaveCount(2)
    await expect(canvas).toHaveCSS('opacity', '0')
    await expect(overlay.last()).toHaveCSS('pointer-events', 'none')
  }
  const grip = async () => {
    await page.mouse.move(887, 400)
    await page.mouse.down()
    await page.mouse.move(887, 289, { steps: 8 })
    await expect(page.locator('.contact')).toBeVisible()
    await expect(page.locator('output')).not.toHaveText(before!)
  }
  await grip()
  await shot('pulling')
  const preview = await read()
  await page.mouse.move(887, 400)
  await page.mouse.up()
  expect(await read()).toBe(before)
  await click('暂停转盘')
  await full()
  await grip()
  expect(await read()).toBe(preview)
  await page.mouse.up()
  await full()
  await click('启动转盘')
  for (const view of ['正视', '俯视', '回正']) {
    await click(view)
    if (layered) await expect(overlay).toHaveCount(2)
    await shot(view)
    expect(await read()).toBe(preview)
  }
  await page.setViewportSize({ width: 768, height: 1024 })
  await full()
  await page.setViewportSize({ width: 1440, height: 900 })
  await click('修坯')
  await click('定型')
  await expect(page.getByRole('button', { name: '入窑', exact: true })).toBeVisible()
  await full()
  expect(errors).toEqual([])
})

test.describe('高像素密度触屏', () => {
  const portrait = { width: 390, height: 844 }
  test.use({ viewport: portrait, hasTouch: true, isMobile: true, deviceScaleFactor: 3 })

  test('湿坯预览沿用原触点，横竖屏切换后暂停和施釉均恢复原画面', async ({ page }, info) => {
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    const tap = (name: string) => page.getByRole('button', { name, exact: true }).tap()
    const canvas = page.locator('canvas[aria-label="陶轮与陶泥"]')
    const overlay = page.locator('canvas[aria-hidden]:not([hidden])')
    const read = () => page.locator('output').textContent()
    const client = await page.context().newCDPSession(page)
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', ...points: [number, number][]) =>
      client.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: points.map(([x, y], id) => ({ x, y, id })),
      })
    // Exercise the fallback even on fast GPUs. Only this functional test
    // limits frame callbacks to 20 Hz. Pages tests measure normal playback.
    await page.addInitScript(() => {
      window.requestAnimationFrame = (cb) => window.setTimeout(() => cb(performance.now()), 50)
      window.cancelAnimationFrame = (id) => window.clearTimeout(id)
    })
    const preview = async () => {
      await expect(overlay).toHaveCount(2)
      await expect(canvas).toHaveCSS('opacity', '0')
      await expect(overlay.last()).toHaveCSS('pointer-events', 'none')
    }
    const full = async () => {
      await expect(overlay).toHaveCount(0)
      await expect(canvas).toHaveCSS('opacity', '1')
    }
    await page.goto('/')
    await page.waitForLoadState('networkidle')
    await tap('跳过引导')
    await preview()
    await expectFixedWheel(page)
    await expect(canvas).toHaveJSProperty('width', Math.floor(portrait.width * 1.15))
    await touch('touchStart', [195, 369])
    await touch('touchMove', [195, 484])
    await touch('touchEnd')
    await expect(page.getByRole('button', { name: '修坯', exact: true })).toBeEnabled()
    await page.waitForTimeout(900)
    const opened = await read()
    const pull = async () => {
      await touch('touchStart', [302, 390])
      for (let i = 1; i <= 5; i++) await touch('touchMove', [302, 390 - 15 * i])
      await preview()
      await expect(page.locator('.contact')).toBeVisible()
      await expect(page.locator('output')).not.toHaveText(opened!)
      return read()
    }
    const pulled = await pull()
    await page.screenshot({ path: info.outputPath('touch-preview.png'), scale: 'css' })
    await touch('touchMove', [302, 390])
    await touch('touchEnd')
    expect(await read()).toBe(opened)
    await tap('暂停转盘')
    await full()
    await expect(canvas).toHaveJSProperty('width', 624)
    await expect(canvas).toHaveJSProperty('height', 1350)
    expect(await pull()).toBe(pulled)
    await touch('touchEnd')
    await full()
    await tap('撤销')
    await expect(page.locator('output')).toHaveText(opened!)
    await tap('重做')
    await expect(page.locator('output')).toHaveText(pulled!)
    await tap('启动转盘')
    await expect(overlay).toHaveCount(2)
    await page.setViewportSize({ width: 844, height: 390 })
    await preview()
    await expectFixedWheel(page)
    await expect(canvas).toHaveCSS('width', '844px')
    await expect(canvas).toHaveJSProperty('width', Math.floor(844 * 1.15))
    expect(await read()).toBe(pulled)
    // A fast return to the grip must not suppress the very next tap.
    await touch('touchStart', [492, 155])
    await touch('touchMove', [492, 123])
    await expect(page.locator('output')).not.toHaveText(pulled!)
    await touch('touchMove', [492, 155])
    await touch('touchEnd')
    await tap('暂停转盘')
    await full()
    expect(await read()).toBe(pulled)
    await expect(canvas).toHaveJSProperty('width', Math.floor(844 * 1.8))
    await tap('启动转盘')
    await tap('修坯')
    await tap('定型')
    await expect(page.getByRole('button', { name: '入窑', exact: true })).toBeVisible()
    await full()
    expect(errors).toEqual([])
  })
})
