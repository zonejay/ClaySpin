import { strict as assert } from 'node:assert'
import { setTimeout as delay } from 'node:timers/promises'
import { chromium, devices } from '@playwright/test'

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
}

// Measure frame callbacks and pointer event work in the actual page. No test
// hooks or model calls: the same script runs against the public Pages site.
function observeFrames() {
  const samples = { frames: [], moves: [], presses: [] }
  let previous = 0
  function frame(now) {
    if (previous && !document.hidden) samples.frames.push(now - previous)
    previous = now
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
  for (const name of ['pointerdown', 'pointermove']) {
    let start = 0
    addEventListener(
      name,
      () => {
        start = performance.now()
      },
      true,
    )
    addEventListener(name, (event) => {
      if (event.buttons) samples[name === 'pointerdown' ? 'presses' : 'moves'].push(performance.now() - start)
    })
  }
  window.takeSamples = () => {
    const snapshot = Object.fromEntries(
      Object.entries(samples).map(([key, values]) => [key, values.splice(0)]),
    )
    previous = 0
    return snapshot
  }
}

function percentile(values, fraction) {
  const sorted = [...values].sort((a, b) => a - b)
  return Number((sorted[Math.floor((sorted.length - 1) * fraction)] ?? 0).toFixed(1))
}

function report(name, measurements) {
  const data = JSON.stringify(measurements)
  console.log(name, data)
  if (process.env.GITHUB_ACTIONS) console.log('::notice title=' + name + '::' + data)
}

async function play(browser, mobile) {
  const name = mobile ? 'phone' : 'desktop'
  const viewport = mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 }
  const page = await browser.newPage({
    ...(mobile ? devices['Pixel 7'] : {}),
    viewport,
    screen: viewport,
    deviceScaleFactor: mobile ? 3 : 1,
  })
  const { width, height } = viewport
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error' || message.text().includes('Falling back to WebGL'))
      errors.push(message.text())
  })
  page.on('response', (response) => {
    if (response.status() >= 400) errors.push(response.status() + ' ' + response.url())
  })
  await page.addInitScript(observeFrames)
  const button = (text) => page.getByRole('button', { name: text, exact: true })
  const click = (text) => (mobile ? button(text).tap() : button(text).click())
  const layout = new Set()
  const shot = async (step) => {
    const problems = await page.evaluate(() => {
      const bad = []
      for (const button of document.querySelectorAll('button')) {
        const r = button.getBoundingClientRect()
        if (!r.width || !r.height) continue
        const name = button.ariaLabel || button.textContent.trim()
        if (r.x < -1 || r.y < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1)
          bad.push(name + ' clipped')
        const center = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)
        if (!button.contains(center)) bad.push(name + ' covered')
        if (r.width < 43.9 || r.height < 43.9) bad.push(name + ' small')
      }
      return bad
    })
    for (const issue of problems) layout.add(step + ' ' + issue)

    if (process.env.SHOTS_DIR)
      await page.screenshot({ path: process.env.SHOTS_DIR + '/' + name + '-' + step + '.png', scale: 'css' })
  }
  const read = () => page.locator('output').textContent()
  const sample = () => page.evaluate(() => window.takeSamples())
  const session = await page.context().newCDPSession(page)
  const touch = (type, x, y) =>
    session.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: x === undefined ? [] : [{ x, y, id: 0 }],
    })
  const drags = []
  async function drag(x, y, dx, dy) {
    if (!mobile) await page.mouse.move(x, y)
    await sample()
    if (mobile) await touch('touchStart', x, y)
    else await page.mouse.down()
    for (let i = 1; i <= 10; i++) {
      const px = x + (dx * i) / 10
      const py = y + (dy * i) / 10
      if (mobile) await touch('touchMove', px, py)
      else await page.mouse.move(px, py)
    }
    drags.push(await sample())
    if (mobile) await touch('touchEnd')
    else await page.mouse.up()
    await page.locator('.contact').waitFor({ state: 'hidden' })
    await delay(850)
  }
  const response = await page.goto(site.href, { waitUntil: 'networkidle' })
  assert.equal(response?.status(), 200)
  assert.match(await page.title(), /泥间/)
  const trim = button('修坯')
  await trim.waitFor()
  assert.ok(await trim.isDisabled())
  await delay(1400)
  await shot('initial')
  await sample()
  await delay(3000)
  const idle = await sample()
  // The first order has a 4.1 cm lump. Its guide marks the projected top.
  const beacon = await page.locator('.beacon').boundingBox()
  const top = beacon.y + beacon.height / 2
  const scale = (height / 2 - top) / (2.05 * Math.cos(0.397))
  await drag(width / 2, top, 0, 115)
  await page.locator('output').waitFor()
  assert.ok(await trim.isEnabled())
  const opened = await read()
  await drag(width / 2 + 3.8 * scale, height / 2 - 1.15 * scale, 0, -2.55 * scale)
  const pulled = await read()
  assert.ok(parseFloat(pulled.split(' ')[1]) > parseFloat(opened.split(' ')[1]) + 1.8, pulled)
  await shot('pulled')
  await click('撤销')
  assert.equal(await read(), opened)
  await click('重做')
  assert.equal(await read(), pulled)
  await delay(800)
  await drag(width / 2 + 3.83 * scale, height / 2 - 3.35 * scale, 0.92 * scale, 0)
  const flared = await read()
  const mouth = (reading) => Number(reading.match(/口径\s*([\d.]+)/)?.[1])
  assert.ok(mouth(flared) > mouth(pulled) + 1, flared)
  await delay(300)
  assert.equal(await read(), flared)
  await shot('rim')
  const stats = await page.evaluate(() => {
    const canvas = document.querySelector('canvas')
    const gl = canvas.getContext('webgl2')
    const ext = gl.getExtension('WEBGL_debug_renderer_info')
    const renderer = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : ''
    return {
      asset: document.querySelector('script[type="module"][src]')?.getAttribute('src'),
      software: /SwiftShader|llvmpipe/i.test(renderer),
      layered: Boolean(document.querySelector('canvas[aria-hidden]:not([hidden])')),
      pixels: [canvas.width, canvas.height],
    }
  })
  const frames = drags.flatMap((d) => d.frames)
  const moves = drags.flatMap((d) => d.moves)
  assert.ok(frames.length && moves.length && idle.frames.length, 'No usable input or frame samples')
  const hz = (values) => Math.round((10000 * values.length) / values.reduce((acc, x) => acc + x, 0)) / 10
  report('ClaySpin-' + name, {
    ...stats,
    idleHz: hz(idle.frames),
    dragHz: hz(frames),
    dragFrames: frames.length,
    frameP95: percentile(frames, 0.95),
    pressMs: drags.flatMap((d) => d.presses).map((x) => Math.round(x)),
    moveP95: percentile(moves, 0.95),
    sizes: [opened, pulled, flared].map((s) => s.match(/[\d.]+ cm/g)?.slice(0, 2)),
  })

  // Feed touch or mouse input faster than 60 Hz, with a bounded backlog.
  async function stream(x, y, factor, duration) {
    let dispatched = 0
    const start = performance.now()
    const pending = new Set()
    while (performance.now() - start < duration) {
      const t = (performance.now() - start) * 0.004
      const px = x + factor * 42 * Math.sin(t)
      const py = y - factor * 40 * (1 - Math.cos(t))
      const event = mobile
        ? touch('touchMove', px, py)
        : session.send('Input.dispatchMouseEvent', {
            type: 'mouseMoved',
            x: px,
            y: py,
            button: 'left',
            buttons: 1,
            pointerType: 'mouse',
          })
      pending.add(event)
      dispatched++
      event.then(() => pending.delete(event))
      if (pending.size >= 5) await Promise.race(pending)
      await delay(9)
    }
    await Promise.all(pending)
    return dispatched
  }

  async function continuous(label, screen) {
    // Keep the short opening/pulling/flaring benchmark above comparable
    // across releases.
    // The upright phone is width-limited. The wide phone fits the whole
    // 20.6 cm studio view. Trace the same path in clay space at each size.
    const resized = screen.height / height
    const pxPerCm = mobile && screen.width > screen.height ? screen.height / 20.6 : scale * resized
    const factor = mobile ? pxPerCm / (900 / 20.6) : resized
    const x = screen.width / 2 + 3.72 * pxPerCm
    const y = screen.height / 2 - 2.1 * pxPerCm
    const intervals = []
    const timings = []
    const runs = []
    let dispatched = 0
    for (let round = 0; round < 3; round++) {
      if (mobile) await touch('touchStart', x, y)
      else {
        await page.mouse.move(x, y)
        await page.mouse.down()
      }
      await page.locator('.contact').waitFor()
      await sample()
      dispatched += await stream(x, y, factor, 4000)
      const result = await sample()
      assert.ok(result.frames.length && result.moves.length, 'Missing sustained drag samples')
      assert.notEqual(await read(), flared, 'The continuous stroke must reshape the cup')
      runs.push(hz(result.frames))
      intervals.push(...result.frames)
      timings.push(...result.moves)
      // The return to the original grip cancels the stroke. No new undo
      // entries or smoothing are allowed, even after a long movement.
      if (mobile) {
        await touch('touchMove', x, y)
        await touch('touchEnd')
      } else {
        await page.mouse.move(x, y)
        await page.mouse.up()
      }
      assert.equal(await read(), flared)
    }
    const pixels = await page
      .locator('canvas[aria-label="陶轮与陶泥"]')
      .evaluate((canvas) => [canvas.width, canvas.height])
    const layered = (await page.locator('canvas[aria-hidden]:not([hidden])').count()) === 2
    report(label, {
      viewport: [screen.width, screen.height],
      pixels,
      layered,
      runs,
      dragHz: hz(intervals),
      dragFrames: intervals.length,
      frameP95: percentile(intervals, 0.95),
      frameP99: percentile(intervals, 0.99),
      over25ms: intervals.filter((t) => t > 25).length,
      dispatched,
      moves: timings.length,
      moveP95: percentile(timings, 0.95),
    })
  }
  await continuous('ClaySpin-' + name + '-continuous', viewport)
  const wide = mobile ? { width: 844, height: 390 } : { width: 1920, height: 1080 }
  await page.setViewportSize(wide)
  await delay(2200)
  await shot(mobile ? 'wheel-landscape' : 'wide')
  await continuous(mobile ? 'ClaySpin-phone-landscape' : 'ClaySpin-desktop-1080p', wide)
  // Tap immediately after the last fast release. A swallowed tap must fail
  // the check, independently of the renderer restoring its full detail.
  await click('暂停转盘')
  await button('启动转盘').waitFor()
  const fullDetail = (size) =>
    page.waitForFunction(({ width, height }) => {
      const canvas = document.querySelector('canvas')
      const pixelRatio = Math.min(devicePixelRatio, width < 650 ? 1.6 : 1.8)
      return (
        canvas.width === Math.floor(width * pixelRatio) &&
        canvas.height === Math.floor(height * pixelRatio) &&
        getComputedStyle(canvas).opacity === '1' &&
        !document.querySelector('canvas[aria-hidden]:not([hidden])')
      )
    }, size)
  await fullDetail(wide)
  await page.setViewportSize(viewport)
  await fullDetail(viewport)
  assert.equal(await read(), flared)
  await click('启动转盘')
  await button('暂停转盘').waitFor()
  await click('修坯')
  await button('定型').waitFor()
  await shot('trim')
  if (mobile) {
    await page.setViewportSize({ width: 320, height: 568 })
    await shot('small')
    const y = await page.locator('.dock button').evaluateAll((buttons) =>
      buttons.map((button) => {
        const r = button.getBoundingClientRect()
        return r.y + r.height / 2
      }),
    )
    assert.ok(Math.max(...y) - Math.min(...y) < 1, 'Trim buttons should fit on one row')
    assert.equal(await read(), flared)
    await page.setViewportSize(viewport)
  }
  await click('定型')
  await button('入窑').waitFor()
  await click('青瓷绿')
  await drag(width / 2 + 1.8 * scale, height / 2, 0, 1.9 * scale)
  assert.ok(await button('流釉').isEnabled())
  await shot('glaze')
  if (mobile) {
    await page.setViewportSize({ width: 844, height: 390 })
    await delay(750)
    await shot('landscape')
    await page.setViewportSize(viewport)
  }
  await click('入窑')
  await click('跳过')
  await click('开窑')
  await page.locator('.ticket.result').waitFor()
  await delay(700)
  await shot('fired')
  if (!mobile) {
    await page.setViewportSize({ width: 768, height: 1024 })
    await shot('tablet')
    const card = await page.locator('.ticket.result').boundingBox()
    assert.ok(card.y + card.height < 205 && Math.abs(card.x + card.width / 2 - 384) < 1)
    await page.setViewportSize(viewport)
  }
  await click('交付')
  await button('下一单').waitFor()
  assert.ok(Number(await page.locator('.coins').innerText()) > 0)
  if (mobile) {
    // Exercise the opt-in measurement page on the deployed site. Its own
    // clock runs for 30 s. The independent observer also sees the small
    // lead-in and tail, so the two rates need not match to the decimal.
    const trial = new URL(site)
    trial.searchParams.set('fps', '1')
    await page.goto(trial.href, { waitUntil: 'networkidle' })
    await click('准备好了')
    await delay(2200)
    const before = await read()
    const x = width / 2 + 3.1 * scale,
      y = height / 2 - 1.3 * scale
    await touch('touchStart', x, y)
    await page.locator('.contact').waitFor()
    await sample()
    const dispatched = await stream(x, y, scale / (900 / 20.6), 30600)
    const data = await sample()
    assert.ok(data.moves.length && data.frames.length, 'No touch trial samples')
    assert.notEqual(await read(), before, 'The trial must reshape the cup')
    await touch('touchEnd')
    await page.getByRole('dialog', { name: '连续拉坯结果' }).waitFor()
    const rate = Number(await page.locator('.score b').textContent())
    const windows = (await page.locator('.windows b').allTextContents()).map(Number)
    assert.equal(windows.length, 6)
    const independent = hz(data.frames)
    report('ClaySpin-phone-trial', {
      emulated: true,
      seconds: 30,
      dragHz: rate,
      windows,
      observerHz: independent,
      dispatched,
      moves: data.moves.length,
      frameP95: percentile(data.frames, 0.95),
      over25ms: data.frames.filter((t) => t > 25).length,
    })
    assert.ok(Math.abs(rate - independent) < 2, 'Trial disagrees with frame observer')
    await click('回游戏')
    await button('下一单').waitFor()
    assert.ok(Number(await page.locator('.coins').innerText()) > 0, 'Trial overwrote saved game')
  }
  report('Layout-' + name, [...layout])
  assert.deepEqual([...layout], [])
  assert.deepEqual(errors, [])
  await page.close()
}

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  args: ['--enable-unsafe-swiftshader'],
})
try {
  for (const mobile of [false, true]) {
    try {
      await play(browser, mobile)
    } catch (error) {
      // Include the failed assertion or locator with its source line in
      // Actions annotations, alongside the completed measurements.
      report('Check-' + (mobile ? 'phone' : 'desktop'), {
        error: String(error.stack ?? error).slice(0, 2000),
      })
      throw error
    }
  }
} finally {
  await browser.close()
}
