import { expect, test, type Page } from '@playwright/test'

test.use({ serviceWorkers: 'block' })

const headers = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization,content-type',
  'access-control-allow-methods': 'GET,POST,OPTIONS',
}

async function selectProvider(page: Page, provider: string) {
  await page.getByRole('button', { name: '설정', exact: true }).click()
  await page.getByRole('button', { name: provider, exact: true }).click()
}

async function saveId(page: Page, label: string, id: string) {
  const field = page.getByRole('textbox', { name: label, exact: true })
  const edit = page.getByRole('button', { name: '연결 정보 변경' })
  await expect(field.or(edit)).toBeVisible()
  if (await edit.isVisible()) await edit.click()
  await field.fill(id)
  await page.getByRole('button', { name: '이 브라우저에 저장' }).click()
  await expect(page.getByText('이 브라우저에 연결 정보를 저장했어요.')).toBeVisible()
}

test('브라우저에 저장한 Dropbox App key로 새로고침 후 연결하고 키를 지운다', async ({ context, page }) => {
  const appKey = 'mock_worday_app'
  const authorizationIds: (string | null)[] = []
  const tokenIds: (string | null)[] = []
  await context.route('https://www.dropbox.com/oauth2/authorize?*', (route) => {
    const params = new URL(route.request().url()).searchParams
    authorizationIds.push(params.get('client_id'))
    const redirect = new URL(params.get('redirect_uri')!)
    redirect.searchParams.set('state', params.get('state')!)
    redirect.searchParams.set('code', 'mock-code')
    return route.fulfill({ status: 302, headers: { location: redirect.href } })
  })
  await context.route('https://api.dropboxapi.com/oauth2/token', (route) => {
    const body = new URLSearchParams(route.request().postData() ?? '')
    tokenIds.push(body.get('client_id'))
    return route.fulfill({ headers, json: { access_token: 'mock-token', expires_in: 3600 } })
  })
  await context.route('https://api.dropboxapi.com/2/files/list_folder', (route) =>
    route.fulfill({ headers, json: { entries: [], has_more: false } }),
  )

  await page.goto('./')
  await selectProvider(page, 'Dropbox')
  await saveId(page, 'App key', ' ' + appKey + ' ')
  expect(authorizationIds).toEqual([])
  await page.reload()
  await selectProvider(page, 'Dropbox')
  await page.getByRole('button', { name: 'Dropbox 연결하기' }).click()
  await expect(page.getByText('Dropbox 연결됨', { exact: true })).toBeVisible()
  expect(authorizationIds).toEqual([appKey])
  expect(tokenIds).toEqual([appKey])

  await page.getByRole('button', { name: '연결 해제', exact: true }).click()
  await page.getByRole('button', { name: 'Dropbox', exact: true }).click()
  await page.getByRole('button', { name: '연결 정보 변경' }).click()
  await expect(page.getByRole('textbox', { name: 'App key' })).toHaveValue(appKey)
  await page.getByRole('button', { name: /저장한 연결 정보 지우기|배포 기본값 사용/ }).click()
  await expect(page.getByText('이 브라우저의 연결 정보를 지웠어요.')).toBeVisible()
})

test('브라우저에 저장한 Google Client ID를 연결 팝업에 전달한다', async ({ page }) => {
  const clientId = '123-test.apps.googleusercontent.com'
  await page.route('https://accounts.google.com/gsi/client', (route) =>
    route.fulfill({
      contentType: 'application/javascript',
      body: `window.google = { accounts: { oauth2: { initTokenClient(options) {
        document.documentElement.dataset.mockGoogleClientId = options.client_id
        return { requestAccessToken() { options.callback({ access_token: 'mock-token', expires_in: 3600 }) } }
      } } } }`,
    }),
  )
  await page.route('https://www.googleapis.com/drive/v3/files?*', (route) =>
    route.fulfill({ headers, json: { files: [] } }),
  )

  await page.goto('./')
  await selectProvider(page, 'Google Drive')
  await saveId(page, 'Client ID', clientId)
  await page.reload()
  await selectProvider(page, 'Google Drive')
  await page.getByRole('button', { name: 'Google Drive 연결하기' }).click()
  await expect(page.getByText('Google Drive 연결됨', { exact: true })).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('data-mock-google-client-id', clientId)
})
