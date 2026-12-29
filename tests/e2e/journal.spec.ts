import { test, expect, type Page } from '@playwright/test'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const saved = (page: Page) => expect(page.locator('.paper-lines')).toHaveAttribute('aria-busy', 'false')
async function write(page: Page, mode: string, text: string) {
  await button(page, '새 줄 기호 변경').click()
  await button(page, mode).click()
  const field = page.getByLabel('직접 적기')
  await field.fill(text)
  await field.press('Enter')
  await saved(page)
}

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-29T17:00:00+09:00'))
  await page.goto('./')
})
test('오프라인에서 기호를 바꾸고 월간과 5년 일기로 이어진다', async ({ page, context }) => {
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
  })
  await write(page, '할 일', '산책')
  await context.setOffline(true)
  await page.reload()
  await button(page, '산책 기호 바꾸기').click()
  await page.getByRole('group', { name: '줄 기호' }).getByRole('button', { name: '사건' }).click()
  await saved(page)
  await page.reload()
  await expect(page.locator('.event')).toContainText('산책')
  await button(page, '월간').click()
  await expect(page.locator('.cal-grid [aria-current=date]')).toContainText('○ 산책')
  await button(page, '5년 일기').click()
  await expect(page.locator('.year-entry').last()).toContainText('○ 산책')
})
test('할 일을 이월하고 사건과 완료 상태를 보관한다', async ({ page }, info) => {
  await button(page, '전날').click()
  await write(
    page,
    '메모',
    'o 점심시간에 가벼운 산책\n- 골목길의 익숙한 빵 냄새\n* [] 책 반납하기\n! 다음에는 사진도 남겨보기',
  )
  await button(page, '오늘').click()
  await button(page, '책 반납하기 이월').click()
  await button(page, '책 반납하기 완료').click()
  await saved(page)
  await write(page, '사건', '오랜 친구와 저녁')
  await write(page, '메모', '연말, 눈 오는 골목')
  await page.reload()
  await expect(button(page, '책 반납하기 완료 취소')).toBeVisible()
  await expect(page.locator('.past-lines .event')).toContainText('○점심시간에 가벼운 산책')
  await expect(page.locator('.paper-lines .event')).toContainText('○오랜 친구와 저녁')
  await expect(page.locator('.paper-lines .done .important')).toBeVisible()
  await page.evaluate(async () => {
    await document.fonts.ready
  })
  await page.screenshot({ path: info.outputPath('bullet.png'), fullPage: true })
  await button(page, '전날').click()
  await expect(page.locator('.migrated')).toContainText('›')
  await button(page, '오늘').click()
})
test('5년 일기에서 같은 날을 읽고 지난 일기를 보충한다', async ({ page }, info) => {
  await write(page, '사건', '첫눈')
  await button(page, '5년 일기').click()
  const rows = page.locator('.year-entry')
  await expect(rows).toHaveCount(5)
  await expect(rows.last()).toContainText('○ 첫눈')
  await rows.nth(3).click()
  await expect(page).toHaveURL(/day\/2025-12-29$/)
  await write(page, '메모', '오후의 햇살')
  await button(page, '오늘').click()
  await expect(page.locator('.memory')).toContainText('오후의 햇살')
  await page.locator('.memory').click()
  await expect(rows.nth(3)).toContainText('오후의 햇살')
  for (const width of [1280, 320]) {
    await page.setViewportSize({ width, height: 800 })
    await page.screenshot({ path: info.outputPath('years-' + width + '.png'), fullPage: true })
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
  }
  await page.getByLabel('5년 일기 기준 날짜').fill('2024-02-29')
  await button(page, '이동').click()
  await expect(page.locator('.year-entry:disabled')).toHaveCount(3)
})
test('한 줄씩 입력한 기호와 쉼표를 보존하고 취소한 할 일은 이월하지 않는다', async ({ page }, info) => {
  await write(
    page,
    '메모',
    '* [] 오전 보고서 정리\no 동료와 점심\n늦었지만, 걸어서 집으로\n! 가끔은 전화 대신 편지',
  )
  await expect(page.locator('.paper-lines .log-item')).toHaveCount(4)
  await expect(page.locator('.task .important')).toBeVisible()
  await expect(page.locator('.note')).toContainText('늦었지만, 걸어서 집으로')
  await button(page, '오전 보고서 정리 기호 바꾸기').click()
  await button(page, '취소').click()
  await saved(page)
  await page.reload()
  await expect(page.locator('.cancelled .important')).toBeVisible()
  await page.setViewportSize({ width: 320, height: 720 })
  await page.screenshot({ path: info.outputPath('log-320.png'), fullPage: true })
  await button(page, '오전 보고서 정리 기호 바꾸기').click()
  await page.getByRole('group', { name: '줄 기호' }).getByRole('button', { name: '할 일' }).click()
  await expect(button(page, '오전 보고서 정리 완료')).toBeVisible()
})
