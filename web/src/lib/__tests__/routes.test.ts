import { describe, expect, it } from 'vitest'
import { PAGES } from '../routes'

const sources = import.meta.glob('../../**/*.svelte', { query: '?raw', import: 'default', eager: true }) as Record<string, string>

/** Paths written as literals in the components: `<BackHome to="...">`, `href('...')` and `go('...')`. */
function literalPaths(source: string): string[] {
  const found: string[] = []
  for (const m of source.matchAll(/<BackHome\b[^>]*\bto="([^"]*)"/g)) found.push(m[1])
  for (const m of source.matchAll(/\b(?:href|go)\((['`])([^'`$]*)\1\)/g)) found.push(m[2])
  return found
}

describe('internal links', () => {
  it('only point to pages the app answers', () => {
    const files = Object.keys(sources)
    expect(files.length).toBeGreaterThan(10)
    const broken = files.flatMap((file) =>
      literalPaths(sources[file]).filter((path) => !PAGES.includes(path.split(/[/?]/)[0])).map((path) => `${file}: ${path}`),
    )
    expect(broken).toEqual([])
  })
})
