import { expect, test, type Page } from '@playwright/test'

const storageKey = 'react-web-dev-wiki:favorites'

/** Fills the storage before the first page opens. */
const store = (page: Page, value: string) =>
  page.addInitScript(
    ([key, text]) => {
      // Reloads keep what the test changed.
      if (!sessionStorage.getItem('seeded')) localStorage.setItem(key, text)
      sessionStorage.setItem('seeded', 'yes')
    },
    [storageKey, value],
  )

const heart = (page: Page, name: string) => page.getByRole('button', { name: `Favorite ${name}`, exact: true })
const cardNames = (page: Page) => page.locator('.cards .library-row h2 a').evaluateAll((links) => links.map((link) => link.firstChild!.textContent))

// protects=saving on every kind of page and the default order; fails_when=a tool is missing after a reload or not newest first; no_claim=one browser, Chromium
test('tools saved on a card and in quick view are on the favorites page after a reload, newest first', async ({ page }) => {
  // Arrange
  await page.goto('/')
  await page.locator('decision-cards').getByRole('searchbox').fill('zod')

  // Act
  await heart(page, 'Zod').click()
  await page.goto('/data-fetching')
  await heart(page, 'SWR').click()
  await page.getByRole('button', { name: 'Quick view Axios', exact: true }).click()
  await page.getByRole('dialog', { name: 'Axios' }).getByRole('button', { name: 'Favorite Axios' }).click()
  await page.goto('/favorites')
  await page.reload()

  // Assert
  await expect(page.getByRole('status')).toHaveText('3 favorites')
  expect(await cardNames(page)).toEqual(['Axios', 'SWR', 'Zod'])
  await page.screenshot({ path: 'qa/favorites.png' })
})

// protects=the other two orders and the filters; fails_when=an order is wrong or an empty category is offered; no_claim=relies on the committed download counts of these tools
test('favorites can be sorted by downloads or name and filtered by their own categories', async ({ page }) => {
  // Arrange
  await store(page, '["swr","zod","axios"]')
  await page.goto('/favorites')
  await expect(page.getByRole('status')).toHaveText('3 favorites')
  const categories = await page.getByLabel('All categories').locator('option').allTextContents()

  // Act
  await page.getByLabel('Sort by').selectOption('A–Z')
  const byName = await cardNames(page)
  await page.getByLabel('Sort by').selectOption('Most downloads')
  const byDownloads = await cardNames(page)
  await page.getByLabel('All categories').selectOption('data-fetching')

  // Assert
  expect(byName).toEqual(['Axios', 'SWR', 'Zod'])
  expect(byDownloads.at(-1)).toBe('SWR')
  expect(categories).toEqual(['All categories', 'Data fetching', 'Runtime validation'])
  await expect(page.getByRole('status')).toHaveText('2 favorites')
})

// protects=a wrong press can be undone in place; fails_when=the card vanishes at once or survives a reload; no_claim=none beyond protects
test('a tool removed on the favorites page stays until the list is drawn again', async ({ page }) => {
  // Arrange
  await store(page, '["swr","zod","axios"]')
  await page.goto('/favorites')

  // Act
  await heart(page, 'SWR').click()
  const afterRemoval = await cardNames(page)
  await heart(page, 'SWR').click()
  await heart(page, 'Zod').click()
  await page.reload()

  // Assert
  expect(afterRemoval).toEqual(['SWR', 'Zod', 'Axios'])
  await expect(page.getByRole('status')).toHaveText('2 favorites')
  expect(await cardNames(page)).toEqual(['SWR', 'Axios'])
})

// protects=the first visit and the state after the last heart is gone; fails_when=a toolbar without tools shows, the focus is lost, or the 3 MB list is downloaded for nothing; no_claim=none beyond protects
test('a visitor without favorites learns how to add one', async ({ page }) => {
  // Arrange
  const downloads: string[] = []
  page.on('request', (request) => request.url().endsWith('/guide.json') && downloads.push(request.url()))

  // Act
  await page.goto('/favorites')

  // Assert
  await expect(page.getByRole('heading', { name: 'No favorites yet' })).toBeVisible()
  await expect(page.locator('decision-cards').getByRole('searchbox')).toBeHidden()
  await expect(page.locator('decision-cards').getByRole('link', { name: 'Browse tools' })).toHaveAttribute('href', '/')
  expect(downloads).toEqual([])

  // Act
  await page.evaluate((key) => localStorage.setItem(key, '["swr"]'), storageKey)
  await page.reload()
  await heart(page, 'SWR').click()
  await page.getByLabel('Sort by').focus()
  await page.getByLabel('Sort by').selectOption('A–Z')

  // Assert
  await expect(page.getByRole('heading', { name: 'No favorites yet' })).toBeVisible()
  await expect(page.locator('decision-cards').getByRole('link', { name: 'Browse tools' })).toBeFocused()
})

// protects=keyboard use and the look of chosen cards; fails_when=focus is lost, the ring is missing, or a favorite looks chosen for comparison; no_claim=no screen reader was used
test('the heart works with the keyboard and does not mark the card as chosen for comparison', async ({ page }) => {
  // Arrange
  await page.goto('/data-fetching')
  const card = page.getByRole('listitem').filter({ has: heart(page, 'SWR') })
  const edge = () => card.evaluate((node) => getComputedStyle(node).boxShadow)
  await heart(page, 'SWR').focus()
  const edgeBefore = await edge()

  // Act
  await page.keyboard.press('Enter')

  // Assert
  await expect(heart(page, 'SWR')).toHaveAttribute('aria-pressed', 'true')
  await expect(heart(page, 'SWR')).toBeFocused()
  await expect(heart(page, 'SWR')).toHaveCSS('outline-style', 'solid')
  expect(await edge()).toBe(edgeBefore)

  // Act
  await page.keyboard.press('Space')

  // Assert
  await expect(heart(page, 'SWR')).toHaveAttribute('aria-pressed', 'false')
  await page.getByRole('button', { name: 'Compare SWR' }).click()
  await expect.poll(edge).not.toBe(edgeBefore)
})

// protects=pages open whatever the storage holds; fails_when=a page error, a lost id, or a heart that cannot save; no_claim=a throwing getter stands in for a browser's privacy setting
test('broken, outdated, and blocked storage never break a page', async ({ browser }) => {
  for (const [value, count] of [['{broken', 0], ['["swr","a-removed-tool"]', 1]] as const) {
    // Arrange
    const page = await browser.newPage()
    const errors: Error[] = []
    page.on('pageerror', (error) => errors.push(error))
    await store(page, value)

    // Act
    await page.goto('/favorites')

    // Assert
    if (count) await expect(page.getByRole('status')).toHaveText('1 favorite')
    else await expect(page.getByRole('heading', { name: 'No favorites yet' })).toBeVisible()
    expect(errors).toEqual([])
    await page.close()
  }

  // Arrange
  const page = await browser.newPage()
  await page.addInitScript(() => {
    for (const name of ['getItem', 'setItem', 'removeItem'] as const) {
      const original = Storage.prototype[name]
      Storage.prototype[name] = function (this: Storage, ...values: [string, string]) {
        if (values[0].startsWith('react-web-dev-wiki:')) throw new DOMException('Blocked', 'SecurityError')
        return Reflect.apply(original, this, values)
      }
    }
  })

  // Act
  await page.goto('/data-fetching')

  // Assert
  await expect(page.getByRole('button', { name: 'Compare SWR' })).toBeVisible()
  await expect(heart(page, 'SWR')).toHaveCount(0)
  await page.goto('/favorites')
  await expect(page.getByRole('heading', { name: 'Your browser blocks saving' })).toBeVisible()
  await page.close()
})

// protects=two tabs agree and keep each other's favorites; fails_when=a heart is stale or a save erases the other tab's tool; no_claim=both tabs share one browser window
test('a tool saved in one tab shows its heart in another tab', async ({ context, page }) => {
  // Arrange
  await page.goto('/data-fetching')
  const other = await context.newPage()
  await other.goto('/data-fetching')

  // Act
  await heart(page, 'SWR').click()
  await expect(heart(other, 'SWR')).toHaveAttribute('aria-pressed', 'true')
  await heart(other, 'Axios').click()

  // Assert
  await expect(heart(page, 'Axios')).toHaveAttribute('aria-pressed', 'true')
  expect(await page.evaluate((key) => localStorage.getItem(key), storageKey)).toBe('["axios","swr"]')

  // Act
  const search = page.locator('decision-cards').getByRole('searchbox')
  await search.fill('axios')
  await expect(heart(page, 'SWR')).toHaveCount(0)
  await heart(other, 'SWR').click()
  await expect.poll(() => page.evaluate((key) => localStorage.getItem(key), storageKey)).toBe('["axios"]')
  await search.fill('')

  // Assert
  await expect(heart(page, 'SWR')).toHaveAttribute('aria-pressed', 'false')
})

// protects=memory during a long visit; fails_when=a page that was left still listens for favorites; no_claim=counts listeners, not bytes
test('a page that was left stops listening for favorites', async ({ page }) => {
  // Arrange
  await page.addInitScript(() => {
    const listen = window.addEventListener
    let watching = 0
    window.addEventListener = function (this: Window, ...values: Parameters<typeof listen>) {
      const [type, , options] = values
      if (type === 'storage' && typeof options === 'object' && options.signal) {
        watching += 1
        options.signal.addEventListener('abort', () => { watching -= 1 })
      }
      return Reflect.apply(listen, this, values)
    } as typeof listen
    Object.defineProperty(window, 'favoriteWatchers', { get: () => watching })
  })
  const watchers = () => page.evaluate(() => Reflect.get(window, 'favoriteWatchers'))
  await page.goto('/data-fetching')
  await expect.poll(watchers).toBe(1)

  // Act
  await page.locator('[data-blume-header]').getByRole('link', { name: 'Tasks' }).click()
  await page.waitForURL('**/tasks')

  // Assert
  await expect.poll(watchers).toBe(0)
})

// protects=the buttons of a short list on a phone; fails_when=the notice lies over the heart or Compare; no_claim=none beyond protects
test('the notice does not cover the buttons of the last card', async ({ page }) => {
  // Arrange
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/data-fetching')
  await page.locator('decision-cards').getByRole('searchbox').fill('axios-hooks')

  // Act
  await heart(page, 'axios-hooks').click()

  // Assert
  const notice = page.getByText('Saved to Favorites')
  await expect(notice).toBeInViewport({ ratio: 1 })
  const [noticeBox, heartBox] = await Promise.all([notice.boundingBox(), heart(page, 'axios-hooks').boundingBox()])
  expect(noticeBox!.y).toBeGreaterThanOrEqual(heartBox!.y + heartBox!.height)
})

// protects=the way to the list and orientation there; fails_when=no link after saving, the notice covers the tray, or a wrong header link is marked; no_claim=the five seconds are not measured
test('a notice after saving leads to the favorites page, which the sidebar marks as current', async ({ page }) => {
  // Arrange
  await page.goto('/data-fetching')
  await page.getByRole('button', { name: 'Compare SWR' }).click()

  // Act
  await heart(page, 'SWR').click()
  const notice = page.getByText('Saved to Favorites')
  await expect(notice).toBeInViewport()
  const [noticeBox, trayBox] = await Promise.all([notice.boundingBox(), page.locator('[data-tray]').boundingBox()])
  await page.screenshot({ path: 'qa/favorites-notice.png' })
  await page.getByRole('link', { name: 'View favorites' }).click()

  // Assert
  expect(noticeBox!.y + noticeBox!.height).toBeLessThanOrEqual(trayBox!.y)
  await expect(page).toHaveURL(/\/favorites/)
  await expect(page.getByRole('heading', { name: 'Favorites', level: 1 })).toBeVisible()
  await expect(page.getByRole('navigation').getByRole('link', { name: 'Favorites' }).first()).toHaveAttribute('aria-current', 'page')
  const weights = await page.locator('[data-blume-header] > div:last-of-type > a').evaluateAll((links) => links.map((link) => getComputedStyle(link).fontWeight))
  expect(new Set(weights).size).toBe(1)

  // Act
  await page.getByRole('button', { name: 'Quick view SWR' }).click()
  await page.getByRole('dialog', { name: 'SWR' }).getByRole('button', { name: 'Favorite SWR' }).click()

  // Assert
  await expect(page.getByText('Saved to Favorites')).toHaveCount(0)
})

// protects=the notice in an open drawer; fails_when=it shows only behind the drawer or below the edge of a phone; no_claim=none beyond protects
test('saving in quick view shows the way to the list inside quick view', async ({ page }) => {
  // Arrange
  await page.setViewportSize({ width: 390, height: 700 })
  await page.goto('/data-fetching')
  await page.getByRole('button', { name: 'Quick view SWR' }).click()
  const quickView = page.getByRole('dialog', { name: 'SWR' })

  // Act
  await quickView.getByRole('button', { name: 'Favorite SWR' }).click()
  await expect(quickView.getByText('Saved to Favorites')).toBeInViewport({ ratio: 1 })
  await page.screenshot({ path: 'qa/favorites-quick-view.png' })
  await quickView.getByRole('link', { name: 'View favorites' }).click()

  // Assert
  await expect(page).toHaveURL(/\/favorites/)
  await expect(page.getByRole('status')).toHaveText('1 favorite')
})

// protects=no wrong success message; fails_when=a notice says saved after the tool was removed; no_claim=none beyond protects
test('removing a tool in quick view also takes back the notice on the page', async ({ page }) => {
  // Arrange
  await page.goto('/data-fetching')
  await heart(page, 'SWR').click()
  await expect(page.getByText('Saved to Favorites')).toBeVisible()

  // Act
  await page.getByRole('button', { name: 'Quick view SWR' }).click()
  await page.getByRole('dialog', { name: 'SWR' }).getByRole('button', { name: 'Favorite SWR' }).click()
  // Count at once: a retrying assertion would also pass when the notice only times out.
  const notices = await page.getByText('Saved to Favorites').count()

  // Assert
  expect(notices).toBe(0)
})

// protects=honest feedback when saving fails; fails_when=a page error, a filled heart, or a success notice; no_claim=a throwing setItem stands in for full storage
test('a tool that the browser cannot store keeps its empty heart and says so', async ({ page }) => {
  // Arrange
  const errors: Error[] = []
  page.on('pageerror', (error) => errors.push(error))
  await page.goto('/data-fetching')
  await expect(heart(page, 'SWR')).toBeVisible()
  await page.evaluate(() => {
    Storage.prototype.setItem = () => { throw new DOMException('Full', 'QuotaExceededError') }
  })

  // Act
  await heart(page, 'SWR').click()

  // Assert
  await expect(page.getByText('Your browser did not store the change')).toBeInViewport()
  await expect(heart(page, 'SWR')).toHaveAttribute('aria-pressed', 'false')
  await expect(page.getByText('Saved to Favorites')).toHaveCount(0)
  expect(errors).toEqual([])
})

// protects=filters that match the list; fails_when=a new category is missing, or a removed one is offered or stays selected; no_claim=none beyond protects
test('the filters on the favorites page follow the favorites', async ({ page }) => {
  // Arrange
  await store(page, '["swr"]')
  await page.goto('/favorites')
  await expect(page.getByRole('status')).toHaveText('1 favorite')
  const categories = page.getByLabel('All categories')
  const setStored = (value: string) => page.evaluate(([key, text]) => localStorage.setItem(key, text), [storageKey, value])

  // Act
  await setStored('["zod","swr"]')
  await page.getByLabel('Sort by').selectOption('A–Z')
  const afterSaving = await categories.locator('option').allTextContents()
  await categories.selectOption('data-fetching')
  const filtered = await cardNames(page)
  await setStored('["zod"]')
  await page.getByLabel('Sort by').selectOption('Recently added')

  // Assert
  expect(afterSaving).toEqual(['All categories', 'Data fetching', 'Runtime validation'])
  expect(filtered).toEqual(['SWR'])
  expect(await categories.locator('option').allTextContents()).toEqual(['All categories', 'Runtime validation'])
  await expect(categories).toHaveValue('')
  expect(await cardNames(page)).toEqual(['Zod'])
})

// protects=favorites never look lost during a slow or failed download; fails_when=the page stays blank; no_claim=the delay is simulated
test('the favorites page says that it is loading and offers another try', async ({ page }) => {
  // Arrange
  await store(page, '["swr"]')
  let release = () => {}
  const held = new Promise<void>((resolve) => { release = resolve })
  let requests = 0
  await page.route('**/guide.json', async (route) => {
    requests += 1
    if (requests > 1) return route.continue()
    await held
    await route.abort()
  })

  // Act
  await page.goto('/favorites')

  // Assert
  await expect(page.getByRole('status')).toHaveText('Loading your favorites…')
  release()
  await expect(page.getByRole('heading', { name: 'The list did not load' })).toBeVisible()
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByRole('status')).toHaveText('1 favorite')
})

// protects=phones and both themes; fails_when=the page scrolls sideways or a card button leaves its card; no_claim=looks are checked by eye in the saved screenshots
test('favorites fit narrow and wide screens in both themes', async ({ page }) => {
  // Arrange
  await store(page, '["swr","tanstack-query","a-removed-tool"]')
  await page.goto('/favorites')
  await expect(page.getByRole('status')).toHaveText('2 favorites')

  for (const theme of ['light', 'dark']) {
    if (theme === 'dark') await page.getByRole('button', { name: 'Toggle theme' }).click()
    for (const width of [1440, 390, 320]) {
      // Act
      await page.setViewportSize({ width, height: 844 })
      const fits = await page.evaluate(() => {
        const cards = [...document.querySelectorAll('.cards .library-row')]
        const holds = (card: Element) => [...card.querySelectorAll('button')].every((button) => button.getBoundingClientRect().right <= card.getBoundingClientRect().right)
        return document.documentElement.scrollWidth <= window.innerWidth && cards.length === 2 && cards.every(holds)
      })

      // Assert
      expect(fits, `${theme} at ${width}`).toBe(true)
      await page.screenshot({ path: `qa/favorites-${theme}-${width}.png` })
    }
  }
})
