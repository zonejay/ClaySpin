import { expect, test } from '@playwright/test'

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
