import { test, expect } from '@playwright/test'

test('the guide fits desktop and mobile layouts in both themes', async ({ page }) => {
  // Arrange
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto('/')
  const guide = page.locator('.guide')
  await expect(guide.getByRole('searchbox')).toBeVisible()

  // Act
  for (const theme of ['light', 'dark']) {
    if (theme === 'dark') await page.getByRole('button', { name: 'Toggle theme' }).click()
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 960 })
      await page.mouse.move(5, 100)
      await page.evaluate(async () => {
        await document.fonts.ready
        await new Promise(requestAnimationFrame)
        await Promise.all(document.getAnimations().map((animation) => animation.finished))
      })
      await page.screenshot({ path: 'qa/decision-cards-' + theme + '-' + width + '.png' })

      // Assert
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
      await expect(guide.locator('[data-pick], [data-suggest] button').first()).toBeVisible()
      expect(errors).toEqual([])
    }
  }
})

test('the home page aligns its section label, title and card facts on wide screens', async ({ page }) => {
  // Arrange
  await page.setViewportSize({ width: 1440, height: 1024 })
  await page.goto('/')
  await page.locator('.cards .fact').first().waitFor()

  // Act
  const edges = await page.locator('#blume-content').evaluate((main) => {
    const box = (selector: string) => main.querySelector(selector)!.getBoundingClientRect()
    return {
      title: box('h1').left,
      section: box('nav[aria-label]').left,
      term: box('.cards dt').top,
      value: box('.cards dd').top,
    }
  })

  // Assert
  expect(Math.abs(edges.title - edges.section)).toBeLessThanOrEqual(1)
  expect(Math.abs(edges.term - edges.value)).toBeLessThanOrEqual(1)
})

test('small screens show the whole search hint on the home page', async ({ page }) => {
  // Arrange
  await page.goto('/')
  const input = page.locator('decision-cards').getByRole('searchbox')
  await input.waitFor()
  await page.evaluate(() => document.fonts.ready)

  // Check common phone widths, narrowest first
  for (const width of [320, 360, 390]) {
    // Act
    await page.setViewportSize({ width, height: 812 })
    const hintFits = await input.evaluate((field: HTMLInputElement) => {
      const context = document.createElement('canvas').getContext('2d')!
      context.font = getComputedStyle(field, '::placeholder').font
      return context.measureText(field.placeholder).width <= field.clientWidth
    })

    // Assert
    expect.soft(hintFits, 'Search hint at ' + width).toBe(true)
  }
})

test('small screens keep each quick view term on one line beside its value', async ({ page }) => {
  // Arrange
  await page.goto('/auth')
  const quick = page.getByRole('button', { name: 'Quick view Clerk' })

  // Check common phone widths, narrowest first
  for (const width of [320, 360, 390]) {
    // Act
    await page.setViewportSize({ width, height: 812 })
    await quick.click()
    const drawer = page.getByRole('dialog')
    const geometry = await drawer.getByText('Organizations', { exact: true }).evaluate((term) => {
      const range = document.createRange()
      range.selectNodeContents(term)
      const top = term.getBoundingClientRect().top
      return {
        lines: range.getClientRects().length,
        offset: Math.abs(term.nextElementSibling!.getBoundingClientRect().top - top),
      }
    })

    // Assert
    expect.soft(geometry.lines, 'Organizations at ' + width).toBe(1)
    expect.soft(geometry.offset, 'Term alignment at ' + width).toBeLessThanOrEqual(1)
    expect(await drawer.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true)
    await page.keyboard.press('Escape')
  }
})

test('a category filter narrows the cards and quick view preserves the shortlist', async ({ page }) => {
  // Arrange
  await page.goto('/data-fetching')
  const guide = page.locator('decision-cards')
  const pick = (name: string) => guide.getByRole('button', { name: 'Compare ' + name, exact: true })
  const quick = guide.getByRole('button', { name: 'Quick view SWR' })

  // Act
  await guide.getByRole('button', { name: 'Server state', exact: true }).click()
  await expect(guide.locator('.cards .library-row')).toHaveCount(3)
  await pick('TanStack Query').click()
  await quick.click()
  const details = page.getByRole('dialog')
  await expect(details.getByRole('heading', { name: 'SWR' })).toBeVisible()
  await details.getByRole('button', { name: 'Compare SWR' }).click()
  await page.keyboard.press('Escape')

  // Assert
  await expect(quick).toBeFocused()
  await expect(pick('SWR')).toHaveAttribute('aria-pressed', 'true')
  await guide.getByRole('button', { name: 'Compare (2/3)' }).click()
  await expect(page.getByRole('table')).toContainText('Revalidate', { ignoreCase: true })
  await page.screenshot({ path: 'qa/card-comparison.png' })
  await page.keyboard.press('Escape')
  await page.reload()
  await expect(guide.getByRole('button', { name: 'Compare (2/3)' })).toBeEnabled()
})

test('the catalog matches packages and recovers from incompatible filters', async ({ page }) => {
  // Arrange
  await page.goto('/')
  const guide = page.locator('decision-cards')
  const search = guide.getByRole('searchbox')

  // Act
  await search.fill('@xyflow/react')
  await expect(guide.getByRole('status')).toHaveText('1 result')
  await guide.getByLabel('All pricing').selectOption('Free + paid')
  await guide.getByRole('button', { name: 'Clear filters' }).click()
  await guide.getByLabel('All categories').selectOption('auth')
  await guide.getByRole('button', { name: 'Managed', exact: true }).click()

  // Assert
  await expect(guide.getByRole('status')).toHaveText('2 results')
  await expect(guide.getByRole('link', { name: /Clerk/ })).toBeVisible()
  await expect(guide.getByRole('link', { name: /Auth0/ })).toBeVisible()
})

test('a search in Japanese says that no tool matches instead of listing every tool', async ({ page }) => {
  // Arrange
  await page.goto('/')
  const guide = page.locator('decision-cards')
  await guide.locator('[data-pick]').first().waitFor()

  // Act
  await guide.getByRole('searchbox').fill('フォーム')

  // Assert
  await expect(guide.getByRole('status')).toHaveText('0 results')
  await expect(guide.getByRole('heading', { name: 'No matching tools' })).toBeVisible()
  await expect(guide.locator('[data-pick]')).toHaveCount(0)
})

test('a tool whose source is gone has no link on its card, in quick view, or in the comparison', async ({ page }) => {
  // Arrange
  await page.goto('/')
  const guide = page.locator('decision-cards')
  await guide.locator('[data-pick]').first().waitFor()
  await guide.getByRole('searchbox').fill('plok.sh')

  // Act
  const card = guide.getByRole('listitem').filter({ has: page.getByRole('heading', { name: /^plok\.sh/ }) })
  await expect(card.getByText('Source unavailable')).toBeVisible()
  await expect(card.getByRole('link')).toHaveCount(0)
  await card.getByRole('button', { name: 'Quick view plok.sh' }).click()
  const quickView = page.getByRole('dialog', { name: 'plok.sh' })

  // Assert
  await expect(quickView.getByText('Source unavailable')).toBeVisible()
  await expect(quickView.getByText('The service has ended.')).toBeVisible()
  await expect(quickView.getByRole('link')).toHaveCount(0)

  // Act
  await page.goto('/documentation?compare=plok-sh,docusaurus&view=compare')

  // Assert
  const sources = page.getByRole('row', { name: /^Source/ })
  await expect(sources.getByText('Source unavailable')).toBeVisible()
  await expect(sources.getByRole('link', { name: 'Official docs' })).toHaveCount(1)
})

test('choosing a tool tells visitors why tools from other categories cannot be compared', async ({ page }) => {
  // Arrange
  await page.setViewportSize({ width: 390, height: 780 })
  await page.goto('/')
  const guide = page.locator('decision-cards')
  const clerk = guide.getByRole('button', { name: 'Compare Clerk', exact: true })

  // Act
  await guide.getByRole('button', { name: 'Compare TanStack Query', exact: true }).click()

  // Assert
  await expect(guide.getByText('Data fetching only · Add 1 more to compare')).toBeVisible()
  await expect(clerk).toBeDisabled()
  await expect(clerk).toHaveAccessibleDescription('Data fetching only · Add 1 more to compare')

  // Act
  await guide.getByRole('button', { name: 'Quick view Clerk' }).click()

  // Assert
  await expect(page.getByRole('dialog').getByText('Clear your comparison to switch categories')).toBeVisible()
  await page.keyboard.press('Escape')

  // Act
  await guide.getByRole('button', { name: 'Compare SWR', exact: true }).click()

  // Assert
  await expect(guide.getByText('Data fetching only · Add 1 more or compare now')).toBeVisible()

  // Act
  await guide.getByRole('button', { name: 'Compare Axios', exact: true }).click()

  // Assert
  await expect(guide.getByText('Data fetching only · Remove a tool to add another')).toBeVisible()
})

test('phones show both tools of a two-tool comparison without scrolling', async ({ page }) => {
  // Arrange
  await page.setViewportSize({ width: 390, height: 780 })
  await page.goto('/data-fetching?compare=tanstack-query,swr')

  // Act
  await page.getByRole('button', { name: 'Compare (2/3)' }).click()

  // Assert
  await expect(page.getByRole('button', { name: 'Details for TanStack Query' })).toBeInViewport({ ratio: 1 })
  await expect(page.getByRole('button', { name: 'Details for SWR' })).toBeInViewport({ ratio: 1 })
  expect(await page.locator('.matrix-scroll').evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true)
})

test('phones show part of the second tool so a three-tool comparison looks scrollable', async ({ page }) => {
  // Arrange
  await page.goto('/data-fetching?compare=axios,tanstack-query,rtk-query')
  await page.getByRole('button', { name: 'Compare (3/3)' }).click()

  // Check common phone widths, narrowest first
  for (const width of [320, 360, 390, 430]) {
    // Act
    await page.setViewportSize({ width, height: 780 })
    const columns = await page.locator('.matrix-scroll').evaluate((node) => {
      const view = node.getBoundingClientRect()
      const [, first, second] = [...node.querySelectorAll('thead th')].map((cell) => cell.getBoundingClientRect())
      return { firstFits: first.right <= view.right, secondShown: view.right - second.left, secondWidth: second.width }
    })

    // Assert
    expect.soft(columns.firstFits, 'First tool fits at ' + width).toBe(true)
    expect.soft(columns.secondShown, 'Second tool starts on screen at ' + width).toBeGreaterThanOrEqual(24)
    expect.soft(columns.secondWidth - columns.secondShown, 'Second tool is cut off at ' + width).toBeGreaterThanOrEqual(16)
  }
})

test('cards sit the same distance apart across and down', async ({ page }) => {
  // Arrange
  await page.goto('/')
  const cards = page.locator('.cards .library-row')
  await cards.nth(2).waitFor()

  // Act
  const [first, beside, below] = await cards.evaluateAll((nodes) =>
    nodes.slice(0, 3).map((node) => {
      const { left, right, top, bottom } = node.getBoundingClientRect()
      return { left, right, top, bottom }
    }),
  )

  // Assert
  expect(Math.round(beside.left - first.right)).toBe(14)
  expect(Math.round(below.top - first.bottom)).toBe(14)
})

test('a copied comparison link opens the same comparison for the person who receives it', async ({ context, page }) => {
  // Arrange
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.goto('/')
  await page.getByRole('button', { name: 'Compare TanStack Query', exact: true }).click()
  await page.getByRole('button', { name: 'Compare SWR', exact: true }).click()

  // Act: the picks travel to the category page before the visitor copies the link.
  await page.getByRole('main').getByRole('link', { name: 'Data fetching', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Data fetching', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Compare (2/3)' }).click()
  await page.getByRole('button', { name: 'Copy link' }).click()
  await expect(page.getByRole('button', { name: 'Copied' })).toBeVisible()
  const copied = await page.evaluate(() => navigator.clipboard.readText())
  const teammate = await context.newPage()
  await teammate.goto(copied)

  // Assert
  await expect(teammate.getByRole('dialog', { name: 'Compare libraries' })).toBeVisible()
  await expect(teammate.getByRole('button', { name: 'Details for TanStack Query' })).toBeVisible()
  await expect(teammate.getByRole('button', { name: 'Details for SWR' })).toBeVisible()
})

test('closing a shared comparison keeps the picks and does not reopen the table on reload', async ({ page }) => {
  // Arrange
  await page.goto('/data-fetching?compare=tanstack-query,swr&view=compare')
  await expect(page.getByRole('dialog', { name: 'Compare libraries' })).toBeVisible()

  // Act
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toBeHidden()
  // The browser sends `close` one frame after the table disappears, and the address changes then.
  await expect(page).toHaveURL('/data-fetching?compare=tanstack-query%2Cswr')
  await page.reload()

  // Assert
  await expect(page.getByRole('button', { name: 'Compare (2/3)' })).toBeEnabled()
  await expect(page.getByRole('dialog')).toBeHidden()
})

test('choosing a search result over an open comparison shows the chosen tool, not the table', async ({ page }) => {
  // Arrange
  await page.goto('/?compare=tanstack-query,swr')
  await page.getByRole('button', { name: 'Compare (2/3)' }).click()
  await expect(page.getByRole('dialog', { name: 'Compare libraries' })).toBeVisible()

  // Act
  await page.keyboard.press('ControlOrMeta+k')
  await page.getByRole('combobox', { name: 'Search libraries' }).fill('@tanstack/react-query')
  await page.locator('[data-blume-search-results] a[href="/data-fetching#library-tanstack-query"]').click()

  // Assert
  await expect(page.getByRole('heading', { name: 'Data fetching', exact: true })).toBeVisible()
  await expect(page).toHaveURL('/data-fetching?compare=tanstack-query%2Cswr#library-tanstack-query')
  await expect(page.getByRole('dialog')).toBeHidden()
  await expect(page.getByRole('button', { name: 'Compare (2/3)' })).toBeEnabled()
})

test('advice written for a whole category does not read as a verdict on one tool', async ({ page }) => {
  // Arrange
  const card = (name: string) =>
    page.locator('.cards .library-row').filter({ has: page.getByRole('button', { name: 'Quick view ' + name, exact: true }) })

  // Act
  await page.goto('/ui-kits')

  // Assert: Catalyst has no reviewed decision, and shadcn/ui has one.
  await expect(card('Catalyst').getByText('Category-wide advice')).toBeVisible()
  await expect(card('shadcn/ui')).toBeVisible()
  await expect(card('shadcn/ui').getByText('Category-wide advice')).toHaveCount(0)

  // Act
  await page.getByRole('button', { name: 'Quick view Catalyst', exact: true }).click()

  // Assert
  await expect(page.getByRole('dialog').getByText('Category-wide advice')).toBeVisible()
})

test('a tool has the same name link and download count on the home page and its category page', async ({ page }) => {
  // Arrange
  const read = async (path: string) => {
    await page.goto(path)
    const card = page.locator('.cards .library-row').filter({ has: page.getByRole('button', { name: 'Quick view SWR' }) })
    const name = card.getByRole('link', { name: 'SWR' })
    await expect(name).toHaveAccessibleDescription('Opens in a new tab')
    return card.evaluate((node) => {
      const style = (selector: string) => {
        const { color, fontSize, fontWeight } = getComputedStyle(node.querySelector(selector)!)
        return { color, fontSize, fontWeight }
      }
      return {
        count: node.querySelector('.library-downloads')!.textContent,
        countStyle: style('.library-downloads'),
        nameStyle: style('.library-name a'),
        arrowStyle: style('.library-external-arrow'),
      }
    })
  }

  // Act
  const home = await read('/')
  const category = await read('/data-fetching')

  // Assert
  expect(home.count).toContain('24.5M')
  expect(home).toEqual(category)
})

test('keyboard focus stays on the page controls when tools leave the comparison', async ({ page }) => {
  // Arrange
  await page.goto('/data-fetching?compare=axios,tanstack-query,swr')
  const guide = page.locator('decision-cards')
  await guide.getByRole('button', { name: 'Remove TanStack Query' }).focus()

  // Act
  await page.keyboard.press('Enter')

  // Assert
  await expect(guide.getByRole('button', { name: 'Remove SWR' })).toBeFocused()

  // Act
  await guide.getByRole('button', { name: 'Clear', exact: true }).focus()
  await page.keyboard.press('Enter')

  // Assert
  await expect(guide.locator('.tray')).toBeHidden()
  const focused = guide.locator('[data-pick]:focus')
  await expect(focused).toHaveText('+ Compare')
  await expect(focused).toBeInViewport()
})

test('showing more tools with the keyboard moves focus to the first new tool', async ({ page }) => {
  // Arrange
  await page.goto('/')
  const cards = page.locator('.cards .library-row')
  await expect(cards).toHaveCount(12)
  await page.getByRole('button', { name: 'Show more tools' }).focus()

  // Act
  await page.keyboard.press('Enter')

  // Assert
  await expect(cards).toHaveCount(36)
  await expect(cards.nth(12).getByRole('link')).toBeFocused()
})

test('showing more tools keeps the keyboard focus when the first new tool has no link', async ({ page }) => {
  // Arrange
  await page.route('**/guide.json', async (route) => {
    const response = await route.fetch()
    const data: { entries: { sourceStatus?: string }[] } = await response.json()
    // Any tool can come first after the button, so no tool has a link here.
    for (const entry of data.entries) entry.sourceStatus = 'unavailable'
    await route.fulfill({ response, json: data })
  })
  await page.goto('/')
  const cards = page.locator('.cards .library-row')
  await expect(cards).toHaveCount(12)
  await page.getByRole('button', { name: 'Show more tools' }).focus()

  // Act
  await page.keyboard.press('Enter')

  // Assert
  await expect(cards).toHaveCount(36)
  await expect(cards.nth(12).getByRole('link')).toHaveCount(0)
  await expect(cards.nth(12).getByRole('button', { name: /^Quick view/ })).toBeFocused()
})

for (const action of ['Enter', 'click'] as const) {
  test(`choosing a filtered-out tool in search by ${action} shows its card again`, async ({ page }) => {
    // Arrange
    await page.goto('/auth#library-auth-js')
    const heading = page.locator('#library-auth-js')
    const filter = page.locator('decision-cards').getByRole('searchbox')
    await filter.fill('Clerk')
    await expect(heading).toHaveCount(0)
    await page.keyboard.press('ControlOrMeta+k')
    await page.getByRole('combobox', { name: 'Search libraries' }).fill('next-auth')
    const option = page.locator('[data-blume-search-results]').getByRole('option', { selected: true })
    await expect(option).toHaveAttribute('href', '/auth#library-auth-js')

    // Act
    if (action === 'Enter') await page.keyboard.press('Enter')
    else await option.click()

    // Assert
    await expect(heading).toBeInViewport()
    await expect(filter).toHaveValue('')
  })
}

test('closing search without a choice keeps the category filter', async ({ page }) => {
  // Arrange
  await page.goto('/auth#library-auth-js')
  const filter = page.locator('decision-cards').getByRole('searchbox')
  await filter.fill('Clerk')
  await page.keyboard.press('ControlOrMeta+k')
  await expect(page.getByRole('combobox', { name: 'Search libraries' })).toBeFocused()

  // Act
  await page.keyboard.press('Escape')

  // Assert
  await expect(page.getByRole('combobox', { name: 'Search libraries' })).toBeHidden()
  await expect(filter).toHaveValue('Clerk')
})

test('cards in the same row line up their rules, facts and buttons when text lengths differ', async ({ page }) => {
  // Arrange
  await page.setViewportSize({ width: 1440, height: 1024 })
  await page.goto('/')
  const cards = page.locator('.cards .library-row')
  await cards.nth(3).waitFor()

  // Act: Axios has a two-line bio and Clerk has a one-line bio
  const [axios, clerk] = await cards.evaluateAll((nodes) =>
    nodes.slice(2, 4).map((node) => {
      const top = (selector: string) => Math.round(node.querySelector(selector)!.getBoundingClientRect().top)
      return {
        name: node.querySelector('h2 a')!.firstChild!.textContent,
        bioHeight: node.querySelector('.library-bio')!.getBoundingClientRect().height,
        tops: [top('dl'), top('.fact:nth-child(1)'), top('.fact:nth-child(2)'), top('[data-pick]')],
      }
    }),
  )

  // Assert
  expect(axios.name).toBe('Axios')
  expect(clerk.name).toBe('Clerk')
  expect(axios.bioHeight).toBeGreaterThan(clerk.bioHeight)
  expect(clerk.tops).toEqual(axios.tops)
})

test('the page background reaches the right edge on a wide monitor', async ({ page }) => {
  // Arrange
  await page.setViewportSize({ width: 2200, height: 1000 })

  // Act
  await page.goto('/')
  const edges = await page.evaluate(() => ({
    canvas: document.querySelector('#blume-content')!.getBoundingClientRect().right,
    sidebar: document.querySelector('[data-blume-nav-drawer]')!.getBoundingClientRect().left,
    window: document.documentElement.clientWidth,
  }))

  // Assert
  expect(edges.sidebar).toBe(0)
  expect(edges.canvas).toBe(edges.window)
})

test('page titles keep their left edge when visitors move between cards, categories and tasks', async ({ page }) => {
  // Arrange
  await page.setViewportSize({ width: 1440, height: 1000 })
  const lefts: number[] = []

  // Act
  for (const path of ['/', '/categories', '/tasks', '/tasks/explore-a-large-dataset', '/data-fetching']) {
    await page.goto(path)
    lefts.push(await page.locator('h1').evaluate((title) => title.getBoundingClientRect().left))
  }

  // Assert
  expect(lefts).toEqual([lefts[0], lefts[0], lefts[0], lefts[0], lefts[0]])
})

test('the not-found page keeps search beside the theme button at the right edge', async ({ page }) => {
  // Arrange
  await page.setViewportSize({ width: 1440, height: 1000 })

  // Act
  await page.goto('/404.html')
  const search = (await page.locator('header [data-blume-search-open]').boundingBox())!
  const theme = (await page.getByRole('button', { name: 'Toggle theme' }).boundingBox())!

  // Assert
  expect(theme.x + theme.width).toBeGreaterThan(1380)
  expect(theme.x + theme.width).toBeLessThanOrEqual(1440)
  expect(theme.x - (search.x + search.width)).toBeGreaterThanOrEqual(0)
  expect(theme.x - (search.x + search.width)).toBeLessThanOrEqual(16)
})

test('a chosen filter keeps its full accent edge under the pointer and keyboard focus', async ({ page }) => {
  // Arrange
  await page.goto('/')
  const chosen = page.getByRole('button', { name: 'All uses' })
  const other = page.getByRole('button', { name: 'Headless', exact: true })
  await expect(chosen).toHaveCSS('border-top-color', 'rgb(8, 121, 90)')

  // Act
  await chosen.hover()

  // Assert
  await expect(chosen).toHaveCSS('border-top-color', 'rgb(8, 121, 90)')

  // Act: arrive by keyboard from the filter before it
  await other.hover()
  await page.getByLabel('Sort by').focus()
  await page.keyboard.press('Tab')

  // Assert
  await expect(chosen).toBeFocused()
  await expect(chosen).toHaveCSS('border-top-color', 'rgb(8, 121, 90)')
  await expect(other).not.toHaveCSS('border-top-color', 'rgb(8, 121, 90)')
})

test('the main Compare button stays filled when it has keyboard focus', async ({ page }) => {
  // Arrange
  await page.goto('/?compare=tanstack-query,swr')
  const compare = page.getByRole('button', { name: 'Compare (2/3)' })
  await compare.waitFor()

  // Act
  await page.getByRole('button', { name: 'Clear', exact: true }).focus()
  await page.keyboard.press('Tab')

  // Assert
  await expect(compare).toBeFocused()
  await expect(compare).toHaveCSS('background-color', 'rgb(8, 121, 90)')
})

test('a 320px phone shows the whole name of every sort order', async ({ page }) => {
  // Arrange
  await page.setViewportSize({ width: 320, height: 700 })
  await page.goto('/')
  const sort = page.getByLabel('Sort by')
  await sort.waitFor()
  await page.evaluate(() => document.fonts.ready)

  for (const name of ['Recommended', 'Most downloads', 'A–Z']) {
    // Act
    await sort.selectOption(name)
    const room = await sort.evaluate((select: HTMLSelectElement) => {
      const style = getComputedStyle(select)
      const context = document.createElement('canvas').getContext('2d')!
      context.font = style.font
      const text = context.measureText(select.selectedOptions[0].text).width
      return select.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight) - text
    })

    // Assert
    expect.soft(room, name + ' fits').toBeGreaterThanOrEqual(0)
  }
})

test('browser tabs, shared links and the header all call the site React Web Dev Wiki', async ({ page }) => {
  // Act
  await page.goto('/data-fetching')

  // Assert
  await expect(page).toHaveTitle('Data fetching - React Web Dev Wiki')
  await expect(page.locator('meta[property="og:site_name"]')).toHaveAttribute('content', 'React Web Dev Wiki')
  await expect(page.getByRole('link', { name: 'React Web Dev Wiki home' })).toBeVisible()
})

test('small screens show the whole site name without touching the search button', async ({ page }) => {
  // Check a normal page and the not-found page, which draws its own header
  for (const url of ['/', '/404.html']) {
    // Arrange
    await page.goto(url)
    await page.evaluate(() => document.fonts.ready)
    const name = page.locator('header').getByText('React Web Dev Wiki', { exact: true })
    const search = page.locator('header [data-blume-search-open]')

    // Check common phone widths, narrowest first
    for (const width of [320, 360, 390]) {
      // Act
      await page.setViewportSize({ width, height: 812 })
      await expect(name).toBeVisible()
      const nameRight = await name.evaluate((node) => {
        const range = document.createRange()
        range.selectNodeContents(node)
        return range.getBoundingClientRect().right
      })
      const searchLeft = (await search.boundingBox())!.x

      // Assert
      expect.soft(searchLeft - nameRight, `Space before search on ${url} at ${width}`).toBeGreaterThanOrEqual(8)
    }
  }
})

test('the homepage offers another try when the list of tools does not load', async ({ page }) => {
  // Arrange
  let isOffline = true
  await page.route('**/guide.json', (route) => (isOffline ? route.abort() : route.continue()))
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'The list did not load' })).toBeVisible()

  // Act
  isOffline = false
  await page.getByRole('button', { name: 'Try again' }).click()

  // Assert
  await expect(page.locator('decision-cards .library-row').first()).toBeVisible()
  await expect(page.getByRole('heading', { name: 'The list did not load' })).toHaveCount(0)
})

test('picks from a category page stay in the comparison when the homepage list arrives late', async ({ page }) => {
  // Arrange
  let releaseList = () => {}
  const isAddressUpdated = new Promise<void>((resolve) => (releaseList = resolve))
  await page.route('**/guide.json', async (route) => {
    await isAddressUpdated
    await route.continue()
  })
  await page.goto('/data-fetching?compare=tanstack-query,swr')
  await expect(page.locator('[data-tray]').getByRole('button', { name: 'Remove SWR' })).toBeVisible()

  // Act
  await page.getByRole('banner').getByRole('link', { name: 'Decision Cards' }).click()
  await expect(page).toHaveURL('/')
  releaseList()

  // Assert
  await expect(page.locator('[data-tray]').getByRole('button', { name: 'Remove TanStack Query' })).toBeVisible()
  await expect(page.locator('[data-tray]').getByRole('button', { name: 'Remove SWR' })).toBeVisible()
  await expect(page).toHaveURL('/?compare=tanstack-query%2Cswr')
})

test('picks from a category page survive a failed homepage download and a second try', async ({ page }) => {
  // Arrange
  let isOffline = true
  await page.route('**/guide.json', (route) => (isOffline ? route.abort() : route.continue()))
  await page.goto('/data-fetching?compare=tanstack-query,swr')
  await page.getByRole('banner').getByRole('link', { name: 'Decision Cards' }).click()
  await expect(page.getByRole('heading', { name: 'The list did not load' })).toBeVisible()
  await expect(page).toHaveURL('/')
  isOffline = false

  // Act
  await page.getByRole('button', { name: 'Try again' }).click()

  // Assert
  await expect(page.locator('[data-tray]').getByRole('button', { name: 'Remove SWR' })).toBeVisible()
  await expect(page).toHaveURL('/?compare=tanstack-query%2Cswr')
})
