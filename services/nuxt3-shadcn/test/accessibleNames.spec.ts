/**
 * What somebody without a mouse or a screen needs of every button (#162, #163):
 * a name when it shows only an icon, and to be seen when it has the focus.
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { parse } from 'vue/compiler-sfc'

// The compiler's numbers for the kinds of node.
const [ELEMENT, TEXT, VALUE, ATTRIBUTE, DIRECTIVE] = [1, 2, 5, 6, 7]

type Prop = { type: number; name: string; value?: { content: string }; arg?: { content: string } }
type Node = {
  type: number
  tag?: string
  content?: string
  props?: Prop[]
  children?: Node[]
  loc: { start: { line: number } }
}

const files = ['components', 'layouts', 'pages'].flatMap((folder) =>
  readdirSync(folder, { recursive: true, encoding: 'utf8' })
    .filter((name) => name.endsWith('.vue') && !name.startsWith('ui/'))
    .map((name) => join(folder, name))
)

const attribute = (node: Node, name: string) =>
  node.props?.find((prop) =>
    prop.type === ATTRIBUTE ? prop.name === name : prop.type === DIRECTIVE && prop.arg?.content === name
  )

const named = (node: Node): boolean =>
  ['aria-label', 'aria-labelledby', 'title'].some((name) => attribute(node, name)) ||
  // v-bind="$attrs": the name comes from outside.
  !!node.props?.some((prop) => prop.type === DIRECTIVE && prop.name === 'bind' && !prop.arg)

/** Whether there is something to read out in it. */
const says = (node: Node): boolean => {
  if (node.type === VALUE) return true
  if (node.type === TEXT) return !!node.content?.trim()
  if (node.type !== ELEMENT || node.tag === 'Icon') return false
  if (named(node) || node.tag === 'slot') return true
  if (node.tag === 'img') return !!attribute(node, 'alt')?.value?.content
  if (node.props?.some((prop) => prop.type === DIRECTIVE && ['text', 'html'].includes(prop.name))) return true
  // A component of our own without content brings its own.
  return node.children?.length ? node.children.some(says) : /^[A-Z]/.test(node.tag ?? '')
}

const nameless = (file: string, source: string): string[] => {
  const found: string[] = []
  const visit = (node: Node) => {
    if (node.type !== ELEMENT) return
    if (
      ['button', 'Button', 'a', 'NuxtLink'].includes(node.tag!) &&
      attribute(node, 'aria-hidden')?.value?.content !== 'true' &&
      !named(node) && !node.children?.some(says)
    ) {
      found.push(`${file}:${node.loc.start.line} <${node.tag}>`)
    }
    node.children?.forEach(visit)
  }
  const template = parse(source).descriptor.template?.ast as unknown as Node | undefined
  template?.children?.forEach(visit)
  return found
}

describe('buttons and links', () => {
  it('have a name, also when they show only an icon', () => {
    expect(nameless('x', '<template><button><Icon name="lucide:x" /></button></template>')).toHaveLength(1)
    expect(files.length).toBeGreaterThan(200)
    expect(files.flatMap((file) => nameless(file, readFileSync(file, 'utf8')))).toEqual([])
  })

  it('that wait for the mouse also show for the keyboard and on a phone', () => {
    const hidden = files.flatMap((file) =>
      [...readFileSync(file, 'utf8').matchAll(/"([^"]*\bopacity-0\b[^"]*\bgroup-hover:opacity-[^"]*)"/g)]
        .map((match) => match[1]!)
        // A sign beside the text of a link, not something to press.
        .filter((classes) => !(file.endsWith('BatchGanttTimeline.vue') && classes.includes('w-3 h-3')))
        .filter((classes) => !/group-focus-within:opacity-/.test(classes) || !/pointer-coarse:opacity-/.test(classes))
        .map((classes) => `${file}: ${classes}`)
    )
    expect(hidden).toEqual([])
  })
})
