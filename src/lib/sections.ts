import type { Ingredient, RecipeSection } from './types'

/** Sections stored before this feature existed are plain arrays of items. */
type RawSection = { title?: unknown; items?: unknown }

function isSectionShape(value: unknown): value is RawSection {
  return typeof value === 'object' && value !== null && Array.isArray((value as RawSection).items)
}

function cleanTitle(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return trimmed ? trimmed : null
}

function normalizeSections<T>(raw: unknown, coerce: (item: unknown) => T | null): RecipeSection<T>[] {
  if (!Array.isArray(raw)) return []

  const sections: RecipeSection<T>[] = []
  let loose: T[] = []

  const flushLoose = () => {
    if (loose.length) {
      sections.push({ title: null, items: loose })
      loose = []
    }
  }

  for (const entry of raw) {
    if (isSectionShape(entry)) {
      flushLoose()
      const items = ((entry.items as unknown[]) ?? []).map(coerce).filter((i): i is T => i !== null)
      if (items.length) sections.push({ title: cleanTitle(entry.title), items })
    } else {
      const item = coerce(entry)
      if (item !== null) loose.push(item)
    }
  }
  flushLoose()

  return sections
}

function coerceIngredient(value: unknown): Ingredient | null {
  if (typeof value === 'string') {
    const text = value.trim()
    return text ? { text } : null
  }
  if (typeof value === 'object' && value !== null) {
    const raw = value as Partial<Ingredient>
    const text = typeof raw.text === 'string' ? raw.text.trim() : ''
    if (!text) return null
    return {
      text,
      quantity: raw.quantity ?? null,
      unit: raw.unit ?? null,
    }
  }
  return null
}

function coerceStep(value: unknown): string | null {
  if (typeof value === 'string') {
    const text = value.trim()
    return text ? text : null
  }
  if (typeof value === 'object' && value !== null) {
    const text = (value as { text?: unknown }).text
    if (typeof text === 'string' && text.trim()) return text.trim()
  }
  return null
}

export function normalizeIngredientSections(raw: unknown): RecipeSection<Ingredient>[] {
  return normalizeSections(raw, coerceIngredient)
}

export function normalizeStepSections(raw: unknown): RecipeSection<string>[] {
  return normalizeSections(raw, coerceStep)
}

export function flattenSections<T>(sections: RecipeSection<T>[]): T[] {
  return sections.flatMap((section) => section.items)
}

export function countSectionItems<T>(sections: RecipeSection<T>[]): number {
  return sections.reduce((total, section) => total + section.items.length, 0)
}

/** Editable shape used by the add/edit form: one textarea per section. */
export type SectionDraft = {
  key: string
  title: string
  text: string
}

let draftCounter = 0

export function newSectionDraft(title = '', text = ''): SectionDraft {
  draftCounter += 1
  return { key: `section-${draftCounter}`, title, text }
}

export function ingredientSectionsToDrafts(sections: RecipeSection<Ingredient>[]): SectionDraft[] {
  if (!sections.length) return [newSectionDraft()]
  return sections.map((section) =>
    newSectionDraft(section.title ?? '', section.items.map((i) => i.text).join('\n')),
  )
}

export function stepSectionsToDrafts(sections: RecipeSection<string>[]): SectionDraft[] {
  if (!sections.length) return [newSectionDraft()]
  return sections.map((section) => newSectionDraft(section.title ?? '', section.items.join('\n')))
}

function draftLines(draft: SectionDraft): string[] {
  return draft.text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
}

export function draftsToIngredientSections(drafts: SectionDraft[]): RecipeSection<Ingredient>[] {
  return drafts
    .map((draft) => ({
      title: draft.title.trim() || null,
      items: draftLines(draft).map((text) => ({ text })),
    }))
    .filter((section) => section.items.length > 0)
}

export function draftsToStepSections(drafts: SectionDraft[]): RecipeSection<string>[] {
  return drafts
    .map((draft) => ({ title: draft.title.trim() || null, items: draftLines(draft) }))
    .filter((section) => section.items.length > 0)
}
