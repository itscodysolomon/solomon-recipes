import type { Ingredient } from './types'

const UNICODE_FRACTIONS: Record<string, string> = {
  '½': '1/2',
  '⅓': '1/3',
  '⅔': '2/3',
  '¼': '1/4',
  '¾': '3/4',
  '⅕': '1/5',
  '⅖': '2/5',
  '⅗': '3/5',
  '⅘': '4/5',
  '⅙': '1/6',
  '⅚': '5/6',
  '⅛': '1/8',
  '⅜': '3/8',
  '⅝': '5/8',
  '⅞': '7/8',
}

const GLYPH = `[${Object.keys(UNICODE_FRACTIONS).join('')}]`
const NUMBER = String.raw`\d+\s*${GLYPH}|${GLYPH}|\d+\s+\d+[/⁄]\d+|\d+[/⁄]\d+|\d*\.\d+|\d+`
const LEADING_QUANTITY = new RegExp(
  String.raw`^(${NUMBER})(?:(\s*[-–—]\s*|\s+to\s+)(${NUMBER}))?(.*)$`,
)

/** Best-effort scale of the leading quantity, or range, in an ingredient line. */
export function scaleIngredientText(
  text: string,
  fromServings: number,
  toServings: number,
): string {
  if (!fromServings || fromServings === toServings) return text
  const factor = toServings / fromServings
  const match = text.match(LEADING_QUANTITY)
  if (!match) return text
  const [, first, separator, second, rest] = match
  const low = parseMixedNumber(first)
  if (low == null) return text
  if (!second) return `${formatQuantity(low * factor)}${rest}`

  const high = parseMixedNumber(second)
  if (high == null) return text
  // "1-1/2 cups" means one and a half, not a range.
  if (high < 1 && low >= 1) return `${formatQuantity((low + high) * factor)}${rest}`
  const from = formatQuantity(low * factor)
  const to = formatQuantity(high * factor)
  // "1-1 1/2" reads as one number, so spell out ranges that contain a fraction.
  const joiner = `${from}${to}`.includes('/') ? ' to ' : separator
  return `${from}${joiner}${to}${rest}`
}

export function scaleIngredients(
  ingredients: Ingredient[],
  fromServings: number,
  toServings: number,
): Ingredient[] {
  return ingredients.map((ing) => ({
    ...ing,
    text: scaleIngredientText(ing.text, fromServings, toServings),
    quantity:
      ing.quantity != null && fromServings
        ? (ing.quantity * toServings) / fromServings
        : ing.quantity,
  }))
}

function parseMixedNumber(raw: string): number | null {
  // Rewrite "1½" and "1⁄2" as "1 1/2" and "1/2" so every style parses the same way.
  const s = raw
    .replace('⁄', '/')
    .replace(new RegExp(GLYPH), (glyph) => ` ${UNICODE_FRACTIONS[glyph]}`)
    .trim()
  const mixed = s.match(/^(\d+)\s+(\d+)\/(\d+)$/)
  if (mixed) {
    return Number(mixed[1]) + Number(mixed[2]) / Number(mixed[3])
  }
  const frac = s.match(/^(\d+)\/(\d+)$/)
  if (frac) return Number(frac[1]) / Number(frac[2])
  const n = Number(s)
  return Number.isFinite(n) ? n : null
}

const KITCHEN_FRACTIONS: [number, string][] = [
  [0, ''],
  [1 / 8, '1/8'],
  [1 / 6, '1/6'],
  [1 / 4, '1/4'],
  [1 / 3, '1/3'],
  [3 / 8, '3/8'],
  [1 / 2, '1/2'],
  [5 / 8, '5/8'],
  [2 / 3, '2/3'],
  [3 / 4, '3/4'],
  [5 / 6, '5/6'],
  [7 / 8, '7/8'],
  [1, ''],
]

/** Round to the nearest measurable fraction, without rounding small amounts to zero. */
function formatQuantity(n: number): string {
  if (n > 0 && n < 1 / 16) return String(Number(n.toPrecision(1)))
  const whole = Math.floor(n)
  const part = n - whole
  const [value, label] = KITCHEN_FRACTIONS.reduce((best, option) =>
    Math.abs(option[0] - part) < Math.abs(best[0] - part) ? option : best,
  )
  if (!label) return String(whole + value)
  return whole > 0 ? `${whole} ${label}` : label
}
