import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  clearPlanEntry,
  errorMessage,
  listPlanEntries,
  listRecipes,
  upsertPlanEntry,
} from '../lib/api'
import {
  formatDayLabel,
  formatRangeLabel,
  isSameDay,
  nextSevenDays,
  toISODate,
} from '../lib/dates'
import type { PlanEntry, Recipe } from '../lib/types'

export function PlanPage() {
  const navigate = useNavigate()
  const days = useMemo(() => nextSevenDays(), [])
  const from = toISODate(days[0])
  const to = toISODate(days[6])

  const [entries, setEntries] = useState<PlanEntry[]>([])
  const [recipes, setRecipes] = useState<Recipe[]>([])
  const [selectedDate, setSelectedDate] = useState<string | null>(null)
  const [recipeId, setRecipeId] = useState<string | null>(null)
  const [recipeQuery, setRecipeQuery] = useState('')
  const [label, setLabel] = useState('')
  const [notes, setNotes] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)

  async function refresh() {
    try {
      const [plan, recipeList] = await Promise.all([
        listPlanEntries(from, to),
        listRecipes(),
      ])
      setEntries(plan)
      setRecipes(recipeList)
      setError('')
    } catch (err) {
      setError(errorMessage(err, 'Could not load plan'))
    }
  }

  useEffect(() => {
    void refresh()
  }, [from, to])

  const byDate = useMemo(() => {
    const map = new Map<string, PlanEntry>()
    for (const e of entries) map.set(e.date, e)
    return map
  }, [entries])

  useEffect(() => {
    if (!selectedDate) {
      setRecipeQuery('')
      return
    }
    const entry = byDate.get(selectedDate)
    const linkedId =
      entry?.recipe_id ??
      entry?.recipe?.id ??
      (entry?.label
        ? recipes.find((r) => r.title.trim().toLowerCase() === entry.label!.trim().toLowerCase())
            ?.id
        : null) ??
      null
    setRecipeId(linkedId)
    setLabel(linkedId ? '' : (entry?.label ?? ''))
    setNotes(entry?.notes ?? '')
    setRecipeQuery('')
  }, [selectedDate, byDate, recipes])

  const filteredRecipes = useMemo(() => {
    const q = recipeQuery.trim().toLowerCase()
    if (!q) return recipes
    return recipes.filter((r) => r.title.toLowerCase().includes(q))
  }, [recipes, recipeQuery])

  const plannedCount = entries.filter((e) => e.recipe_id || e.label).length
  const selectedEntry = selectedDate ? byDate.get(selectedDate) : undefined
  const selectedRecipe = recipeId ? recipes.find((r) => r.id === recipeId) : undefined
  const attachedTitle =
    selectedRecipe?.title || selectedEntry?.recipe?.title || selectedEntry?.label || 'Recipe'
  const canSave = Boolean(recipeId || label.trim() || notes.trim())

  function recipeIdForEntry(entry: PlanEntry | undefined): string | null {
    if (!entry) return null
    if (entry.recipe_id) return entry.recipe_id
    if (entry.recipe?.id) return entry.recipe.id
    const title = entry.label?.trim().toLowerCase()
    if (!title) return null
    // Recover Open for dinners saved as a title only (no recipe_id).
    return recipes.find((r) => r.title.trim().toLowerCase() === title)?.id ?? null
  }

  function pickRecipe(recipe: Recipe) {
    setRecipeId(recipe.id)
    setLabel('')
  }

  function clearAttachedRecipe() {
    setRecipeId(null)
  }

  function closeModal() {
    setSelectedDate(null)
  }

  function onLabelChange(value: string) {
    setLabel(value)
    const trimmed = value.trim()
    if (!trimmed) return
    // Keep the attachment when the field is filled with the recipe title
    // (common with mobile autofill); only detach for a different dinner name.
    if (recipeId && trimmed.toLowerCase() === attachedTitle.toLowerCase()) return
    setRecipeId(null)
  }

  async function saveDay(e: FormEvent) {
    e.preventDefault()
    if (!selectedDate || !canSave) return
    setBusy(true)
    try {
      const result = recipeId
        ? await upsertPlanEntry({
            date: selectedDate,
            recipe_id: recipeId,
            label: selectedRecipe?.title || attachedTitle,
            notes: notes.trim(),
          })
        : await upsertPlanEntry({
            date: selectedDate,
            recipe_id: null,
            label: label.trim() || null,
            notes: notes.trim(),
          })
      closeModal()
      setNotice(result.warning ?? '')
      setError('')
      await refresh()
    } catch (err) {
      setError(errorMessage(err, 'Could not save'))
    } finally {
      setBusy(false)
    }
  }

  async function clearDay() {
    if (!selectedDate) return
    setBusy(true)
    try {
      await clearPlanEntry(selectedDate)
      closeModal()
      await refresh()
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="stack" style={{ paddingTop: 16 }}>
      <h1 className="page-title">Next 7 days</h1>
      <p className="meta">
        {formatRangeLabel(days)} · {plannedCount === 1 ? '1 dinner planned' : `${plannedCount} dinners planned`}
      </p>

      {error ? <p className="error">{error}</p> : null}
      {notice ? <p className="meta">{notice}</p> : null}

      <div className="stack">
        {days.map((day) => {
          const iso = toISODate(day)
          const entry = byDate.get(iso)
          const meal = entry?.label || entry?.recipe?.title
          const dayNotes = entry?.notes?.trim()
          const attachedRecipeId = recipeIdForEntry(entry)
          const today = isSameDay(day, new Date())
          return (
            <div key={iso} className={`day-row ${today ? 'today' : ''}`}>
              <button
                type="button"
                className="day-row-main"
                onClick={() => setSelectedDate(iso)}
              >
                <span className="d">{formatDayLabel(day)}</span>
                <span className="meal-block">
                  <span className={`meal ${meal ? '' : 'empty'}`}>{meal || '+ add a dinner'}</span>
                  {dayNotes ? <span className="day-note">{dayNotes}</span> : null}
                </span>
                {today ? <span className="today-tag">TODAY</span> : null}
              </button>
              {attachedRecipeId ? (
                <Link
                  to={`/recipes/${attachedRecipeId}`}
                  className="day-open"
                  aria-label={`Open recipe for ${formatDayLabel(day)}`}
                >
                  Open
                </Link>
              ) : null}
            </div>
          )
        })}
      </div>

      {selectedDate ? (
        <div className="modal-backdrop" onClick={closeModal}>
          <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
            <h2 className="page-title" style={{ fontSize: 22 }}>
              Plan {selectedDate}
            </h2>
            <p className="meta">Pick a recipe or type a dinner, add a side if you want, then save.</p>
            {error ? <p className="error">{error}</p> : null}

            {recipeId ? (
              <div className="plan-attached">
                <div className="plan-attached-copy">
                  <span className="meta">Attached recipe</span>
                  <strong>{attachedTitle}</strong>
                </div>
                <div className="plan-attached-actions">
                  <button
                    type="button"
                    className="btn secondary"
                    disabled={busy}
                    onClick={() => navigate(`/recipes/${recipeId}`)}
                  >
                    Open recipe
                  </button>
                  <button
                    type="button"
                    className="btn quiet"
                    disabled={busy}
                    onClick={clearAttachedRecipe}
                  >
                    Detach
                  </button>
                </div>
              </div>
            ) : null}

            <form className="stack" onSubmit={saveDay} style={{ marginTop: 12 }}>
              <div className="label">From our recipes</div>
              <input
                className="search"
                type="search"
                value={recipeQuery}
                onChange={(e) => setRecipeQuery(e.target.value)}
                placeholder="Search recipes…"
                aria-label="Search recipes"
                autoComplete="off"
                disabled={busy}
              />
              <div className="card-list" style={{ maxHeight: 220, overflow: 'auto' }}>
                {filteredRecipes.length === 0 ? (
                  <p className="meta" style={{ padding: '8px 4px' }}>
                    {recipeQuery.trim()
                      ? 'No recipes match that search.'
                      : 'No recipes yet. Add one from the Recipes tab.'}
                  </p>
                ) : (
                  filteredRecipes.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      className={`recipe-row ${recipeId === r.id ? 'selected' : ''}`}
                      style={{ width: '100%', textAlign: 'left', cursor: 'pointer' }}
                      disabled={busy}
                      onClick={() => pickRecipe(r)}
                    >
                      <div className="thumb">{r.title.charAt(0)}</div>
                      <div className="body">
                        <h3>{r.title}</h3>
                        <p>{r.cook_time_minutes ? `${r.cook_time_minutes} min` : 'Recipe'}</p>
                      </div>
                    </button>
                  ))
                )}
              </div>

              <div className="field">
                <label htmlFor="label">Or type a dinner</label>
                <input
                  id="label"
                  value={label}
                  onChange={(e) => onLabelChange(e.target.value)}
                  placeholder="Leftovers, takeout…"
                  autoComplete="off"
                  autoCorrect="off"
                  disabled={busy || Boolean(recipeId)}
                />
              </div>

              <div className="field">
                <label htmlFor="plan-notes">Side or note</label>
                <textarea
                  id="plan-notes"
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Roasted broccoli, rice…"
                  autoComplete="off"
                />
              </div>

              <div className="btn-row">
                <button type="button" className="btn quiet" onClick={closeModal}>
                  Cancel
                </button>
                <button type="submit" className="btn primary" disabled={busy || !canSave}>
                  Save
                </button>
              </div>
              <button type="button" className="btn secondary" disabled={busy} onClick={() => void clearDay()}>
                Clear day
              </button>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  )
}
