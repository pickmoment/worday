import { test, expect, type Page, type Locator } from '@playwright/test'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const write = async (page: Page, field: string, text: string) => {
  const input = page.getByLabel(field, { exact: true })
  await input.fill(text)
  await input.press('Enter')
}
const positions = (row: Locator) =>
  row.locator('.bullet,.log-text,.plan-check,.plan-text').evaluateAll((nodes) =>
    nodes.map((node) => {
      const { x, y, width, height } = node.getBoundingClientRect()
      return { x, y, width, height }
    }),
  )

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-29T16:00:00+09:00'))
  await page.goto('./')
})

test('여백의 별표는 마우스와 키보드로 바꾸고 기호, 줄 위치, 이력은 유지한다', async ({ page }, info) => {
  await write(page, '직접 적기', '[] 계약서 검토 및 회신\n- 저녁 산책\no 동료와 점심')
  await page.evaluate(async () => {
    await document.fonts.ready
  })
  const row = page.locator('.paper-lines .task')
  const star = button(page, '계약서 검토 및 회신 중요 표시')
  const icon = star.locator('svg')
  const before = await positions(row)
  await expect(icon).toHaveCSS('opacity', '0')
  await star.hover()
  await expect(icon).toHaveCSS('opacity', '0.36')
  await star.click()
  await expect(star).not.toBeFocused()
  await expect(star).toHaveAttribute('aria-pressed', 'true')
  await expect(icon).toHaveCSS('opacity', '1')
  await expect(row.locator('.bullet')).toHaveText('•')
  expect(await positions(row)).toEqual(before)
  await button(page, '실행취소').click()
  await expect(star).toHaveAttribute('aria-pressed', 'false')
  await button(page, '다시실행').click()
  await button(page, '저녁 산책 중요 표시').hover()
  await page.screenshot({ path: info.outputPath('priority-day.png') })
  await star.press('Space')
  await expect(star).toHaveAttribute('aria-pressed', 'false')
  await button(page, '계약서 검토 및 회신 기호 바꾸기').click()
  await button(page, '중요').click()
  await expect(star).toHaveAttribute('aria-pressed', 'true')
  await button(page, '지우개').click()
  await expect(star).toHaveCount(0)
  await expect(row.locator('.important')).toBeVisible()
  expect(await positions(row)).toEqual(before)
  await row.locator('.important').click()
  await expect(row).toHaveCount(0)
})

test.describe('좁은 수첩', () => {
  test.use({ hasTouch: true, viewport: { width: 320, height: 740 } })
  test('월간과 일간에서 같은 별표를 눌러도 본문과 불릿 위치가 바뀌지 않는다', async ({ page }, info) => {
    await button(page, '월간').tap()
    await write(page, '이달의 계획', '책 반납하기')
    await write(page, '이달의 계획', '자동차 정기검사')
    const star = button(page, '책 반납하기 중요 표시')
    const row = page.locator('.plan-line').filter({ has: star })
    await page.evaluate(async () => {
      await document.fonts.ready
    })
    const before = await positions(row)
    const checkSpace = async (bullet: Locator) => {
      const bounds = (await star.boundingBox())!
      const mark = (await bullet.boundingBox())!
      expect(bounds.x).toBeGreaterThan(0)
      expect(bounds.width).toBeGreaterThanOrEqual(24)
      expect(bounds.x + bounds.width).toBeLessThanOrEqual(mark.x)
    }
    await checkSpace(row.locator('.plan-check'))
    await star.tap()
    await expect(star).toHaveAttribute('aria-pressed', 'true')
    await expect(star).not.toBeFocused()
    expect(await positions(row)).toEqual(before)
    await page.screenshot({ path: info.outputPath('priority-month-320.png'), fullPage: true })
    await page.getByLabel('책 반납하기 날짜 배정').selectOption('2026-12-29')
    await button(page, '일간').tap()
    await expect(star).toHaveAttribute('aria-pressed', 'true')
    await write(page, '직접 적기', '* ! [] 전시 포스터 구상\n- 창가에 비친 노을')
    await checkSpace(page.locator('.paper-lines .task .bullet').first())
    await page.screenshot({ path: info.outputPath('priority-day-320.png'), fullPage: true })
    await star.tap()
    await expect(star).toHaveAttribute('aria-pressed', 'false')
    await button(page, '책 반납하기 완료').tap()
    await expect(page.locator('.paper-lines')).toHaveAttribute('aria-busy', 'false')
    await page.reload()
    await button(page, '월간').tap()
    await expect(star).toHaveAttribute('aria-pressed', 'false')
    await expect(button(page, '책 반납하기 완료 취소')).toBeVisible()
    await star.tap()
    await button(page, '일간').tap()
    await expect(page.locator('.done .important')).toBeVisible()
    await button(page, '다음 날').tap()
    await page.locator('.past-lines .done .priority-mark').tap()
    await expect(page.locator('.past-lines .done .priority-mark')).toHaveAttribute('aria-pressed', 'false')
  })
})
