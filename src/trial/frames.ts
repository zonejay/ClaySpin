// Count the interval between successive callbacks, including every long
// frame. Never concatenate separate strokes or assume a 60 Hz display.
export const duration = 30_000

export function summarize(times: number[]) {
  if (times.length < 2) return
  const elapsed = times[times.length - 1] - times[0]
  if (elapsed < 3000) return
  // Use whole five-second windows so a slow tail isn't hidden by the mean.
  // Count callbacks in (start, end], including gaps that cross a boundary.
  const windows = new Array<number>(Math.floor(elapsed / 5000)).fill(0)
  const intervals = []
  for (let i = 1; i < times.length; i++) {
    const window = Math.ceil((times[i] - times[0]) / 5000) - 1
    if (window >= 0 && window < windows.length) windows[window]++
    intervals.push(times[i] - times[i - 1])
  }
  const sorted = intervals.sort((a, b) => a - b)
  const p95 = sorted[Math.ceil(sorted.length * 0.95) - 1]
  return {
    elapsed,
    count: sorted.length,
    fps: (1000 * sorted.length) / elapsed,
    p95,
    longest: sorted[sorted.length - 1],
    long: sorted.filter((ms) => ms > 25).length,
    rates: windows.map((n) => (n / 5).toFixed(1)),
  }
}
