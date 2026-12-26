/**
 * Nothing in HoppyBrew waits for the mouse before it appears. A button that is
 * only there while the pointer is over its row surprises whoever finds it, and
 * is missed by everybody else. Lighting up under the pointer is welcome: it
 * says "you can press this".
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? files(join(dir, entry.name)) : /\.(vue|ts|css)$/.test(entry.name) ? [join(dir, entry.name)] : []
  )

/** Hidden by default and shown by the pointer: on the element or on its row. */
const APPEARS = /(?:group|peer)-hover(?:\/[\w-]+)?:!?(?:opacity-|visible|block|flex|inline|grid)|(?:opacity-0|invisible|hidden)\s[^"'`]*(?<![\w-])hover:!?(?:opacity-|visible|block|flex|inline|grid)/

describe('buttons', () => {
  it('are on screen before the pointer is', () => {
    const found = ['components', 'pages', 'layouts', 'assets', 'composables', 'lib']
      .flatMap(files)
      .filter((file) => APPEARS.test(readFileSync(file, 'utf8')))
    expect(found).toEqual([])
  })

  it('would be caught', () => {
    expect(APPEARS.test('class="opacity-0 group-hover:opacity-100"')).toBe(true)
    expect(APPEARS.test('class="hidden p-1 hover:block"')).toBe(true)
    expect(APPEARS.test('class="opacity-70 hover:opacity-100 hover:bg-muted"')).toBe(false)
    expect(APPEARS.test('class="group-hover:underline hover:border-primary"')).toBe(false)
  })
})
