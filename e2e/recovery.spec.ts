import { test, expect } from '@playwright/test'

test.use({ viewport: { width: 820, height: 680 } })
test('浏览器禁用 IndexedDB 时仍能操作', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'indexedDB', {
      get() {
        throw new Error('storage denied')
      },
    })
  })
  await page.goto('/')
  await expect(page.getByText('仅本页保存')).toBeVisible()
  await page.mouse.move(410, 278)
  await page.mouse.down()
  await page.mouse.move(410, 369, { steps: 3 })
  await page.mouse.up()
  await expect(page.getByRole('button', { name: '修坯', exact: true })).toBeEnabled()
})

test('WebGL 不可用时给出明确指引', async ({ page }) => {
  await page.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext
    Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
      value: function (kind: string, ...args: unknown[]) {
        return kind.startsWith('webgl') ? null : Reflect.apply(get, this, [kind, ...args])
      },
    })
  })
  await page.goto('/')
  await expect(page.getByText(/无法启动 WebGL 2/)).toBeVisible()
})
