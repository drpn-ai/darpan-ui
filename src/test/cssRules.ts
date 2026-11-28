import { readFileSync } from 'node:fs'

/**
 * S99-225: style assertions read the parsed rule for a selector, never the whole file as text. A whole-file
 * `toContain('align-items: center;')` passes on any rule that has it, so it guarded nothing.
 *
 * A small parser for this repo's own CSS (style.css and <style> blocks): comments stripped, rule blocks read, `@media`
 * and `@supports` recursed with their prelude kept, `@keyframes` and `@font-face` skipped. No dependency.
 */
export interface CssRule {
  /** The selector list, split at top-level commas and whitespace-collapsed. */
  selectors: string[]
  /** The enclosing at-rule prelude ("@media (max-width: 720px)"), or null at the top level. */
  media: string | null
  /** Declarations in order; a repeated property keeps its last value, as the cascade does. */
  declarations: Record<string, string>
}

function collapse(text: string): string {
  return text.replace(/\s+/g, ' ').trim()
}

/** Splits at `separator` outside parentheses and brackets. */
function splitTopLevel(text: string, separator: string): string[] {
  const parts: string[] = []
  let depth = 0
  let start = 0
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i]
    if (ch === '(' || ch === '[') depth += 1
    else if (ch === ')' || ch === ']') depth -= 1
    else if (ch === separator && depth === 0) {
      parts.push(text.slice(start, i))
      start = i + 1
    }
  }
  parts.push(text.slice(start))
  return parts
}

function parseDeclarations(body: string): Record<string, string> {
  const declarations: Record<string, string> = {}
  for (const part of splitTopLevel(body, ';')) {
    const colon = part.indexOf(':')
    if (colon < 0) continue
    const property = part.slice(0, colon).trim()
    if (!property) continue
    declarations[property] = collapse(part.slice(colon + 1))
  }
  return declarations
}

function parseBlocks(source: string, media: string | null, rules: CssRule[]): void {
  let i = 0
  while (i < source.length) {
    const open = source.indexOf('{', i)
    if (open < 0) return
    // The prelude starts after the last statement end (`;` of an @import, say) before this block.
    const prelude = collapse(source.slice(i, open).replace(/^[\s\S]*;/, ''))
    let depth = 1
    let close = open + 1
    while (close < source.length && depth > 0) {
      if (source[close] === '{') depth += 1
      else if (source[close] === '}') depth -= 1
      close += 1
    }
    const body = source.slice(open + 1, close - 1)
    if (/^@(media|supports)\b/.test(prelude)) parseBlocks(body, prelude, rules)
    else if (!prelude.startsWith('@')) {
      rules.push({ selectors: splitTopLevel(prelude, ',').map(collapse).filter(Boolean), media, declarations: parseDeclarations(body) })
    }
    i = close
  }
}

export function parseCss(source: string): CssRule[] {
  const rules: CssRule[] = []
  parseBlocks(source.replace(/\/\*[\s\S]*?\*\//g, ''), null, rules)
  return rules
}

/** The <style> blocks of a .vue file, or the file itself for .css. */
export function cssOf(file: string): string {
  const source = readFileSync(file, 'utf8')
  if (!file.endsWith('.vue')) return source
  return Array.from(source.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/g)).map((m) => m[1]).join('\n')
}

/**
 * Every declaration given to `selector` (exactly, as one entry of a selector list) at one media level, merged in
 * source order. Throws when no rule names the selector, so an assertion can never pass on a rule that is gone.
 */
export function declarationsFor(file: string, selector: string, media: string | null = null): Record<string, string> {
  const wanted = collapse(selector)
  const matching = parseCss(cssOf(file)).filter((rule) => rule.media === media && rule.selectors.includes(wanted))
  if (matching.length === 0) throw new Error(`${file}: no rule for "${wanted}"${media ? ` inside ${media}` : ''}`)
  return Object.assign({}, ...matching.map((rule) => rule.declarations))
}

/** Whether any rule (at any media level) names `selector`. For asserting a rule is gone. */
export function hasRule(file: string, selector: string): boolean {
  const wanted = collapse(selector)
  return parseCss(cssOf(file)).some((rule) => rule.selectors.includes(wanted))
}

/** The custom properties `:root` declares (top level). */
export function rootTokens(file = 'src/style.css'): Record<string, string> {
  return declarationsFor(file, ':root')
}
