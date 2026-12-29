import { strict as assert } from 'node:assert'
import { setTimeout as delay } from 'node:timers/promises'
import { chromium } from '@playwright/test'

const site = new URL(process.env.PAGES_URL || 'https://zonejay.github.io/ClaySpin/')
const revision = process.env.EXPECTED_REVISION

// Branch-based Pages publishing is asynchronous. Wait for the exact revision
// before testing, so the preceding successful release cannot give a false pass.
if (revision) {
  const version = new URL('version.txt', site)
  const deadline = Date.now() + 360000
  let current = ''
  while (Date.now() < deadline) {
    version.searchParams.set('check', String(Date.now()))
    try {
      const response = await fetch(version, { signal: AbortSignal.timeout(10000) })
      if (response.ok) current = (await response.text()).trim()
      if (current === revision) break
      console.log('Waiting for Pages', response.status)
    } catch (error) {
      console.log('Waiting for Pages', error.message)
    }
    await delay(8000)
  }
  assert.equal(current, revision, 'The expected revision is not live')
  site.searchParams.set('v', revision)
}

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  args: ['--enable-unsafe-swiftshader'],
})
try {
  const page = await browser.newPage({ viewport: { width: 1000, height: 650 } })
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('response', (response) => {
    if (response.status() >= 400) errors.push(response.status() + ' ' + response.url())
  })
  const response = await page.goto(site.href, { waitUntil: 'networkidle' })
  assert.equal(response?.status(), 200)
  assert.match(await page.title(), /泥间/)
  const trim = page.getByRole('button', { name: '修坯', exact: true })
  await trim.waitFor()
  assert.ok(await trim.isDisabled())
  await page.mouse.move(500, 264)
  await page.mouse.down()
  await page.mouse.move(500, 363, { steps: 5 })
  await page.mouse.up()
  await page.locator('output').waitFor()
  assert.ok(await trim.isEnabled())
  assert.deepEqual(errors, [])
  console.log('ClaySpin loaded and responded to shaping', site.href, await page.locator('output').innerText())
} finally {
  await browser.close()
}
