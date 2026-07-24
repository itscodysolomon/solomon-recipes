/** Best-effort recipe page parse when CORS allows, or from pasted HTML. */
export type ImportedSection = {
  title: string | null
  items: string[]
}

export type ImportedRecipe = {
  title: string
  notes: string
  ingredientSections: ImportedSection[]
  stepSections: ImportedSection[]
  cook_time_minutes: number | null
  servings: number | null
  image: string | null
}

/**
 * Recipe sites rarely send CORS headers, so a direct browser fetch usually
 * fails. Fall back to public CORS proxies before giving up.
 */
function fetchCandidates(url: string): string[] {
  return [
    url,
    `https://api.allorigins.win/raw?url=${encodeURIComponent(url)}`,
    `https://corsproxy.io/?url=${encodeURIComponent(url)}`,
  ]
}

export async function importRecipeFromUrl(url: string): Promise<ImportedRecipe> {
  let html = ''
  for (const candidate of fetchCandidates(url)) {
    try {
      const res = await fetch(candidate, { mode: 'cors' })
      if (!res.ok) continue
      const text = await res.text()
      if (text.trim()) {
        html = text
        break
      }
    } catch {
      // try next candidate
    }
  }

  if (!html) {
    throw new Error(
      'Could not fetch that URL, even through a proxy. Paste the recipe text into Notes instead, or try another link.',
    )
  }
  return parseRecipeHtml(html, url)
}

export function parseRecipeHtml(html: string, sourceUrl?: string): ImportedRecipe {
  const doc = new DOMParser().parseFromString(html, 'text/html')

  const jsonLd = extractJsonLdRecipe(doc)
  if (jsonLd) {
    return {
      ...jsonLd,
      ingredientSections: preferGroups(
        extractDomGroups(doc, INGREDIENT_GROUP),
        jsonLd.ingredientSections,
      ),
      stepSections: preferGroups(extractDomGroups(doc, STEP_GROUP), jsonLd.stepSections),
      image: resolveImageUrl(jsonLd.image ?? extractMetaImage(doc), sourceUrl),
      notes: sourceUrl ? `Imported from ${sourceUrl}` : jsonLd.notes,
    }
  }

  const title =
    doc.querySelector('h1')?.textContent?.trim() ||
    doc.querySelector('title')?.textContent?.trim() ||
    'Imported recipe'

  const ingredients = [
    ...doc.querySelectorAll(
      '[itemprop="recipeIngredient"], .wprm-recipe-ingredient, .ingredient, li[class*="ingredient"]',
    ),
  ]
    .map((el) => el.textContent?.replace(/\s+/g, ' ').trim() ?? '')
    .filter(Boolean)

  const steps = [
    ...doc.querySelectorAll(
      '[itemprop="recipeInstructions"] li, .wprm-recipe-instruction, .instruction, .directions li',
    ),
  ]
    .map((el) => el.textContent?.replace(/\s+/g, ' ').trim() ?? '')
    .filter(Boolean)

  return {
    title,
    notes: sourceUrl ? `Imported from ${sourceUrl}` : '',
    ingredientSections: preferGroups(
      extractDomGroups(doc, INGREDIENT_GROUP),
      oneSection(ingredients),
    ),
    stepSections: preferGroups(extractDomGroups(doc, STEP_GROUP), oneSection(steps)),
    cook_time_minutes: null,
    servings: null,
    image: resolveImageUrl(extractMetaImage(doc), sourceUrl),
  }
}

function oneSection(items: string[]): ImportedSection[] {
  return items.length ? [{ title: null, items }] : []
}

function countItems(sections: ImportedSection[]): number {
  return sections.reduce((total, s) => total + s.items.length, 0)
}

/**
 * Recipe cards carry group names that JSON-LD ingredients drop, so use the DOM
 * grouping when it is actually split and covers most of the flat list.
 */
function preferGroups(groups: ImportedSection[], fallback: ImportedSection[]): ImportedSection[] {
  const titled = groups.filter((g) => g.title)
  if (!titled.length) return fallback
  const fallbackCount = countItems(fallback)
  if (fallbackCount && countItems(groups) < fallbackCount * 0.8) return fallback
  return groups
}

type GroupSelectors = {
  group: string
  name: string
  item: string
}

const INGREDIENT_GROUP: GroupSelectors = {
  group: '.wprm-recipe-ingredient-group, .tasty-recipes-ingredients-body',
  name: '.wprm-recipe-ingredient-group-name, .wprm-recipe-group-name, h3, h4, h5',
  item: '.wprm-recipe-ingredient, li',
}

const STEP_GROUP: GroupSelectors = {
  group: '.wprm-recipe-instruction-group, .tasty-recipes-instructions-body',
  name: '.wprm-recipe-instruction-group-name, .wprm-recipe-group-name, h3, h4, h5',
  item: '.wprm-recipe-instruction, li',
}

/** Scope to the recipe card so a page with several cards does not blend them. */
function recipeRoot(doc: Document): ParentNode {
  return (
    doc.querySelector('.wprm-recipe-container, .tasty-recipes, [itemtype*="Recipe"]') ?? doc
  )
}

/** Recipe cards prefix ingredients with checkbox glyphs and bullets. */
function elementText(el: Element): string {
  return (el.textContent ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[▢☐□■▪•·]+\s*/, '')
}

/**
 * Cards either wrap each group in its own container (WP Recipe Maker) or put
 * every group under one container split by headings (Tasty Recipes), so walk
 * headings and items together in document order.
 */
function extractDomGroups(doc: Document, selectors: GroupSelectors): ImportedSection[] {
  const containers = [...recipeRoot(doc).querySelectorAll(selectors.group)]
  const sections: ImportedSection[] = []

  for (const container of containers) {
    const nodes = [...container.querySelectorAll(`${selectors.name}, ${selectors.item}`)]
    let current: ImportedSection | null = null

    for (const el of nodes) {
      if (el.matches(selectors.name)) {
        current = { title: elementText(el) || null, items: [] }
        sections.push(current)
        continue
      }
      if (el.querySelector(selectors.item)) continue
      const text = elementText(el)
      if (!text) continue
      if (!current) {
        current = { title: null, items: [] }
        sections.push(current)
      }
      current.items.push(text)
    }
  }

  return sections.filter((section) => section.items.length > 0)
}

function extractMetaImage(doc: Document): string | null {
  const meta =
    doc.querySelector('meta[property="og:image"]') ||
    doc.querySelector('meta[name="twitter:image"]')
  return meta?.getAttribute('content')?.trim() || null
}

/** JSON-LD image can be a string, array, or ImageObject. */
function jsonLdImage(image: unknown): string | null {
  if (typeof image === 'string') return image
  if (Array.isArray(image)) {
    for (const entry of image) {
      const found = jsonLdImage(entry)
      if (found) return found
    }
    return null
  }
  if (image && typeof image === 'object' && 'url' in image) {
    return jsonLdImage((image as { url: unknown }).url)
  }
  return null
}

function resolveImageUrl(image: string | null, sourceUrl?: string): string | null {
  if (!image) return null
  try {
    return new URL(image, sourceUrl).toString()
  } catch {
    return null
  }
}

function extractJsonLdRecipe(doc: Document): ImportedRecipe | null {
  const scripts = [...doc.querySelectorAll('script[type="application/ld+json"]')]
  for (const script of scripts) {
    try {
      const data = JSON.parse(script.textContent || '')
      const nodes = Array.isArray(data) ? data : data['@graph'] ? data['@graph'] : [data]
      for (const node of nodes) {
        const type = node['@type']
        const isRecipe =
          type === 'Recipe' || (Array.isArray(type) && type.includes('Recipe'))
        if (!isRecipe) continue

        const ingredients: string[] = Array.isArray(node.recipeIngredient)
          ? node.recipeIngredient.map((i: unknown) => cleanText(String(i))).filter(Boolean)
          : []

        const servings = parseInt(String(node.recipeYield ?? ''), 10)
        const minutes = parseDurationMinutes(node.totalTime || node.cookTime)

        return {
          title: cleanText(String(node.name || 'Imported recipe')),
          notes: typeof node.description === 'string' ? cleanText(node.description) : '',
          ingredientSections: oneSection(ingredients),
          stepSections: jsonLdStepSections(node.recipeInstructions),
          cook_time_minutes: minutes,
          servings: Number.isFinite(servings) ? servings : null,
          image: jsonLdImage(node.image),
        }
      }
    } catch {
      // ignore bad JSON-LD
    }
  }
  return null
}

function jsonLdStepText(entry: unknown): string {
  if (typeof entry === 'string') return cleanText(entry)
  if (entry && typeof entry === 'object' && 'text' in entry) {
    return cleanText(String((entry as { text: unknown }).text))
  }
  return ''
}

/** `HowToSection` entries are how schema.org expresses multi-part instructions. */
function jsonLdStepSections(instructions: unknown): ImportedSection[] {
  if (typeof instructions === 'string') return oneSection([cleanText(instructions)].filter(Boolean))
  if (!Array.isArray(instructions)) return []

  const sections: ImportedSection[] = []
  let loose: string[] = []

  for (const entry of instructions) {
    const type = (entry as { '@type'?: unknown })?.['@type']
    const isSection =
      type === 'HowToSection' || (Array.isArray(type) && type.includes('HowToSection'))

    if (isSection) {
      if (loose.length) {
        sections.push({ title: null, items: loose })
        loose = []
      }
      const node = entry as { name?: unknown; itemListElement?: unknown }
      const items = (Array.isArray(node.itemListElement) ? node.itemListElement : [])
        .map(jsonLdStepText)
        .filter(Boolean)
      if (items.length) {
        sections.push({ title: cleanText(String(node.name ?? '')) || null, items })
      }
      continue
    }

    const text = jsonLdStepText(entry)
    if (text) loose.push(text)
  }

  if (loose.length) sections.push({ title: null, items: loose })
  return sections
}

/**
 * JSON-LD strings often carry HTML entities (&#32;, &amp;, …) and stray
 * markup. Decode them via the browser's HTML parser and tidy whitespace.
 */
function cleanText(raw: string): string {
  const doc = new DOMParser().parseFromString(raw, 'text/html')
  return (doc.body.textContent ?? '').replace(/\s+/g, ' ').trim()
}

function parseDurationMinutes(iso: unknown): number | null {
  if (typeof iso !== 'string') return null
  const match = iso.match(/PT(?:(\d+)H)?(?:(\d+)M)?/i)
  if (!match) return null
  const hours = Number(match[1] || 0)
  const mins = Number(match[2] || 0)
  const total = hours * 60 + mins
  return total > 0 ? total : null
}
