// Rasterize the header artwork locally using the project's Playwright Chromium.
import { readFile, writeFile } from 'node:fs/promises'
import { chromium } from '@playwright/test'

const svg = await readFile(new URL('../src/assets/worday.svg', import.meta.url), 'utf8')
const icons = [
  ['icon-512', 512, 0.78],
  ['icon-192', 192, 0.78],
  ['icon-mask', 512, 0.64],
  ['apple-touch-icon', 180, 0.78],
  ['favicon-32', 32, 0.88],
  ['favicon-16', 16, 1],
]

const browser = await chromium.launch({ channel: 'chromium' })
try {
  const page = await browser.newPage()
  for (const [name, size, scale] of icons) {
    const png = await page.evaluate(
      async ({ svg, size, scale, rounded }) => {
        const canvas = document.createElement('canvas')
        canvas.width = canvas.height = size
        const ctx = canvas.getContext('2d')
        if (rounded) {
          ctx.beginPath()
          ctx.roundRect(0, 0, size, size, size * 0.215)
          ctx.clip()
        }
        const leather = ctx.createLinearGradient(0, 0, size * 0.4, size)
        leather.addColorStop(0, '#355f51')
        leather.addColorStop(0.54, '#21473f')
        leather.addColorStop(1, '#102e2b')
        ctx.fillStyle = leather
        ctx.fillRect(0, 0, size, size)
        const book = new Image()
        const width = size * scale
        const height = width * 0.88
        const drawing = svg.replace('<svg ', `<svg width="${width}" height="${height}" `)
        book.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(drawing)
        await book.decode()
        if (size > 32) {
          ctx.shadowColor = '#071b1a75'
          ctx.shadowOffsetY = size * 0.017
          ctx.shadowBlur = size * 0.025
        }
        ctx.drawImage(book, (size - width) / 2, (size - height) / 2, size * scale, height)
        return canvas.toDataURL('image/png').split(',')[1]
      },
      {
        svg,
        size,
        scale,
        rounded: name.startsWith('favicon') || (name.startsWith('icon-') && name !== 'icon-mask'),
      },
    )
    await writeFile(new URL(`../public/${name}.png`, import.meta.url), Buffer.from(png, 'base64'))
  }
} finally {
  await browser.close()
}
