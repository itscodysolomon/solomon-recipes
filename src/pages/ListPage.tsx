import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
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
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import {
  addShoppingItem,
  clearShoppingItems,
  deleteShoppingItem,
  errorMessage,
  listShoppingItems,
  reorderShoppingItems,
  updateShoppingItem,
  watchShoppingItems,
} from '../lib/api'
import { sortByPublixRoute } from '../lib/publixRoute'
import type { ShoppingItem } from '../lib/types'

function SortableShoppingItem({
  item,
  onToggle,
  onRemove,
}: {
  item: ShoppingItem
  onToggle: (item: ShoppingItem) => void
  onRemove: (id: string) => void
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: item.id })

  return (
    <div
      ref={setNodeRef}
      className={`shopping-row check-row ${item.checked ? 'done' : ''} ${isDragging ? 'dragging' : ''}`}
      style={{ transform: CSS.Transform.toString(transform), transition }}
    >
      <button
        type="button"
        className="drag-handle"
        aria-label={`Move ${item.name}`}
        {...attributes}
        {...listeners}
      >
        <span />
        <span />
        <span />
      </button>
      <input
        type="checkbox"
        checked={item.checked}
        onChange={() => onToggle(item)}
      />
      <span className="shopping-name">{item.name}</span>
      {item.source_note ? <span className="shopping-source">{item.source_note}</span> : null}
      <button
        type="button"
        className="remove-item"
        onClick={() => onRemove(item.id)}
        aria-label={`Remove ${item.name}`}
      >
        ×
      </button>
    </div>
  )
}

export function ListPage() {
  const [items, setItems] = useState<ShoppingItem[]>([])
  const [draft, setDraft] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [clearing, setClearing] = useState(false)
  const [sorting, setSorting] = useState(false)
  const [sortNote, setSortNote] = useState('')
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 150, tolerance: 5 },
    }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  // Local edits (saves in flight, or a drag) that a reload must not overwrite.
  const pendingEdits = useRef(0)
  const latestSync = useRef(0)
  const loaded = useRef(false)

  const sync = useCallback(async () => {
    if (pendingEdits.current > 0) return // endEdit syncs once edits finish
    const id = ++latestSync.current
    try {
      const next = await listShoppingItems()
      if (id !== latestSync.current) return
      setItems(next)
      if (!loaded.current) setError('')
      loaded.current = true
      setLoading(false)
    } catch (err) {
      // A failed background reload keeps the list as is; the next one retries.
      if (id !== latestSync.current || loaded.current) return
      setError(errorMessage(err, 'Could not load list'))
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void sync()
    return watchShoppingItems(() => void sync())
  }, [sync])

  function beginEdit() {
    pendingEdits.current += 1
    latestSync.current += 1 // discard any reload that started before this edit
  }

  function endEdit() {
    pendingEdits.current -= 1
    void sync()
  }

  async function save(write: () => Promise<void>, failure: string) {
    const previous = items
    beginEdit()
    try {
      await write()
      setError('')
    } catch (err) {
      setItems(previous)
      setError(errorMessage(err, failure))
    } finally {
      endEdit()
    }
  }

  async function toggle(item: ShoppingItem) {
    const checked = !item.checked
    setItems((prev) => prev.map((i) => (i.id === item.id ? { ...i, checked } : i)))
    await save(
      () => updateShoppingItem(item.id, { checked }),
      'Could not update the item',
    )
  }

  async function onAdd(e: FormEvent) {
    e.preventDefault()
    const name = draft.trim()
    if (!name) return
    await save(async () => {
      const item = await addShoppingItem(name)
      setItems((prev) => [...prev, item])
      setDraft('')
    }, 'Could not add the item')
  }

  async function remove(id: string) {
    setItems((prev) => prev.filter((i) => i.id !== id))
    await save(() => deleteShoppingItem(id), 'Could not remove the item')
  }

  async function onDragEnd(event: DragEndEvent) {
    const { active, over } = event
    if (over && active.id !== over.id) {
      const oldIndex = items.findIndex((item) => item.id === active.id)
      const newIndex = items.findIndex((item) => item.id === over.id)
      const reordered = arrayMove(items, oldIndex, newIndex)
      setItems(reordered)
      await save(
        () => reorderShoppingItems(reordered.map((item) => item.id)),
        'Could not save the new order',
      )
    }
    endEdit() // matches beginEdit in onDragStart
  }

  async function publixSort() {
    const { sorted, unplaced } = sortByPublixRoute(items)
    setSortNote('')
    setSorting(true)
    setItems(sorted)
    await save(async () => {
      await reorderShoppingItems(sorted.map((item) => item.id))
      setSortNote(
        unplaced.length > 0
          ? `Sorted. At the bottom, not sure where to find: ${unplaced.map((i) => i.name).join(', ')}.`
          : 'Sorted in the order you walk the store.',
      )
    }, 'Could not save the new order')
    setSorting(false)
  }

  async function clearAll() {
    if (!confirm(`Clear all ${items.length} items from the shopping list?`)) return
    setClearing(true)
    await save(async () => {
      await clearShoppingItems()
      setItems([])
    }, 'Could not clear the list')
    setClearing(false)
  }

  return (
    <div className="stack" style={{ paddingTop: 16 }}>
      <div className="shopping-title-row">
        <h1 className="page-title">Shopping list</h1>
        {items.length > 0 ? (
          <button
            type="button"
            className="clear-list"
            disabled={clearing}
            onClick={() => void clearAll()}
          >
            {clearing ? 'Clearing…' : 'Clear all'}
          </button>
        ) : null}
      </div>
      <div className="shopping-title-row">
        <p className="meta">
          {items.length === 0
            ? 'Add items below as you think of them.'
            : `${items.filter((i) => !i.checked).length} remaining · ${items.length} total`}
        </p>
        {items.length > 1 ? (
          <button
            type="button"
            className="btn quiet publix-sort"
            disabled={sorting || clearing}
            onClick={() => void publixSort()}
          >
            {sorting ? 'Sorting…' : 'Publix sort'}
          </button>
        ) : null}
      </div>
      <p className="meta" role="status" hidden={!sortNote || items.length === 0}>
        {sortNote}
      </p>

      {error ? <p className="error">{error}</p> : null}
      {loading ? <p className="muted">Loading…</p> : null}

      {items.length > 0 ? (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragStart={beginEdit}
          onDragCancel={endEdit}
          onDragEnd={onDragEnd}
        >
          <SortableContext
            items={items.map((item) => item.id)}
            strategy={verticalListSortingStrategy}
          >
            <div className="shopping-list">
              {items.map((item) => (
                <SortableShoppingItem
                  key={item.id}
                  item={item}
                  onToggle={(next) => void toggle(next)}
                  onRemove={(id) => void remove(id)}
                />
              ))}
            </div>
          </SortableContext>
        </DndContext>
      ) : null}

      <form className="stack" onSubmit={onAdd}>
        <div className="field">
          <label htmlFor="add-item">Add item</label>
          <input
            id="add-item"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Coffee, paper towels…"
          />
        </div>
        <button type="submit" className="btn secondary" disabled={!draft.trim()}>
          Add to list
        </button>
      </form>
    </div>
  )
}
