import { useRef, useState, type ChangeEvent, type DragEvent } from 'react'
import { isCloudMode, money, updateProduct, useStore, type Product } from '../lib/store'
import { processImage } from '../lib/image'
import { ProductThumb } from '../components/ProductThumb'
import {
  Icon,
  PageHeader,
  Switch,
  btnGhost,
  btnPrimary,
  cardCls,
  inputCls,
  labelCls,
  type Notify,
} from './ui'

interface Draft {
  name: string
  description: string
  price: string
  image: string | null
  inStock: boolean
}

const toDraft = (p: Product): Draft => ({
  name: p.name,
  description: p.description,
  price: String(p.price),
  image: p.image,
  inStock: p.inStock,
})

const sameDraft = (a: Draft, b: Draft) =>
  a.name === b.name &&
  a.description === b.description &&
  a.price === b.price &&
  a.image === b.image &&
  a.inStock === b.inStock

const MAX_DESCRIPTION = 500

function validate(d: Draft) {
  const errors: { name?: string; price?: string; description?: string } = {}
  if (!d.name.trim()) errors.name = 'Give the product a name.'
  const price = Number(d.price)
  if (d.price.trim() === '' || !Number.isFinite(price) || price < 0) {
    errors.price = 'Enter a price of $0 or more.'
  } else if (price > 9999) {
    errors.price = 'The maximum price is $9,999.'
  }
  if (d.description.length > MAX_DESCRIPTION) {
    errors.description = `Keep the description under ${MAX_DESCRIPTION} characters.`
  }
  return errors
}

export default function ProductsPanel({
  selectedId,
  notify,
}: {
  selectedId?: string
  notify: Notify
}) {
  const { products } = useStore()
  const [drafts, setDrafts] = useState<Record<string, Draft>>({})
  const [busy, setBusy] = useState(false)
  const [saving, setSaving] = useState(false)
  const [imageError, setImageError] = useState<string | null>(null)
  const [dragging, setDragging] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  const product = products.find((p) => p.id === selectedId) ?? products[0]
  const stored = toDraft(product)
  const draft = drafts[product.id] ?? stored
  const dirty = !sameDraft(draft, stored)
  const errors = validate(draft)
  const valid = Object.keys(errors).length === 0

  const patchDraft = (patch: Partial<Draft>) =>
    setDrafts((d) => ({ ...d, [product.id]: { ...(d[product.id] ?? toDraft(product)), ...patch } }))

  const discard = () => {
    setDrafts((d) => {
      const next = { ...d }
      delete next[product.id]
      return next
    })
    setImageError(null)
  }

  const handleFile = async (file?: File | null) => {
    if (!file) return
    setBusy(true)
    setImageError(null)
    try {
      const url = await processImage(file)
      patchDraft({ image: url })
    } catch (err) {
      setImageError(err instanceof Error ? err.message : 'That picture could not be used.')
    } finally {
      setBusy(false)
    }
  }

  const onPick = (e: ChangeEvent<HTMLInputElement>) => {
    void handleFile(e.target.files?.[0])
    e.target.value = '' // allow re-picking the same file
  }

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    setDragging(false)
    void handleFile(e.dataTransfer.files?.[0])
  }

  const save = async () => {
    if (!valid || busy || saving) return
    setSaving(true)
    try {
      const res = await updateProduct(product.id, {
        name: draft.name.trim(),
        description: draft.description.trim(),
        price: Number(draft.price),
        image: draft.image,
        inStock: draft.inStock,
      })
      if (res.ok) {
        discard()
        notify(`${draft.name.trim()} saved — live on the storefront`)
      } else {
        notify(res.error ?? 'Could not save changes.', 'error')
      }
    } finally {
      setSaving(false)
    }
  }

  const previewPrice = Number(draft.price)

  return (
    <>
      <PageHeader eyebrow="Catalogue" title={<>Edit <em className="font-normal">products.</em></>} />

      {/* product selector */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-4" role="tablist" aria-label="Products">
        {products.map((p) => {
          const selected = p.id === product.id
          const unsaved = drafts[p.id] && !sameDraft(drafts[p.id], toDraft(p))
          return (
            <a
              key={p.id}
              href={`#/admin/products/${p.id}`}
              role="tab"
              aria-selected={selected}
              className={`relative flex items-center gap-3 rounded-2xl border p-3 transition md:p-4 ${
                selected
                  ? 'border-ink bg-white shadow-md shadow-ink/10'
                  : 'border-ink/10 bg-white/45 hover:border-ink/30 hover:bg-white/70'
              }`}
            >
              <ProductThumb product={p} className="h-16 w-12" />
              <span className="min-w-0">
                <span className="block text-[9px] font-bold uppercase tracking-[0.25em] opacity-45">
                  {p.index}
                </span>
                <span className="block break-words font-serif text-lg italic leading-tight">{p.name}</span>
                <span className="block text-xs font-semibold opacity-70">{money(p.price)}</span>
              </span>
              {unsaved && (
                <span
                  className="absolute right-3 top-3 h-2 w-2 rounded-full bg-[#e5007d]"
                  title="Unsaved changes"
                />
              )}
            </a>
          )
        })}
      </div>

      {/* editor */}
      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,370px)_minmax(0,1fr)] lg:gap-8">
        {/* left: picture + preview */}
        <div className="space-y-6">
          <section className={cardCls}>
            <div className="flex items-center justify-between">
              <h2 className={labelCls}>Product picture</h2>
              {draft.image && (
                <button
                  type="button"
                  onClick={() => patchDraft({ image: null })}
                  className="text-[10px] font-bold uppercase tracking-[0.2em] opacity-55 underline-offset-4 transition hover:text-[#b0005f] hover:underline hover:opacity-100"
                >
                  Remove
                </button>
              )}
            </div>

            <div
              onDragOver={(e) => {
                e.preventDefault()
                setDragging(true)
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={onDrop}
              onClick={() => {
                if (!draft.image && !busy) fileRef.current?.click()
              }}
              className={`relative mt-4 aspect-[4/5] overflow-hidden rounded-xl border-2 border-dashed transition ${
                dragging ? 'border-ink bg-ink/5' : 'border-ink/20 bg-[#f3ebdd]/60'
              } ${draft.image ? '' : 'cursor-pointer hover:border-ink/40'}`}
            >
              {draft.image ? (
                <img
                  src={draft.image}
                  alt={`${draft.name || product.name} product`}
                    className="h-full w-full bg-white object-contain"
                />
              ) : (
                <div className="flex h-full flex-col items-center justify-center gap-3 px-6 text-center">
                  <ProductThumb product={{ image: null, color: product.color, name: product.name }} className="h-24 w-[4.2rem]" />
                  <p className="font-serif text-xl italic">Drop a photo here</p>
                  <p className="text-xs opacity-55">or click to browse your files</p>
                </div>
              )}
              {busy && (
                <div className="absolute inset-0 flex items-center justify-center bg-white/70 backdrop-blur-sm">
                  <p className="text-[11px] font-bold uppercase tracking-[0.2em]">Optimising picture…</p>
                </div>
              )}
              {dragging && (
                <div className="absolute inset-0 flex items-center justify-center bg-ink/80 text-cream">
                  <p className="text-[11px] font-bold uppercase tracking-[0.2em]">Drop to upload</p>
                </div>
              )}
            </div>

            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              onChange={onPick}
              className="sr-only"
              aria-label="Upload product picture"
              tabIndex={-1}
            />
            <button
              type="button"
              disabled={busy}
              onClick={() => fileRef.current?.click()}
              className={`${btnGhost} mt-4 w-full`}
            >
              <Icon name="upload" />
              {draft.image ? 'Replace picture' : 'Upload picture'}
            </button>

            {imageError && (
              <p role="alert" className="mt-3 text-xs font-semibold text-[#b0005f]">
                {imageError}
              </p>
            )}
            <p className="mt-3 text-[11px] leading-relaxed opacity-50">
              Choose a photo of this shade, then select Save changes. The full photo appears
              below its name in the shade section and collection. Photos are saved {isCloudMode() ? 'to the shared Upstash store.' : 'in this browser only.'}
            </p>
          </section>

          <section className={cardCls}>
            <h2 className={labelCls}>Storefront preview</h2>
            <div className="mt-4 max-w-[240px] rounded-3xl border border-ink/10 bg-white/60 p-5 text-left">
              <span className="block text-[10px] font-bold uppercase tracking-[0.3em] opacity-50">
                {product.index} · {money(Number.isFinite(previewPrice) ? previewPrice : 0)}
              </span>
              <h3 className="mt-1 block font-serif text-2xl italic leading-tight">
                {draft.name.trim() || 'Untitled'}
              </h3>
              <ProductThumb
                product={{ image: draft.image, color: product.color, name: draft.name || product.name }}
                className={draft.image ? 'my-4 aspect-[4/5] w-full' : 'my-4 h-20 w-14'}
              />
              <span className="mt-1 block text-[10px] uppercase tracking-[0.16em] opacity-50">Lip gloss</span>
              <span
                className={`mt-4 block rounded-full border px-3 py-2 text-center text-[9px] font-bold uppercase tracking-[0.15em] ${
                  draft.inStock ? 'border-ink/25' : 'border-ink/15 opacity-50'
                }`}
              >
                {draft.inStock ? 'Add to bag' : 'Sold out'}
              </span>
            </div>
          </section>
        </div>

        {/* right: details */}
        <div className="space-y-6">
          <section className={cardCls}>
            <h2 className={labelCls}>Details</h2>

            <div className="mt-5 grid gap-5 md:grid-cols-[1fr_180px]">
              <div>
                <label htmlFor="p-name" className="mb-2 block text-xs font-semibold">
                  Name
                </label>
                <input
                  id="p-name"
                  value={draft.name}
                  maxLength={60}
                  onChange={(e) => patchDraft({ name: e.target.value })}
                  aria-invalid={!!errors.name}
                  className={inputCls}
                />
                {errors.name && <p className="mt-2 text-xs font-semibold text-[#b0005f]">{errors.name}</p>}
              </div>

              <div>
                <label htmlFor="p-price" className="mb-2 block text-xs font-semibold">
                  Price (USD)
                </label>
                <div className="relative">
                  <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-sm opacity-50">
                    $
                  </span>
                  <input
                    id="p-price"
                    type="number"
                    inputMode="decimal"
                    min="0"
                    max="9999"
                    step="0.01"
                    value={draft.price}
                    onChange={(e) => patchDraft({ price: e.target.value })}
                    aria-invalid={!!errors.price}
                    className={`${inputCls} pl-8`}
                  />
                </div>
                {errors.price && <p className="mt-2 text-xs font-semibold text-[#b0005f]">{errors.price}</p>}
              </div>
            </div>

            <div className="mt-5">
              <div className="mb-2 flex items-center justify-between">
                <label htmlFor="p-desc" className="text-xs font-semibold">
                  Description
                </label>
                <span
                  className={`text-[11px] ${
                    draft.description.length > MAX_DESCRIPTION ? 'font-bold text-[#b0005f]' : 'opacity-45'
                  }`}
                >
                  {draft.description.length}/{MAX_DESCRIPTION}
                </span>
              </div>
              <textarea
                id="p-desc"
                rows={5}
                value={draft.description}
                onChange={(e) => patchDraft({ description: e.target.value })}
                aria-invalid={!!errors.description}
                placeholder="Describe this lip gloss…"
                className={`${inputCls} resize-y leading-relaxed`}
              />
              {errors.description && (
                <p className="mt-2 text-xs font-semibold text-[#b0005f]">{errors.description}</p>
              )}
            </div>

            <div className="mt-6 flex items-center justify-between gap-4 rounded-xl border border-ink/10 bg-white/50 px-4 py-4">
              <div>
                <p className="text-sm font-semibold">Available to order</p>
                <p className="mt-0.5 text-xs opacity-55">
                  Turn off to show a “Sold out” button on the storefront.
                </p>
              </div>
              <Switch
                checked={draft.inStock}
                onChange={(v) => patchDraft({ inStock: v })}
                label="Available to order"
              />
            </div>

            <div className="mt-4 flex items-center gap-3 text-xs opacity-60">
              <span
                className="h-5 w-5 rounded-full border border-ink/15"
                style={{
                  backgroundColor: product.color,
                  backgroundImage: 'radial-gradient(circle at 32% 28%, rgba(255,255,255,.85), transparent 55%)',
                }}
              />
              Shade {product.index} gloss colour — shown on the 3D tube as visitors scroll.
            </div>
          </section>

          {/* action bar */}
          <div className="sticky bottom-4 z-20 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-ink/10 bg-[#f7f1e7]/90 px-5 py-4 shadow-lg shadow-ink/10 backdrop-blur-md">
            <p className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.18em]">
              <span className={`h-2 w-2 rounded-full ${dirty ? 'bg-[#e5007d]' : 'bg-emerald-600'}`} />
              {dirty ? 'Unsaved changes' : 'All changes saved'}
            </p>
            <div className="flex items-center gap-3">
              {dirty && (
                <button type="button" onClick={discard} className={btnGhost}>
                  Discard
                </button>
              )}
              <button type="button" onClick={() => void save()} disabled={!dirty || !valid || busy || saving} className={btnPrimary}>
                <Icon name="check" />
                {saving ? 'Saving…' : 'Save changes'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </>
  )
}
