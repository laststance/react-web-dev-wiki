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
  await search.fill('@tanstack/react-query')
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
