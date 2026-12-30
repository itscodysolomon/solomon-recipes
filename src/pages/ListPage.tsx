import { Fragment, useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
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
  addShoppingItemBelow,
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
  selected,
  onToggle,
  onSelect,
  onRemove,
}: {
  item: ShoppingItem
  selected: boolean
  onToggle: (item: ShoppingItem) => void
  onSelect: (id: string) => void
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
        aria-label={`Check off ${item.name}`}
      />
      <button
        type="button"
        className="shopping-name"
        aria-expanded={selected}
        onClick={() => onSelect(item.id)}
      >
        {item.name}
        {item.source_note ? <span className="shopping-source">{item.source_note}</span> : null}
      </button>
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

function InsertItemForm({
  aboveName,
  value,
  saving,
  onChange,
  onSubmit,
  onCancel,
}: {
  aboveName: string
  value: string
  saving: boolean
  onChange: (value: string) => void
  onSubmit: (e: FormEvent) => void
  onCancel: () => void
}) {
  return (
    <form className="insert-row" onSubmit={onSubmit}>
      <input
        autoFocus
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') onCancel()
        }}
        enterKeyHint="done"
        placeholder="New item"
        aria-label={`New item below ${aboveName}`}
      />
      <button type="submit" className="insert-save" disabled={saving || !value.trim()}>
        {saving ? 'Adding…' : 'Add'}
      </button>
      <button
        type="button"
        className="remove-item"
        onClick={onCancel}
        aria-label="Cancel new item"
      >
        ×
      </button>
    </form>
  )
}

export function ListPage() {
  const [items, setItems] = useState<ShoppingItem[]>([])
  const [draft, setDraft] = useState('')
  // Tapping an item selects it and shows a plus below; the plus opens the input.
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [insertOpen, setInsertOpen] = useState(false)
  const [insertDraft, setInsertDraft] = useState('')
  const [inserting, setInserting] = useState(false)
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

  function closeInsert() {
    setSelectedId(null)
    setInsertOpen(false)
    setInsertDraft('')
  }

  function selectItem(id: string) {
    if (inserting) return
    if (insertOpen && insertDraft.trim()) {
      setSelectedId(id) // move the open input, so typed text is never lost
    } else if (id === selectedId) {
      closeInsert()
    } else {
      setSelectedId(id)
      setInsertOpen(false)
    }
  }

  async function onInsert(e: FormEvent) {
    e.preventDefault()
    const name = insertDraft.trim()
    const aboveId = selectedId
    if (!name || !aboveId || inserting) return
    setInserting(true)
    await save(async () => {
      const item = await addShoppingItemBelow(name, aboveId)
      setItems((prev) => {
        const index = prev.findIndex((i) => i.id === aboveId)
        if (index < 0) return [...prev, item]
        return [...prev.slice(0, index + 1), item, ...prev.slice(index + 1)]
      })
      closeInsert()
    }, 'Could not add the item')
    setInserting(false)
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
      closeInsert()
    }, 'Could not clear the list')
    setClearing(false)
  }

  const selectedItem = items.find((item) => item.id === selectedId)
  const insertForm = insertOpen ? (
    <InsertItemForm
      key={selectedId}
      aboveName={selectedItem?.name ?? 'the list'}
      value={insertDraft}
      saving={inserting}
      onChange={setInsertDraft}
      onSubmit={(e) => void onInsert(e)}
      onCancel={closeInsert}
    />
  ) : null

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
                <Fragment key={item.id}>
                  <SortableShoppingItem
                    item={item}
                    selected={item.id === selectedId}
                    onToggle={(next) => void toggle(next)}
                    onSelect={selectItem}
                    onRemove={(id) => void remove(id)}
                  />
                  {item.id === selectedId
                    ? (insertForm ?? (
                        <button
                          type="button"
                          className="insert-below"
                          onClick={() => setInsertOpen(true)}
                          aria-label={`Add an item below ${item.name}`}
                        >
                          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
                            <path d="M8 2v12M2 8h12" />
                          </svg>
                        </button>
                      ))
                    : null}
                </Fragment>
              ))}
              {/* The item above was removed, maybe on another phone: keep the text. */}
              {selectedItem ? null : insertForm}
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
