import { normalizeIngredientSections, normalizeStepSections } from './sections'
import { isSupabaseConfigured, requireSupabase } from './supabase'
import type {
  PlanEntry,
  Profile,
  Recipe,
  RecipeInput,
  ShoppingItem,
} from './types'

const LOCAL_KEY = 'solomons-cook-v1'

type LocalState = {
  householdId: string
  profile: Profile
  recipes: Recipe[]
  plan: PlanEntry[]
  shopping: ShoppingItem[]
}

function uid(): string {
  return crypto.randomUUID()
}

export function errorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message) return err.message
  if (err && typeof err === 'object' && 'message' in err) {
    const message = (err as { message?: unknown }).message
    if (typeof message === 'string' && message.trim()) return message
  }
  return fallback
}

export type UpsertPlanResult = {
  entry: PlanEntry
  warning?: string
}

function isMissingNotesColumn(error: { message?: string; code?: string } | null): boolean {
  return Boolean(
    error &&
      error.code === '42703' &&
      /plan_entries\.notes|column .*notes/i.test(error.message ?? ''),
  )
}

/** Once we learn the DB lacks plan_entries.notes, skip sending it for this session. */
let planNotesColumnMissing = false

const NOTES_UNAVAILABLE_WARNING =
  'Dinner saved. Side notes will stick after the database notes column is added.'

function emptyLocal(): LocalState {
  const householdId = uid()
  return {
    householdId,
    profile: {
      id: 'local-user',
      display_name: 'Cook',
      household_id: householdId,
    },
    recipes: [],
    plan: [],
    shopping: [],
  }
}

function readLocal(): LocalState {
  try {
    const raw = localStorage.getItem(LOCAL_KEY)
    if (!raw) {
      const state = emptyLocal()
      writeLocal(state)
      return state
    }
    return JSON.parse(raw) as LocalState
  } catch {
    const state = emptyLocal()
    writeLocal(state)
    return state
  }
}

function writeLocal(state: LocalState) {
  localStorage.setItem(LOCAL_KEY, JSON.stringify(state))
}

function normalizeRecipe(row: Recipe): Recipe {
  return {
    ...row,
    ingredients: normalizeIngredientSections(row.ingredients),
    steps: normalizeStepSections(row.steps),
    tags: Array.isArray(row.tags) ? row.tags : [],
    notes: row.notes ?? '',
  }
}

function normalizePlanEntry(row: PlanEntry, recipe?: Recipe | null): PlanEntry {
  return {
    ...row,
    notes: row.notes ?? '',
    recipe: recipe === undefined ? row.recipe : recipe,
  }
}

export async function getProfile(): Promise<Profile | null> {
  if (!isSupabaseConfigured) return readLocal().profile

  const sb = requireSupabase()
  const { data: auth } = await sb.auth.getUser()
  if (!auth.user) return null

  const { data, error } = await sb
    .from('profiles')
    .select('id, display_name, household_id')
    .eq('id', auth.user.id)
    .maybeSingle()

  if (error) throw error
  return data
}

export async function listRecipes(): Promise<Recipe[]> {
  if (!isSupabaseConfigured) {
    return readLocal().recipes.map(normalizeRecipe)
  }

  const sb = requireSupabase()
  const { data, error } = await sb
    .from('recipes')
    .select('*')
    .order('updated_at', { ascending: false })

  if (error) throw error
  return (data ?? []).map((r) => normalizeRecipe(r as Recipe))
}

export async function getRecipe(id: string): Promise<Recipe | null> {
  if (!isSupabaseConfigured) {
    const local = readLocal().recipes.find((r) => r.id === id)
    return local ? normalizeRecipe(local) : null
  }

  const sb = requireSupabase()
  const { data, error } = await sb.from('recipes').select('*').eq('id', id).maybeSingle()
  if (error) throw error
  return data ? normalizeRecipe(data as Recipe) : null
}

export async function createRecipe(input: RecipeInput): Promise<Recipe> {
  const profile = await getProfile()
  if (!profile?.household_id) throw new Error('No household')

  const payload = {
    household_id: profile.household_id,
    title: input.title.trim(),
    notes: input.notes ?? '',
    ingredients: input.ingredients ?? [],
    steps: input.steps ?? [],
    tags: input.tags ?? [],
    cook_time_minutes: input.cook_time_minutes ?? null,
    servings: input.servings ?? 4,
    photo_path: input.photo_path ?? null,
    favorite: input.favorite ?? false,
  }

  if (!isSupabaseConfigured) {
    const state = readLocal()
    const now = new Date().toISOString()
    const recipe: Recipe = {
      id: uid(),
      ...payload,
      times_cooked: 0,
      last_cooked_at: null,
      created_at: now,
      updated_at: now,
    }
    state.recipes.unshift(recipe)
    writeLocal(state)
    return normalizeRecipe(recipe)
  }

  const sb = requireSupabase()
  const { data, error } = await sb.from('recipes').insert(payload).select('*').single()
  if (error) throw error
  return normalizeRecipe(data as Recipe)
}

export async function updateRecipe(
  id: string,
  patch: Partial<RecipeInput> & {
    times_cooked?: number
    last_cooked_at?: string | null
  },
): Promise<Recipe> {
  if (!isSupabaseConfigured) {
    const state = readLocal()
    const idx = state.recipes.findIndex((r) => r.id === id)
    if (idx < 0) throw new Error('Recipe not found')
    const next = {
      ...state.recipes[idx],
      ...patch,
      updated_at: new Date().toISOString(),
    } as Recipe
    state.recipes[idx] = next
    writeLocal(state)
    return normalizeRecipe(next)
  }

  const sb = requireSupabase()
  const { data, error } = await sb
    .from('recipes')
    .update(patch)
    .eq('id', id)
    .select('*')
    .single()
  if (error) throw error
  return normalizeRecipe(data as Recipe)
}

export async function deleteRecipe(id: string): Promise<void> {
  if (!isSupabaseConfigured) {
    const state = readLocal()
    state.recipes = state.recipes.filter((r) => r.id !== id)
    state.plan = state.plan.map((p) =>
      p.recipe_id === id ? { ...p, recipe_id: null } : p,
    )
    writeLocal(state)
    return
  }

  const sb = requireSupabase()
  const { error } = await sb.from('recipes').delete().eq('id', id)
  if (error) throw error
}

export async function listPlanEntries(from: string, to: string): Promise<PlanEntry[]> {
  if (!isSupabaseConfigured) {
    const state = readLocal()
    return state.plan
      .filter((p) => p.date >= from && p.date <= to)
      .map((p) =>
        normalizePlanEntry(p, state.recipes.find((r) => r.id === p.recipe_id) ?? null),
      )
      .sort((a, b) => a.date.localeCompare(b.date))
  }

  const sb = requireSupabase()
  const { data, error } = await sb
    .from('plan_entries')
    .select('*, recipe:recipes(*)')
    .gte('date', from)
    .lte('date', to)
    .order('date')

  if (error) throw error
  return (data ?? []).map((row) => {
    const r = row as PlanEntry & { recipe?: Recipe | Recipe[] | null }
    const recipe = Array.isArray(r.recipe) ? r.recipe[0] : r.recipe
    return normalizePlanEntry(r, recipe ? normalizeRecipe(recipe) : null)
  })
}

export async function upsertPlanEntry(input: {
  date: string
  recipe_id?: string | null
  label?: string | null
  notes?: string
}): Promise<UpsertPlanResult> {
  const profile = await getProfile()
  if (!profile?.household_id) throw new Error('No household')

  if (!isSupabaseConfigured) {
    const state = readLocal()
    const existing = state.plan.find((p) => p.date === input.date)
    if (existing) {
      if ('recipe_id' in input) existing.recipe_id = input.recipe_id ?? null
      if ('label' in input) existing.label = input.label ?? null
      if (input.notes !== undefined) existing.notes = input.notes
      else if (existing.notes == null) existing.notes = ''
      writeLocal(state)
      return {
        entry: normalizePlanEntry(
          existing,
          state.recipes.find((r) => r.id === existing.recipe_id) ?? null,
        ),
      }
    }
    const entry: PlanEntry = {
      id: uid(),
      household_id: profile.household_id,
      date: input.date,
      recipe_id: input.recipe_id ?? null,
      label: input.label ?? null,
      notes: input.notes ?? '',
      created_at: new Date().toISOString(),
    }
    state.plan.push(entry)
    writeLocal(state)
    return {
      entry: normalizePlanEntry(
        entry,
        state.recipes.find((r) => r.id === entry.recipe_id) ?? null,
      ),
    }
  }

  const sb = requireSupabase()
  const basePayload: {
    household_id: string
    date: string
    recipe_id?: string | null
    label?: string | null
    notes?: string
  } = {
    household_id: profile.household_id,
    date: input.date,
  }
  if ('recipe_id' in input) basePayload.recipe_id = input.recipe_id ?? null
  if ('label' in input) basePayload.label = input.label ?? null

  const wantsNotes = input.notes !== undefined && !planNotesColumnMissing
  const payload = wantsNotes ? { ...basePayload, notes: input.notes } : basePayload

  const first = await sb
    .from('plan_entries')
    .upsert(payload, { onConflict: 'household_id,date' })
    .select('*, recipe:recipes(*)')
    .single()

  if (!first.error) {
    const r = first.data as PlanEntry & { recipe?: Recipe | null }
    return {
      entry: normalizePlanEntry(r, r.recipe ? normalizeRecipe(r.recipe) : null),
    }
  }

  if (wantsNotes && isMissingNotesColumn(first.error)) {
    planNotesColumnMissing = true
    const retry = await sb
      .from('plan_entries')
      .upsert(basePayload, { onConflict: 'household_id,date' })
      .select('*, recipe:recipes(*)')
      .single()
    if (retry.error) throw new Error(retry.error.message || 'Could not save plan entry')
    const r = retry.data as PlanEntry & { recipe?: Recipe | null }
    return {
      entry: normalizePlanEntry(r, r.recipe ? normalizeRecipe(r.recipe) : null),
      warning: input.notes?.trim() ? NOTES_UNAVAILABLE_WARNING : undefined,
    }
  }

  throw new Error(first.error.message || 'Could not save plan entry')
}

export async function clearPlanEntry(date: string): Promise<void> {
  if (!isSupabaseConfigured) {
    const state = readLocal()
    state.plan = state.plan.filter((p) => p.date !== date)
    writeLocal(state)
    return
  }

  const profile = await getProfile()
  if (!profile?.household_id) throw new Error('No household')
  const sb = requireSupabase()
  const { error } = await sb
    .from('plan_entries')
    .delete()
    .eq('household_id', profile.household_id)
    .eq('date', date)
  if (error) throw error
}

/** Moves a day's dinner and note to another day, swapping with whatever is there. */
export async function swapPlanDays(from: string, to: string): Promise<void> {
  if (!isSupabaseConfigured) {
    const state = readLocal()
    state.plan = state.plan.map((p) => {
      if (p.date === from) return { ...p, date: to }
      if (p.date === to) return { ...p, date: from }
      return p
    })
    writeLocal(state)
    return
  }

  const profile = await getProfile()
  if (!profile?.household_id) throw new Error('No household')
  const sb = requireSupabase()

  // Read both days again so a change made on another device is not overwritten.
  const { data, error } = await sb
    .from('plan_entries')
    .select('*')
    .eq('household_id', profile.household_id)
    .in('date', [from, to])
  if (error) throw error
  const rows = (data ?? []) as PlanEntry[]
  const source = rows.find((r) => r.date === from)
  const target = rows.find((r) => r.date === to)
  if (!source) throw new Error('That dinner was changed on another device.')

  if (!target) {
    const moved = await sb.from('plan_entries').update({ date: to }).eq('id', source.id)
    if (moved.error) throw moved.error
    return
  }

  // Dates are unique per household, so trade the contents rather than the
  // dates. A single upsert means both days change or neither does.
  const contentsOn = (date: string, row: PlanEntry) => ({
    household_id: profile.household_id,
    date,
    recipe_id: row.recipe_id,
    label: row.label,
    ...('notes' in row ? { notes: row.notes } : {}), // absent before migration 002
  })
  const swapped = await sb
    .from('plan_entries')
    .upsert([contentsOn(to, source), contentsOn(from, target)], {
      onConflict: 'household_id,date',
    })
  if (swapped.error) throw swapped.error
}

// Items are ordered by created_at. Neighbors can be 1 ms apart after a reorder,
// so placing an item between two others needs the database's microseconds,
// which Date drops.
function toMicros(timestamp: string): number {
  const fraction = /\.(\d+)/.exec(timestamp)?.[1] ?? ''
  const seconds = Math.floor(Date.parse(timestamp) / 1000)
  return seconds * 1_000_000 + Number(fraction.padEnd(6, '0').slice(0, 6))
}

function fromMicros(micros: number): string {
  const extra = String(micros % 1000).padStart(3, '0')
  return new Date(Math.floor(micros / 1000)).toISOString().replace('Z', `${extra}Z`)
}

export async function listShoppingItems(): Promise<ShoppingItem[]> {
  if (!isSupabaseConfigured) {
    return readLocal().shopping.sort(
      (a, b) => toMicros(a.created_at) - toMicros(b.created_at),
    )
  }

  const sb = requireSupabase()
  const { data, error } = await sb
    .from('shopping_items')
    .select('*')
    .order('created_at')
  if (error) throw error
  return data ?? []
}

/** How often an open list re-checks, in case a live update was missed. */
const SHOPPING_POLL_MS = 10_000

/**
 * Calls onChange whenever the shopping list may have changed on another device.
 * Live updates need migration 003; the poll covers a missing migration or a
 * dropped connection.
 */
export function watchShoppingItems(onChange: () => void): () => void {
  if (!isSupabaseConfigured) return () => {}

  const sb = requireSupabase()
  let timer: number | undefined
  // One reorder or clear produces an event per row, so group them.
  const notify = () => {
    window.clearTimeout(timer)
    timer = window.setTimeout(onChange, 100)
  }
  const notifyIfVisible = () => {
    if (document.visibilityState === 'visible') notify()
  }

  const channel = sb
    // Unique name: a remount must not reuse a channel that is still closing.
    .channel(`shopping-items-${uid()}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'shopping_items' },
      notify,
    )
    .subscribe((status) => {
      // Also fires after a reconnect, to catch up on anything missed.
      if (status === 'SUBSCRIBED') notify()
    })

  const poll = window.setInterval(notifyIfVisible, SHOPPING_POLL_MS)
  document.addEventListener('visibilitychange', notifyIfVisible)

  return () => {
    window.clearTimeout(timer)
    window.clearInterval(poll)
    document.removeEventListener('visibilitychange', notifyIfVisible)
    void sb.removeChannel(channel)
  }
}

export async function replaceShoppingList(
  items: Omit<ShoppingItem, 'id' | 'household_id' | 'created_at'>[],
): Promise<ShoppingItem[]> {
  const profile = await getProfile()
  if (!profile?.household_id) throw new Error('No household')

  if (!isSupabaseConfigured) {
    const state = readLocal()
    const now = Date.now()
    state.shopping = items.map((item, index) => ({
      id: uid(),
      household_id: profile.household_id!,
      created_at: new Date(now + index).toISOString(),
      ...item,
    }))
    writeLocal(state)
    return state.shopping
  }

  const sb = requireSupabase()
  await sb.from('shopping_items').delete().eq('household_id', profile.household_id)
  if (items.length === 0) return []

  const { data, error } = await sb
    .from('shopping_items')
    .insert(
      items.map((item, index) => ({
        household_id: profile.household_id,
        created_at: new Date(Date.now() + index).toISOString(),
        ...item,
      })),
    )
    .select('*')
  if (error) throw error
  return data ?? []
}

export async function updateShoppingItem(
  id: string,
  patch: Partial<Pick<ShoppingItem, 'checked' | 'name' | 'section'>>,
): Promise<void> {
  if (!isSupabaseConfigured) {
    const state = readLocal()
    const item = state.shopping.find((s) => s.id === id)
    if (item) Object.assign(item, patch)
    writeLocal(state)
    return
  }

  const sb = requireSupabase()
  const { error } = await sb.from('shopping_items').update(patch).eq('id', id)
  if (error) throw error
}

export async function addShoppingItem(
  name: string,
  createdAt?: string,
): Promise<ShoppingItem> {
  const profile = await getProfile()
  if (!profile?.household_id) throw new Error('No household')

  const payload = {
    household_id: profile.household_id,
    name: name.trim(),
    section: 'Other',
    checked: false,
    source_note: '',
  }

  if (!isSupabaseConfigured) {
    const state = readLocal()
    const item: ShoppingItem = {
      id: uid(),
      created_at: createdAt ?? new Date().toISOString(),
      ...payload,
    }
    state.shopping.push(item)
    writeLocal(state)
    return item
  }

  const sb = requireSupabase()
  const { data, error } = await sb
    .from('shopping_items')
    // An undefined created_at is left out, so the database sets it.
    .insert({ ...payload, created_at: createdAt })
    .select('*')
    .single()
  if (error) throw error
  return data as ShoppingItem
}

/** Adds an item right below another one, or at the end if that one is gone. */
export async function addShoppingItemBelow(
  name: string,
  aboveId: string,
): Promise<ShoppingItem> {
  // Read the saved order first: another device may have changed it.
  let items = await listShoppingItems()
  let index = items.findIndex((item) => item.id === aboveId)
  if (index < 0) return addShoppingItem(name)

  const gapBelow = () =>
    index + 1 < items.length
      ? toMicros(items[index + 1].created_at) - toMicros(items[index].created_at)
      : 2000 // last item: go 1 ms after it
  if (gapBelow() < 2) {
    // No room left between the two, so space the whole list out again.
    await reorderShoppingItems(items.map((item) => item.id))
    items = await listShoppingItems()
    index = items.findIndex((item) => item.id === aboveId)
    if (index < 0) return addShoppingItem(name)
  }

  const createdAt = toMicros(items[index].created_at) + Math.floor(gapBelow() / 2)
  return addShoppingItem(name, fromMicros(createdAt))
}

export async function deleteShoppingItem(id: string): Promise<void> {
  if (!isSupabaseConfigured) {
    const state = readLocal()
    state.shopping = state.shopping.filter((s) => s.id !== id)
    writeLocal(state)
    return
  }

  const sb = requireSupabase()
  const { error } = await sb.from('shopping_items').delete().eq('id', id)
  if (error) throw error
}

export async function reorderShoppingItems(ids: string[]): Promise<void> {
  const orderedAt = Date.now()
  const dates = new Map(
    ids.map((id, index) => [id, new Date(orderedAt + index).toISOString()]),
  )

  if (!isSupabaseConfigured) {
    const state = readLocal()
    state.shopping = ids
      .map((id) => state.shopping.find((item) => item.id === id))
      .filter((item): item is ShoppingItem => Boolean(item))
      .map((item) => ({ ...item, created_at: dates.get(item.id)! }))
    writeLocal(state)
    return
  }

  const sb = requireSupabase()
  const results = await Promise.all(
    ids.map((id) =>
      sb.from('shopping_items').update({ created_at: dates.get(id) }).eq('id', id),
    ),
  )
  const failed = results.find((result) => result.error)
  if (failed?.error) throw failed.error
}

export async function clearShoppingItems(): Promise<void> {
  if (!isSupabaseConfigured) {
    const state = readLocal()
    state.shopping = []
    writeLocal(state)
    return
  }

  const profile = await getProfile()
  if (!profile?.household_id) throw new Error('No household')
  const { error } = await requireSupabase()
    .from('shopping_items')
    .delete()
    .eq('household_id', profile.household_id)
  if (error) throw error
}