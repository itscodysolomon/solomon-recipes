import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { deleteRecipe, getRecipe, updateRecipe } from '../lib/api'
import { recipePhotoUrl } from '../lib/recipePhotos'
import { scaleIngredients } from '../lib/scale'
import { countSectionItems } from '../lib/sections'
import type { Recipe } from '../lib/types'

export function RecipePage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [recipe, setRecipe] = useState<Recipe | null>(null)
  const [servings, setServings] = useState(4)
  const [checked, setChecked] = useState<Record<string, boolean>>({})
  const [error, setError] = useState('')

  useEffect(() => {
    if (!id) return
    void getRecipe(id)
      .then((r) => {
        setRecipe(r)
        setServings(r?.servings || 4)
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load'))
  }, [id])

  const scaled = useMemo(() => {
    if (!recipe) return []
    const base = recipe.servings || 4
    return recipe.ingredients.map((section) => ({
      ...section,
      items: scaleIngredients(section.items, base, servings),
    }))
  }, [recipe, servings])

  if (error) return <p className="error pad">{error}</p>
  if (!recipe) return <p className="muted pad">Loading…</p>

  const hasIngredients = countSectionItems(recipe.ingredients) > 0
  const hasSteps = countSectionItems(recipe.steps) > 0
  const photo = recipePhotoUrl(recipe.photo_path)

  // Steps keep counting across sections so "step 5" means the same thing everywhere.
  let stepsSoFar = 0
  const stepOffsets = recipe.steps.map((section) => {
    const offset = stepsSoFar
    stepsSoFar += section.items.length
    return offset
  })

  async function remove() {
    if (!confirm(`Delete “${recipe!.title}”?`)) return
    await deleteRecipe(recipe!.id)
    navigate('/')
  }

  async function toggleFavorite() {
    const next = await updateRecipe(recipe!.id, { favorite: !recipe!.favorite })
    setRecipe(next)
  }

  return (
    <div className="stack" style={{ paddingTop: 16 }}>
      <Link to="/" className="meta no-print">
        ← Recipes
      </Link>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'start' }}>
        <h1 className="page-title">{recipe.title}</h1>
        <button type="button" className="heart no-print" onClick={() => void toggleFavorite()}>
          {recipe.favorite ? '♥' : '♡'}
        </button>
      </div>
      {photo ? <img className="recipe-photo" src={photo} alt={recipe.title} /> : null}
      <p className="meta">
        {[
          recipe.cook_time_minutes ? `${recipe.cook_time_minutes} min` : null,
          recipe.times_cooked > 0 ? `made ${recipe.times_cooked}×` : null,
          recipe.last_cooked_at
            ? `last cooked ${new Date(recipe.last_cooked_at).toLocaleDateString()}`
            : null,
        ]
          .filter(Boolean)
          .join(' · ') || 'Recipe'}
      </p>
      {recipe.tags.length > 0 ? (
        <div className="chip-row">
          {recipe.tags.map((t) => (
            <span key={t} className={`chip ${['Dairy-free', 'Paleo', 'Healthy'].includes(t) ? 'diet' : ''}`}>
              {t}
            </span>
          ))}
        </div>
      ) : null}

      {hasIngredients ? (
        <>
          <div className="scaler no-print">
            <button type="button" onClick={() => setServings((s) => Math.max(1, s - 1))}>
              −
            </button>
            <div className="count">{servings} servings</div>
            <button type="button" onClick={() => setServings((s) => s + 1)}>
              +
            </button>
          </div>
          <div className="label">Ingredients</div>
          {scaled.map((section, s) => (
            <div key={section.title ?? `section-${s}`} className="recipe-section">
              {section.title ? <h2 className="section-label">{section.title}</h2> : null}
              <div className="check-list">
                {section.items.map((ing, i) => {
                  const key = `${s}-${i}`
                  return (
                    <label key={`${ing.text}-${key}`} className={`check-row ${checked[key] ? 'done' : ''}`}>
                      <input
                        type="checkbox"
                        checked={Boolean(checked[key])}
                        onChange={() => setChecked((c) => ({ ...c, [key]: !c[key] }))}
                      />
                      <span>{ing.text}</span>
                    </label>
                  )
                })}
              </div>
            </div>
          ))}
        </>
      ) : (
        <div className="note-card" style={{ background: '#fff', border: '1px dashed rgba(46,38,32,0.25)' }}>
          <div className="label">No ingredients yet</div>
          <p>Add a few to pull this into the shopping list — or don&apos;t.</p>
        </div>
      )}

      {recipe.notes ? (
        <div className="note-card">
          <div className="label">{hasIngredients || hasSteps ? 'Our notes' : 'How we make it'}</div>
          <p>{recipe.notes}</p>
        </div>
      ) : null}

      {hasSteps ? (
        <>
          <div className="label">Steps</div>
          {recipe.steps.map((section, s) => (
            <div key={section.title ?? `section-${s}`} className="recipe-section">
              {section.title ? <h2 className="section-label">{section.title}</h2> : null}
              <ol className="step-list" start={stepOffsets[s] + 1}>
                {section.items.map((step, i) => (
                  <li key={i}>{step}</li>
                ))}
              </ol>
            </div>
          ))}
        </>
      ) : null}

      <div className="btn-row no-print">
        <Link className="btn primary" to={`/add?edit=${recipe.id}`}>
          Edit recipe
        </Link>
      </div>

      <div className="btn-row no-print">
        <button type="button" className="btn quiet" onClick={() => window.print()}>
          Print
        </button>
        <button type="button" className="btn quiet" onClick={() => void remove()}>
          Delete
        </button>
      </div>
    </div>
  )
}
