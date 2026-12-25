import { test } from 'node:test'
import assert from 'node:assert/strict'
import { guide } from '../content/guide.ts'
import { restore, order } from '../components/guide-model.ts'

test('every task has a related task and every candidate has decision guidance', () => {
  // Arrange
  const { entries, topics } = guide()

  // Act
  const reviewed = entries.filter((entry) => entry.tags.length)
  const reviewedTopics = new Set(reviewed.map((entry) => entry.category))

  // Assert
  assert.equal(reviewedTopics.size, topics.length)
  assert.ok(
    entries
      .filter((entry) => entry.pricing === 'Free + paid')
      .every((entry) => entry.pricingUrl?.startsWith('https://')),
  )
  assert.ok(topics.every((topic) => topics.some((other) => other.id === topic.related)))
  assert.ok(
    entries.every(
      (entry) => entry.avoidWhen && entry.goodFor && entry.license && entry.runtime && entry.pricing,
    ),
  )
  assert.ok(
    entries.filter((entry) => entry.pricing === 'Open source').every((entry) => entry.license !== 'Unknown'),
  )
})

test('comparison links ignore duplicates, unknown IDs, other families, and fourth picks', () => {
  // Arrange
  const { entries } = guide()
  const ids = 'unknown,swr,clerk,swr,axios,tanstack-query,ky'

  // Act
  const selection = restore(entries, ids)

  // Assert
  assert.deepEqual(
    selection.map((entry) => entry.id),
    ['swr', 'axios', 'tanstack-query'],
  )
})

test('editorial order and download order are independent', () => {
  // Arrange
  const { entries } = guide('data-fetching')

  // Act
  const ranked = order(entries, 'recommended')
  const popular = order(entries, 'popular')

  // Assert
  assert.equal(ranked[0].id, 'tanstack-query')
  assert.deepEqual(popular, entries)
})
