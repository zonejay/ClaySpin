import { expect, test } from '@playwright/test'

test.use({ viewport: { width: 820, height: 600 } })

test('保底奖励可重复积累，兑换两种釉色后刷新仍能使用完整色板', async ({ page }, info) => {
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const click = (name: string) => button(name).click({ timeout: 15000 })
  const balance = async () => Number(await page.locator('.coins').innerText())
  const openCup = async () => {
    await expect(button('修坯')).toBeDisabled()
    await page.waitForTimeout(650)
    await page.mouse.move(410, 245)
    await page.mouse.down()
    await page.mouse.move(410, 348, { steps: 3 })
    await page.mouse.up()
    await click('修坯')
    await click('定型')
    await expect(button('入窑')).toBeVisible()
  }
  await page.goto('/')
  await click('跳过引导')
  await click('暂停转盘')
  // Quick, unglazed cups deliberately miss the brief. Even a first-time player
  // who chooses to move on must be able to earn and spend the rewards.
  for (let i = 0; i < 5 && (await balance()) < 110; i++) {
    const before = await balance()
    await openCup()
    await click('入窑')
    await click('跳过')
    await click('开窑')
    await click('交付')
    await expect(button('下一单')).toBeVisible()
    expect(await balance()).toBeGreaterThan(before)
    await click('重做')
  }
  const earned = await balance()
  expect(earned).toBeGreaterThanOrEqual(110)
  await click('釉色匣')
  await click('兑换乌金')
  await expect(button('兑换乌金')).toHaveCount(0)
  await click('兑换粉青')
  await expect(page.getByText('已拥有', { exact: true })).toHaveCount(6)
  await click('关闭')
  expect(await balance()).toBe(earned - 110)
  await page.reload()
  await expect(page.locator('.coins')).toHaveText(String(earned - 110))
  await openCup()
  await expect(page.locator('.palette .chip')).toHaveCount(6)
  for (const [width, height] of [
    [390, 844],
    [320, 640],
    [844, 390],
  ]) {
    await page.setViewportSize({ width, height })
    await expect(page.locator('.palette')).toBeInViewport({ ratio: 1 })
    for (const swatch of await page.locator('.palette button').all()) {
      const box = await swatch.boundingBox()
      expect(box!.height).toBeGreaterThanOrEqual(44)
      expect(box!.width).toBeGreaterThanOrEqual(44)
      expect(box!.x).toBeGreaterThanOrEqual(0)
      expect(box!.x + box!.width).toBeLessThanOrEqual(width)
    }
    await click('乌金')
    await click('粉青')
    await expect(button('粉青')).toHaveAttribute('aria-pressed', 'true')
    await page.screenshot({ path: info.outputPath('palette-' + width + '.png') })
  }
})
