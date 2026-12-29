import { expect, test } from '@playwright/test'

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 })
test('手机触屏自由创作，草稿恢复、双指操作、保存与下一件', async ({ page }, info) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  const client = await page.context().newCDPSession(page)
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd' | 'touchCancel', ...points: number[][]) =>
    client.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) })
  async function drag(x: number, y: number, dx: number, dy: number) {
    await touch('touchStart', [x, y])
    for (let i = 1; i <= 6; i++) await touch('touchMove', [x + (dx * i) / 6, y + (dy * i) / 6])
    await touch('touchEnd')
    await page.waitForTimeout(640)
  }
  const expectCentered = async (selector: string) => {
    const box = await page.locator(selector).boundingBox()
    expect(box, selector).not.toBeNull()
    expect(Math.abs(box!.x + box!.width / 2 - 195), selector).toBeLessThan(1)
    expect(box!.x, selector).toBeGreaterThanOrEqual(0)
  }
  const shot = (name: string) => page.screenshot({ path: info.outputPath(name + '.png') })
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const tap = (name: string) => button(name).tap({ timeout: 15000 })
  await page.goto('/')
  await expect(button('切换委托')).toBeVisible()
  await page.waitForLoadState('networkidle')
  await expectCentered('.ticket')
  await shot('mobile')
  await tap('切换委托')
  await page.getByText('自由创作', { exact: true }).tap()
  await touch('touchStart', [195, 358])
  await touch('touchMove', [196, 361])
  await touch('touchEnd')
  await expect(button('撤销')).toBeDisabled()
  await drag(195, 358, 0, 115)
  await expect(button('修坯')).toBeEnabled()
  const opened = await page.locator('output').textContent()
  await touch('touchStart', [317, 385])
  await touch('touchMove', [317, 53])
  await expect(page.locator('.feedback')).toBeInViewport({ ratio: 1 })
  await touch('touchMove', [600, 159])
  await expect(page.locator('.feedback.warning')).toBeInViewport({ ratio: 1 })
  await touch('touchMove', [317, 385])
  await touch('touchEnd')
  await expect(page.locator('output')).toHaveText(opened!)
  await drag(317, 385, -4, -95)
  await expectCentered('output')
  await shot('pulled')
  const size = (await page.locator('output').textContent())!
  expect(parseFloat(size.split(' ')[1])).toBeGreaterThan(8)
  await tap('选择泥料')
  await page.getByText('白瓷土', { exact: true }).tap()
  await expect(button('选择泥料')).toContainText('白瓷土')
  await expect(page.locator('output')).toHaveText(size)
  await page.reload()
  await expect(button('选择泥料')).toContainText('白瓷土')
  await expect(page.locator('output')).toHaveText(size)
  await touch('touchStart', [295, 394])
  await touch('touchMove', [276, 396])
  await touch('touchStart', [276, 396], [116, 406])
  const pinched = (await page.locator('output').textContent())!
  await touch('touchMove', [308, 428], [97, 425])
  await touch('touchEnd')
  await expect(page.locator('output')).toHaveText(pinched)
  await tap('回正')
  await tap('修坯')
  await shot('trim')
  await page.setViewportSize({ width: 320, height: 568 })
  const tools = await page.locator('.trim .dock button').evaluateAll((nodes) =>
    nodes.map((node) => {
      const { top, height, left, width } = node.getBoundingClientRect()
      return { y: top + height / 2, left, width, height }
    }),
  )
  expect(tools).toHaveLength(7)
  for (const tool of tools) {
    expect(Math.abs(tool.y - tools[0].y)).toBeLessThan(1)
    expect(Math.min(tool.width, tool.height)).toBeGreaterThanOrEqual(44)
    expect(tool.left).toBeGreaterThanOrEqual(0)
    expect(tool.left + tool.width).toBeLessThanOrEqual(320)
  }
  const readout = (await page.locator('output').boundingBox())!
  expect(readout.y).toBeGreaterThan(568 * 0.68)
  await expect(page.locator('output')).toHaveText(pinched)
  await shot('trim-small')
  await tap('定型')
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(button('笔刷')).toBeVisible()
  await tap('青瓷绿')
  await drag(282, 369, -5, 173)
  await expectCentered('.palette')
  await shot('glaze')
  await tap('靛蓝')
  await drag(223, 339, 0, 31)
  await tap('流釉')
  await tap('撤销')
  await expect(button('重做')).toBeEnabled()
  await tap('重做')
  await page.setViewportSize({ width: 844, height: 390 })
  await expect(button('靛蓝')).toHaveAttribute('aria-pressed', 'true')
  await expect(button('撤销')).toBeEnabled()
  await page.waitForTimeout(650)
  const guide = (await page.locator('.guide').boundingBox())!
  const logo = (await page.locator('header').boundingBox())!
  const toolbar = (await page.locator('nav').boundingBox())!
  expect(guide.y + guide.height).toBeLessThanOrEqual(56)
  expect(guide.x).toBeGreaterThan(logo.x + logo.width)
  expect(guide.x + guide.width).toBeLessThan(toolbar.x)
  await shot('landscape')
  await page.setViewportSize({ width: 390, height: 844 })
  await expectCentered('.palette')
  await tap('入窑')
  await tap('跳过')
  await tap('开窑')
  await expect(button('交付')).toHaveCount(0)
  await page.getByLabel('作品名').fill('青池')
  await tap('保存作品')
  await expect(button('下一件')).toBeVisible()
  await shot('free')
  await tap('下一件')
  await expect(button('修坯')).toBeDisabled()
  await expect(page.locator('.coins')).toHaveText('0')
  await tap('作品架')
  await expect(page.getByText('青池', { exact: true })).toBeVisible()
  expect(errors).toEqual([])
})

test('数据库写入排队时立即刷新，恢复最后一次触屏操作并补写草稿', async ({ page, context }) => {
  const blocker = await context.newPage()
  await blocker.route('**/locker.html', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<title>Other tab</title>' }),
  )
  await blocker.goto('/locker.html')
  await page.bringToFront()
  await page.goto('/')
  const material = page.getByRole('button', { name: '选择泥料', exact: true })
  await material.tap()
  // A second tab holds a real write transaction until navigation commits.
  await blocker.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const request = indexedDB.open('clayspin')
        request.onerror = () => reject(request.error)
        request.onsuccess = () => {
          const tx = request.result.transaction('session', 'readwrite')
          const store = tx.objectStore('session')
          const until = performance.now() + 8000
          const hold = () => {
            store.get('unused').onsuccess = () => {
              if (performance.now() < until) hold()
              resolve()
            }
          }
          hold()
        }
      }),
  )
  await page.getByText('白瓷土', { exact: true }).tap()
  await expect(material).toContainText('白瓷土')
  await page.reload({ waitUntil: 'commit' })
  await blocker.close()
  await expect(material).toContainText('白瓷土')
  // A fresh tab does not share this page's sessionStorage.
  const fresh = await context.newPage()
  await fresh.goto('/')
  await expect(fresh.getByRole('button', { name: '选择泥料', exact: true })).toContainText('白瓷土')
})
