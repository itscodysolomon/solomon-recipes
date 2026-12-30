import { useEffect, useMemo, useState, type FormEvent } from 'react'
import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import {
  rectSwappingStrategy,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
} from '@dnd-kit/sortable'
import { Link, useNavigate } from 'react-router-dom'
import {
  clearPlanEntry,
  errorMessage,
  listPlanEntries,
  listRecipes,
  swapPlanDays,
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

/** The day stays put; its dinner can be dragged onto another day to swap them. */
function PlanDay({
  day,
  entry,
  busy,
  onSelect,
}: {
  day: Date
  entry: PlanEntry | undefined
  busy: boolean
  onSelect: () => void
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: toISODate(day),
    disabled: { draggable: !entry || busy, droppable: false },
  })
  const meal = entry?.label || entry?.recipe?.title
  const dayNotes = entry?.notes?.trim()
  const attachedRecipeId = entry?.recipe_id ?? entry?.recipe?.id ?? null
  const today = isSameDay(day, new Date())

  return (
    <div className={`day-row ${today ? 'today' : ''} ${isDragging ? 'dragging' : ''}`}>
      {/* Pointer shortcut only: the dinner button beside it does the same. */}
      <button type="button" className="day-date" tabIndex={-1} disabled={busy} onClick={onSelect}>
        <span className="d">{formatDayLabel(day)}</span>
        {today ? <span className="today-tag">TODAY</span> : null}
      </button>
      <div
        ref={setNodeRef}
        className="day-dinner"
        style={{
          transform: transform ? `translate3d(0, ${transform.y}px, 0)` : undefined,
          transition,
        }}
      >
        {entry ? (
          <button
            type="button"
            className="drag-handle"
            disabled={busy}
            {...attributes}
            {...listeners}
            aria-label={`Move ${meal || dayNotes || 'dinner'} from ${formatDayLabel(day)}`}
          >
            <span />
            <span />
            <span />
          </button>
        ) : null}
        <button
          type="button"
          className="day-row-main"
          aria-label={`${formatDayLabel(day)}: ${meal || 'add a dinner'}${dayNotes ? `, ${dayNotes}` : ''}`}
          disabled={busy}
          onClick={onSelect}
        >
          <span className="meal-block">
            <span className={`meal ${meal ? '' : 'empty'}`}>{meal || '+ add a dinner'}</span>
            {dayNotes ? <span className="day-note">{dayNotes}</span> : null}
          </span>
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
    </div>
  )
}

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
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 150, tolerance: 5 },
    }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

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
    setRecipeId(entry?.recipe_id ?? null)
    setLabel(entry?.recipe_id ? '' : (entry?.label ?? ''))
    setNotes(entry?.notes ?? '')
    setRecipeQuery('')
  }, [selectedDate, byDate])

  const filteredRecipes = useMemo(() => {
    const q = recipeQuery.trim().toLowerCase()
    if (!q) return recipes
    return recipes.filter((r) => r.title.toLowerCase().includes(q))
  }, [recipes, recipeQuery])

  const plannedCount = entries.filter((e) => e.recipe_id || e.label).length
  const selectedEntry = selectedDate ? byDate.get(selectedDate) : undefined
  const selectedRecipe = recipeId ? recipes.find((r) => r.id === recipeId) : undefined
  const attachedTitle = selectedRecipe?.title || selectedEntry?.label || 'Recipe'
  const canSave = Boolean(recipeId || label.trim() || notes.trim())

  function pickRecipe(recipe: Recipe) {
    setRecipeId(recipe.id)
    setLabel('')
  }

  function closeModal() {
    setSelectedDate(null)
  }

  function onLabelChange(value: string) {
    setLabel(value)
    if (value.trim()) setRecipeId(null)
  }

  async function saveDay(e: FormEvent) {
    e.preventDefault()
    if (!selectedDate || !canSave) return
    setBusy(true)
    try {
      const result =
        recipeId && selectedRecipe
          ? await upsertPlanEntry({
              date: selectedDate,
              recipe_id: selectedRecipe.id,
              label: selectedRecipe.title,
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

  async function onDragEnd({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id) return
    const from = String(active.id)
    const to = String(over.id)
    const previous = entries
    setEntries((prev) =>
      prev.map((e) => {
        if (e.date === from) return { ...e, date: to }
        if (e.date === to) return { ...e, date: from }
        return e
      }),
    )
    setBusy(true)
    try {
      await swapPlanDays(from, to)
      await refresh()
    } catch (err) {
      setEntries(previous)
      await refresh()
      setError(errorMessage(err, 'Could not move that dinner'))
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

      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={days.map(toISODate)} strategy={rectSwappingStrategy}>
          <div className="stack">
            {days.map((day) => {
              const iso = toISODate(day)
              return (
                <PlanDay
                  key={iso}
                  day={day}
                  entry={byDate.get(iso)}
                  busy={busy}
                  onSelect={() => setSelectedDate(iso)}
                />
              )
            })}
          </div>
        </SortableContext>
      </DndContext>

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
                <button
                  type="button"
                  className="btn secondary"
                  disabled={busy}
                  onClick={() => navigate(`/recipes/${recipeId}`)}
                >
                  Open recipe
                </button>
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
