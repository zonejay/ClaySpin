import { test, expect } from '@playwright/test'

// All dimensions are driven by pointer displacements at 1440×900. No
// calls into the model or injected saved games are used in these tests.
for (const vase of [true, false]) {
  const name = vase ? '一枝春' : '檐下浅碗'
  test(name + '对照虚线拉坯、上釉并查看适配的摆件', async ({ page }, info) => {
    const button = (text: string) => page.getByRole('button', { name: text, exact: true })
    const click = (text: string) => button(text).click({ timeout: 18000 })
    const shot = (id: string) => page.screenshot({ path: info.outputPath(id + '.png') })
    const drag = async (x: number, y: number, dx: number, dy: number, steps = 3) => {
      await page.mouse.move(x, y)
      await page.mouse.down()
      await page.mouse.move(x + dx, y + dy, { steps })
      await page.mouse.up()
      await page.waitForTimeout(660)
    }
    await page.goto('/')
    await click('切换委托')
    await page.getByText(name, { exact: true }).click()
    await click('跳过引导')
    await click('目标线')
    await click('正视')
    await page.waitForTimeout(1450)
    if (vase) {
      await drag(720, 558, 0, 106)
      await drag(849, 567, 0, -324, 5)
      await drag(847, 261, -60, 0, 4)
      await drag(812, 199, -35, 0, 4)
      await drag(847, 538, 27, 0)
      await drag(828, 682, -21, 0)
    } else {
      await drag(720, 424, 0, 108)
      await drag(936, 436, 1, -64)
      await drag(938, 427, 82, 0)
      await drag(945, 327, 144, 0)
      await drag(907, 568, -41, 0)
    }
    await expect(page.locator('output')).toContainText(vase ? '20.0 cm' : '6.0 cm')
    await shot('comparison')
    await click('目标线')
    await click('回正')
    await page.waitForTimeout(1200)
    await click('暂停转盘')
    await shot(vase ? 'narrow' : 'wide')
    await click('修坯')
    await click('定型')
    await expect(button(vase ? '青瓷绿' : '靛蓝')).toHaveAttribute('aria-pressed', 'true')
    if (vase) await drag(748, 259, -1, 484, 5)
    else await drag(983, 408, -1, 303, 4)
    await click('入窑')
    await click('开窑')
    await expect(button('摆件')).toHaveAttribute('aria-pressed', 'true')
    await page.waitForTimeout(1300)
    await shot('display')
    await click('摆件')
    await expect(button('摆件')).toHaveAttribute('aria-pressed', 'false')
    expect(parseInt(await page.locator('.result strong').innerText())).toBeGreaterThanOrEqual(85)
    if (!vase) {
      // Put away the bowl, start a different draft and deliver from the shelf.
      await click('收藏')
      await expect(button('已收藏')).toBeDisabled()
      await click('重做')
      await click('切换委托')
      await page.getByText('清晨茶盏', { exact: true }).click()
      await page.waitForTimeout(1000)
      await drag(720, 368, 0, 110)
      await expect(button('修坯')).toBeEnabled()
      await click('作品架')
      await expect(page.locator('.gallery')).toContainText('待交付')
      await page.locator('.gallery b').click()
    }
    await click('交付')
    await expect(page.locator('.reward')).toContainText('已交付')
    if (!vase) {
      await click('返回')
      await page.reload()
      await expect(button('修坯')).toBeEnabled()
      await expect(page.getByText('清晨茶盏', { exact: true })).toBeVisible()
    }
    await click('釉色匣')
    await expect(page.locator('.cabinet > div').filter({ hasText: '琥珀' })).toContainText('已拥有')
    await expect(button('兑换乌金')).toBeDisabled()
  })
}
