import { expect, test } from '@playwright/test'

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 })

test('独立拉坯测试只记录连续拖动，取消测试和返回游戏均保留原稿', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  const client = await page.context().newCDPSession(page)
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd' | 'touchCancel', ...points: number[][]) =>
    client.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) })
  const tap = (name: string) => page.getByRole('button', { name, exact: true }).tap()
  const read = page.locator('output')
  const timer = page.locator('.timer')
  await page.goto('/')
  await page.locator('.beacon').waitFor()
  await touch('touchStart', [195, 369])
  await touch('touchMove', [195, 480])
  await touch('touchEnd')
  await expect(read).toContainText('5.2 cm')
  const initial = await read.textContent()
  await page.reload()
  await expect(read).toHaveText(initial!)
  await expect(timer).toHaveCount(0)
  expect(
    await page.evaluate(() =>
      performance.getEntriesByType('resource').some((item) => item.name.includes('/Trial-')),
    ),
  ).toBe(false)

  await page.goto('/?fps=1')
  await tap('准备好了')
  await expect(read).toContainText('8.0 cm')
  const begin = async () => {
    await touch('touchStart', [282, 385])
    await touch('touchMove', [301, 360])
    await expect(timer).toHaveText(/^\d+ 秒$/)
  }
  await touch('touchStart', [42, 271])
  await touch('touchMove', [53, 271])
  await touch('touchEnd')
  await expect(timer).toHaveText('重新拖动')
  await begin()
  await touch('touchCancel')
  await expect(timer).toHaveText('重新拖动')
  await begin()
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await touch('touchEnd')
  await expect(timer).toHaveText('重新拖动')
  await begin()
  await page.setViewportSize({ width: 844, height: 390 })
  await expect(timer).toHaveText('重新拖动')
  await touch('touchEnd')
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(page.locator('canvas[aria-label="陶轮与陶泥"]')).toHaveCSS('width', '390px')
  await begin()
  await expect(timer).toHaveText('重新拖动')
  await touch('touchEnd')
  await expect(page.locator('.report')).toHaveCount(0)
  await begin()
  await touch('touchStart', [301, 360], [110, 375])
  await expect(timer).toHaveText('重新拖动')
  await touch('touchEnd')
  await expect(page.locator('.report')).toHaveCount(0)
  await tap('查看拉坯测试说明')
  await tap('回到游戏')
  await expect(read).toHaveText(initial!)
  await expect(timer).toHaveCount(0)
  await page.goto('/?fps=1')
  await tap('准备好了')
  await begin()
  const start = Date.now()
  while (Date.now() - start < 3550) {
    const phase = (Date.now() - start) / 250
    await touch('touchMove', [282 + Math.sin(phase) * 20, 368 + Math.cos(phase) * 24])
  }
  await touch('touchEnd')
  await expect(page.getByRole('dialog', { name: '短测结果' })).toBeVisible()
  await expect(page.locator('.report')).toContainText('帧间隔 P95')
  await expect(page.locator('.report')).toContainText('触控')
  await tap('回游戏')
  await expect(read).toHaveText(initial!)
  expect(errors).toEqual([])
})
