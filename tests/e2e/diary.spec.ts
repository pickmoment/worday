import { test, expect, type Page } from '@playwright/test'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
async function writeLine(page: Page, text: string) {
  const field = page.getByLabel('직접 적기')
  await field.fill(text)
  await field.press('Enter')
}
const saved = (page: Page) => expect(page.locator('.paper-lines')).toHaveAttribute('aria-busy', 'false')

test('다이어리에서 날짜를 넘기고 각 보기에서 같은 날의 기록을 읽는다', async ({ page }, info) => {
  await page.clock.setFixedTime(new Date('2026-12-29T17:00:00+09:00'))
  await page.goto('./')
  await button(page, '전날').click()
  await writeLine(page, '산책')
  await writeLine(page, '커피')
  await saved(page)
  await button(page, '오늘').click()
  await writeLine(page, '햇살')
  await saved(page)
  await writeLine(page, '음악')
  await writeLine(page, '산책')
  const note = '저녁에는 오랜만에 동네 도서관에 들러 읽고 싶었던 책을 빌렸다'
  await writeLine(page, note)
  await saved(page)
  for (const view of ['일간', '주간', '월간', '5년 일기']) {
    await button(page, view).click()
    await expect(page.locator('.left-page')).toBeVisible()
    await expect(page.getByRole('main')).toContainText('음악')
    const records = page.locator('.cal-records').filter({ hasText: '햇살' })
    if (view !== '일간') await expect(records).toHaveText('햇살 · 음악 · 산책 · ' + note)
    if (view === '월간') {
      const walk = records.getByRole('button', { name: '산책' })
      await walk.press('Enter')
      await expect(walk).toHaveAttribute('aria-pressed', 'true')
      await walk.press('Space')
      await expect(walk).toHaveAttribute('aria-pressed', 'false')
      await walk.click()
      await expect(page.locator('.cal-hit')).toHaveCount(2)
    } else if (view === '주간') {
      await expect(page.locator('.cal-week .cal-row').filter({ hasText: '산책' })).toHaveCount(2)
    }
    for (const [width, height] of [
      [1280, 720],
      [820, 820],
      [390, 844],
      [320, 680],
    ]) {
      await page.setViewportSize({ width, height })
      await page.evaluate(async () => {
        await document.fonts.ready
      })
      if (view !== '일간') {
        expect(await records.innerText()).not.toContain('\n')
      }
      await page.screenshot({ path: info.outputPath(view + '-' + width + '.png'), fullPage: true })
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
      expect(
        await page
          .locator('.brand, .top nav button')
          .evaluateAll((nodes) => nodes.every((node) => node.getBoundingClientRect().height <= 56)),
      ).toBe(true)
    }
  }
})

test('날짜별 초안 분리와 브라우저 뒤로 가기, 한글 조합 중 중복 입력 방지', async ({ page }) => {
  await page.goto('./')
  const field = page.getByLabel('직접 적기')
  await page.locator('.paper-lines').click()
  await expect(field).toBeFocused()
  await field.fill('두 쪽 읽기')
  await expect(page.locator('.paper-lines textarea')).toHaveValue('두 쪽 읽기')
  await field.dispatchEvent('keydown', { key: 'Enter', isComposing: true })
  await expect(page.locator('.paper-lines .log-item')).toHaveCount(0)
  await button(page, '전날').click()
  await expect(field).toHaveValue('')
  await writeLine(page, '휴식')
  await saved(page)
  await page.goBack()
  await expect(field).toHaveValue('두 쪽 읽기')
  await field.press('Enter')
  await saved(page)
  await expect(page.locator('.paper-lines .log-item')).toHaveCount(1)
  await expect(button(page, '두 쪽 읽기 편집')).toBeVisible()
})

test('두 창에서 다른 날에 쓴 일기가 서로 보인다', async ({ context, page }) => {
  await page.goto('./')
  const other = await context.newPage()
  await other.goto('./')
  await button(other, '전날').click()
  await Promise.all([writeLine(page, '산책'), writeLine(other, '커피')])
  await Promise.all([saved(page), saved(other)])
  await button(other, '오늘').click()
  await expect(button(other, '산책 편집')).toBeVisible()
  await button(page, '전날').click()
  await expect(button(page, '커피 편집')).toBeVisible()
})

test('Shift+Enter는 저장과 수정 뒤에도 같은 불릿 안에 줄바꿈을 남긴다', async ({ page }, info) => {
  await page.goto('./')
  const field = page.getByLabel('직접 적기')
  await button(page, '새 줄 기호 변경').click()
  await button(page, '할 일').click()
  await field.fill('도서관에 책 반납')
  await field.press('Shift+Enter')
  await page.keyboard.insertText('! 잊지 말고 회원증 챙기기')
  await expect(field).toHaveValue('도서관에 책 반납\n! 잊지 말고 회원증 챙기기')
  await expect(page.locator('.paper-lines .log-item')).toHaveCount(0)
  await expect(page.locator('.annotation')).toBeEmpty()
  await expect(field).not.toHaveAttribute('placeholder', /.+/)
  await field.press('Enter')
  await saved(page)
  await expect(button(page, '새 줄 기호 변경')).toHaveText('•')
  const item = page.locator('.paper-lines .task .log-text')
  await expect(item).toHaveCount(1)
  expect(await item.textContent()).toBe('도서관에 책 반납\n! 잊지 말고 회원증 챙기기')
  await item.click()
  const edit = page.getByLabel('기록 고치기')
  await edit.press('Shift+Enter')
  await page.keyboard.insertText('오후 두 시')
  await edit.press('Enter')
  await saved(page)
  await page.reload()
  await expect(item).toHaveCount(1)
  expect(await item.textContent()).toBe('도서관에 책 반납\n! 잊지 말고 회원증 챙기기\n오후 두 시')
  await expect(item).toHaveCSS('white-space', 'pre-wrap')
  await page.screenshot({ path: info.outputPath('multiline.png') })
  await field.fill('! 주말 계획')
  await field.press('Shift+Enter')
  await page.keyboard.insertText('도서관 방문')
  await saved(page)
  await page.reload()
  await expect(field).toHaveValue('! 주말 계획\n도서관 방문')
  await field.press('Enter')
  await expect(page.locator('.paper-lines .idea .log-text')).toHaveCount(1)
  expect(await page.locator('.paper-lines .idea .log-text').textContent()).toBe('주말 계획\n도서관 방문')
})

test('초안 보존과 단어 편집, 대표 단어 지정, 삭제 취소', async ({ page }) => {
  await page.goto('./')
  const field = page.getByLabel('직접 적기')
  await field.fill('귤 두 알\n시린 손')
  await saved(page)
  await page.reload()
  await expect(field).toHaveValue('귤 두 알\n시린 손')
  await field.press('Enter')
  await saved(page)
  await expect(page.locator('.paper-lines .log-item')).toHaveCount(2)
  await button(page, '시린 손 편집').click()
  await page.getByLabel('기록 고치기').fill('장갑')
  await button(page, '저장').click()
  await button(page, '장갑 기호 바꾸기').click()
  await button(page, '달력에 올리기').click()
  await button(page, '지우개').click()
  await button(page, '장갑 지우기').click()
  await button(page, '실행취소').click()
  await button(page, '지우개').click()
  await saved(page)
  await button(page, '월간').click()
  await expect(page.locator('.cal-grid [aria-current=date]')).toContainText('장갑')
})

test('오프라인에서 앱을 다시 열고 처음 방문한 주간과 설정도 쓸 수 있다', async ({ page, context }) => {
  await page.goto('./')
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
  })
  await writeLine(page, '산책')
  await saved(page)
  await context.setOffline(true)
  await page.reload()
  await writeLine(page, '커피')
  await saved(page)
  await button(page, '주간').click()
  await expect(page.locator('.cal-week')).toContainText('산책 · 커피')
  await button(page, '설정').click()
  await expect(button(page, '파일로 저장')).toBeVisible()
  await page.reload()
  await button(page, '일간').click()
  await expect(page.locator('.paper-lines')).toContainText('커피')
})

test('내보낸 파일을 새 브라우저에서 복원한다', async ({ page, browser }) => {
  await page.goto('./')
  await writeLine(page, '음악')
  await saved(page)
  await button(page, '설정').click()
  const exporting = page.waitForEvent('download')
  await button(page, '파일로 저장').click()
  const path = await (await exporting).path()
  const other = await browser.newPage({ timezoneId: 'Asia/Seoul' })
  try {
    await other.goto('./')
    await button(other, '설정').click()
    await other.getByLabel('백업 파일 선택').setInputFiles(path)
    await button(other, '복원하기').click()
    await expect(other.getByText('선택한 기록을 복원했어요.')).toBeVisible()
    await other.reload()
    await expect(button(other, '음악 편집')).toBeVisible()
  } finally {
    await other.close()
  }
})

test('좁은 화면과 넓은 화면에서 일기와 설정이 화면 폭에 맞는다', async ({ page }, info) => {
  await page.goto('./')
  await expect(page.getByLabel('직접 적기')).toBeVisible()
  await expect(button(page, '단어')).toHaveCount(0)
  await expect(button(page, '도장')).toHaveCount(0)
  await page.evaluate(async () => {
    await document.fonts.ready
  })
  for (const width of [1366, 390, 320]) {
    await page.setViewportSize({ width, height: 860 })
    await page.screenshot({ path: info.outputPath('day-' + width + '.png'), fullPage: true })
    await expect(page.evaluate(() => document.documentElement.scrollWidth)).resolves.toBeLessThanOrEqual(
      width,
    )
  }
  await button(page, '설정').click()
  await button(page, '어둡게').click()
  const dialog = page.getByRole('dialog')
  expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
  await button(page, '닫기').click()
  await page.screenshot({ path: info.outputPath('dark.png'), fullPage: true })
})

test('설정 본문 위에서 휠을 내리면 설정 창이 스크롤된다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 440 })
  await page.goto('./')
  await button(page, '설정').click()
  const dialog = page.getByRole('dialog', { name: '설정' })
  await dialog.getByRole('button', { name: '연필', exact: true }).hover()
  const initialScroll = await dialog.evaluate((el) => el.scrollTop)
  await page.mouse.wheel(0, 240)
  await expect.poll(() => dialog.evaluate((el) => el.scrollTop)).toBeGreaterThan(initialScroll)
})

test('Worday 로고와 설치 아이콘은 오프라인에서도 열리고 로고를 누르면 오늘로 돌아온다', async ({
  page,
  context,
}) => {
  await page.goto('./')
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
  })
  await context.setOffline(true)
  await page.reload()
  const logo = button(page, 'Worday 오늘 열기')
  await expect(logo.locator('img')).toBeVisible()
  await logo.locator('img').evaluate((img: HTMLImageElement) => img.decode())
  const icons = await page.evaluate(async () => {
    const manifest = await fetch(document.querySelector<HTMLLinkElement>('link[rel=manifest]')!.href).then(
      (response) => response.json(),
    )
    const sources: string[] = [
      ...manifest.icons.map((icon: { src: string }) => icon.src),
      ...Array.from(
        document.querySelectorAll<HTMLLinkElement>('link[rel=icon],link[rel=apple-touch-icon]'),
        (link) => link.href,
      ),
    ]
    const sizes = await Promise.all(
      sources.map(async (src) => {
        const image = new Image()
        image.src = src
        await image.decode()
        return [image.naturalWidth, image.naturalHeight]
      }),
    )
    const registration = await navigator.serviceWorker.ready
    return {
      name: manifest.short_name,
      id: manifest.id,
      start: manifest.start_url,
      scope: manifest.scope,
      workerScope: new URL(registration.scope).pathname,
      workerScript: new URL(registration.active!.scriptURL).pathname,
      sizes,
    }
  })
  expect(icons).toMatchObject({
    name: 'Worday',
    id: '/worday/',
    start: '/worday/',
    scope: '/worday/',
    workerScope: '/worday/',
    workerScript: '/worday/sw.js',
  })
  expect(icons.sizes).toEqual([
    [192, 192],
    [512, 512],
    [512, 512],
    [16, 16],
    [32, 32],
    [180, 180],
  ])
  await button(page, '전날').click()
  await logo.click()
  await expect(page.getByRole('article', { name: '오늘의 일기' })).toBeVisible()
})
