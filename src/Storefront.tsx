import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { LipglossScene } from './components/LipglossScene'
import { BagDrawer } from './components/BagDrawer'
import { ProductThumb } from './components/ProductThumb'
import { SHADES, lerpHex, smooth } from './lib/shades'
import { money, roundMoney, useStore } from './lib/store'

/* ------------------------------------------------------------------ */
/*  Reveal-on-scroll wrapper                                           */
/* ------------------------------------------------------------------ */
function Reveal({
  children,
  delay = 0,
  className = '',
}: {
  children: ReactNode
  delay?: number
  className?: string
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true)
          io.disconnect()
        }
      },
      { threshold: 0.18 }
    )
    io.observe(el)
    return () => io.disconnect()
  }, [])

  return (
    <div
      ref={ref}
      className={`reveal ${visible ? 'is-visible' : ''} ${className}`}
      style={{ transitionDelay: `${delay}ms` }}
    >
      {children}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/*  Icons                                                              */
/* ------------------------------------------------------------------ */
const BagIcon = ({ className = '' }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className={className}>
    <path d="M6 8h12l-1 12H7L6 8Z" />
    <path d="M9 8V6a3 3 0 0 1 6 0v2" />
  </svg>
)

const ArrowDown = ({ className = '' }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className={className}>
    <path d="M12 4v16m0 0 6-6m-6 6-6-6" />
  </svg>
)

const CheckIcon = ({ className = '' }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={className}>
    <path d="m5 13 4 4L19 7" />
  </svg>
)

/* ------------------------------------------------------------------ */
/*  Storefront                                                         */
/* ------------------------------------------------------------------ */
export default function Storefront() {
  const { products } = useStore()
  const progressRef = useRef(0)
  const shadeRef = useRef(0)
  const shadeSections = useRef<Array<HTMLElement | null>>([])
  const [progress, setProgress] = useState(0)
  const [activeShade, setActiveShade] = useState(0)
  const [bg, setBg] = useState(SHADES[0].bg)

  const [intro, setIntro] = useState(true)
  const [bagOpen, setBagOpen] = useState(false)
  const [cart, setCart] = useState<Record<number, number>>({})
  const [toast, setToast] = useState<string | null>(null)
  const toastTimer = useRef<number | null>(null)

  const itemCount = Object.values(cart).reduce((sum, qty) => sum + qty, 0)
  const available = products.filter((p) => p.inStock)
  const allAvailable = available.length === products.length
  const hasAll = available.length > 0 && products.every((p, i) => !p.inStock || (cart[i] ?? 0) > 0)
  const setPrice = roundMoney(available.reduce((sum, p) => sum + p.price, 0))
  const lowestPrice = Math.min(...products.map((p) => p.price))
  const priceNote = products.every((p) => p.price === products[0].price)
    ? `${money(products[0].price)} per tube`
    : `From ${money(lowestPrice)} per tube`
  const bundleLabel =
    available.length === 0
      ? 'Currently sold out'
      : hasAll
        ? allAvailable
          ? 'All four in your bag'
          : 'All available in your bag'
        : `${allAvailable ? 'Take all four' : `Take the ${available.length} in stock`} — ${money(setPrice)}`

  /* scroll engine — feeds the 3D scene (ref) + UI (state) */
  useEffect(() => {
    let ticking = false

    /* Scroll position where each shade chapter's copy is centred in the viewport. */
    const anchors = () =>
      shadeSections.current.map((el) => {
        if (!el) return null
        const rect = el.getBoundingClientRect()
        return window.scrollY + rect.top + rect.height / 2 - window.innerHeight / 2
      })

    /* Continuous 0..3 value: whole number when a shade chapter is centred. */
    const chapterProgress = (stops: Array<number | null>) => {
      const points = stops.filter((n): n is number => n !== null)
      if (points.length < 2) return 0
      const y = window.scrollY
      const last = points.length - 1
      if (y <= points[0]) return 0
      if (y >= points[last]) return last
      for (let i = 0; i < last; i++) {
        if (y <= points[i + 1]) {
          const span = points[i + 1] - points[i]
          return i + (span > 0 ? (y - points[i]) / span : 0)
        }
      }
      return last
    }

    const update = () => {
      ticking = false
      const max = document.documentElement.scrollHeight - window.innerHeight
      const p = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0
      progressRef.current = p
      setProgress(p)

      /* Colour timing is tied to the shade sections, so the tube changes shade
         when the matching paragraph is centred rather than by page position. */
      const t = Math.min(3, chapterProgress(anchors()))
      shadeRef.current = t
      setActiveShade(Math.round(t))
      const i = Math.min(Math.floor(t), 2)
      setBg(lerpHex(SHADES[i].bg, SHADES[i + 1].bg, smooth(t - i)))
    }
    const schedule = () => {
      if (!ticking) {
        ticking = true
        requestAnimationFrame(update)
      }
    }
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)
    update()
    return () => {
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
    }
  }, [])

  /* intro curtain */
  useEffect(() => {
    const timer = window.setTimeout(() => setIntro(false), 1600)
    return () => window.clearTimeout(timer)
  }, [])

  /* lock the page while the bag is open */
  useEffect(() => {
    document.body.style.overflow = bagOpen ? 'hidden' : ''
    return () => {
      document.body.style.overflow = ''
    }
  }, [bagOpen])

  useEffect(() => () => {
    if (toastTimer.current) window.clearTimeout(toastTimer.current)
  }, [])

  const notify = useCallback((message: string) => {
    setToast(message)
    if (toastTimer.current) window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(null), 2400)
  }, [])

  const addShade = (index: number, qty = 1) => {
    if (!products[index]?.inStock) return
    setCart((prev) => ({ ...prev, [index]: Math.min(6, (prev[index] ?? 0) + qty) }))
    notify(`${products[index].name} added to your bag`)
  }

  const changeQty = (index: number, delta: number) => {
    setCart((prev) => {
      const next = { ...prev }
      const qty = (next[index] ?? 0) + delta
      if (qty <= 0) delete next[index]
      else next[index] = Math.min(6, qty)
      return next
    })
  }

  const addAll = () => {
    setCart((prev) => ({
      ...prev,
      ...Object.fromEntries(
        products.flatMap((p, i) => (p.inStock ? [[i, Math.max(prev[i] ?? 0, 1)]] : []))
      ),
    }))
    notify('The full collection was added')
  }

  const scrollTo = (id: string) =>
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })

  const shade = products[activeShade]

  return (
    <div className="relative min-h-screen font-sans text-ink" style={{ backgroundColor: bg }}>
      {/* ---------- pure 3D canvas, fixed behind everything ---------- */}
      <div className="pointer-events-none fixed inset-0 z-0">
        <LipglossScene progressRef={progressRef} shadeRef={shadeRef} />
      </div>

      {/* soft vignette + film grain */}
      <div
        className="pointer-events-none fixed inset-0 z-[5]"
        style={{
          background:
            'radial-gradient(ellipse at 50% 42%, transparent 55%, rgba(22,48,60,0.07) 100%)',
        }}
      />
      <div className="grain pointer-events-none fixed inset-0 z-[6] opacity-[0.05]" />

      {/* ---------- scroll progress bar ---------- */}
      <div
        className="fixed left-0 top-0 z-50 h-[3px] bg-ink/70"
        style={{ width: `${progress * 100}%` }}
      />

      {/* ---------- intro curtain ---------- */}
      <div
        className={`fixed inset-0 z-[90] flex flex-col items-center justify-center bg-[#f3ebdd] transition-opacity duration-700 ${
          intro ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
        aria-hidden={!intro}
      >
        <p className="intro-mono font-script text-7xl text-ink md:text-8xl">KR</p>
        <p className="intro-mono mt-6 text-[11px] font-bold uppercase tracking-[0.5em] text-ink/80">
          Kerrie+
        </p>
        <div className="mt-5 h-px w-24 overflow-hidden bg-ink/15">
          <div className="intro-line h-full w-full bg-ink" />
        </div>
      </div>

      {/* ---------- header ---------- */}
      <header className="fixed inset-x-0 top-0 z-40 flex items-center justify-between px-5 py-4 md:px-10 md:py-5">
        <button
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          className="group flex items-baseline gap-3"
          aria-label="Kerrie+, back to top"
        >
          <span className="font-script text-4xl leading-none">KR</span>
          <span className="text-sm font-bold tracking-[0.35em]">KERRIE+</span>
        </button>

        <nav className="hidden items-center gap-9 text-[11px] font-semibold uppercase tracking-[0.25em] md:flex">
          <button onClick={() => scrollTo('shade-0')} className="opacity-70 transition hover:opacity-100">
            Shades
          </button>
          <button onClick={() => scrollTo('finale')} className="opacity-70 transition hover:opacity-100">
            Collection
          </button>
          <button onClick={() => setBagOpen(true)} className="opacity-70 transition hover:opacity-100">
            Bag
          </button>
        </nav>

        <button
          onClick={() => setBagOpen(true)}
          className="relative flex items-center gap-2 rounded-full border border-ink/25 px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.2em] backdrop-blur-sm transition hover:bg-ink hover:text-cream"
          aria-label={`Open shopping bag, ${itemCount} items`}
        >
          <BagIcon className="h-4 w-4" />
          <span className="hidden sm:inline">Bag</span>
          <span
            className={`flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[10px] font-bold transition-colors ${
              itemCount > 0 ? 'bg-ink text-cream group-hover:bg-cream' : 'bg-ink/10 text-ink/50'
            }`}
          >
            {itemCount}
          </span>
        </button>
      </header>

      {/* ---------- shade indicator rail ---------- */}
      <aside className="fixed right-8 top-1/2 z-40 hidden -translate-y-1/2 flex-col items-end gap-5 lg:flex">
        {products.map((s, i) => (
          <button
            key={s.index}
            onClick={() => scrollTo(`shade-${i}`)}
            className="group flex items-center gap-3"
            aria-label={`Go to shade ${s.name}`}
            aria-current={i === activeShade ? 'true' : undefined}
          >
            <span
              className={`whitespace-nowrap text-[10px] font-bold uppercase tracking-[0.25em] transition-all duration-500 ${
                i === activeShade
                  ? 'translate-x-0 opacity-100'
                  : 'translate-x-2 opacity-0 group-hover:translate-x-0 group-hover:opacity-70'
              }`}
            >
              {s.index} {s.name}
            </span>
            <span
              className="block rounded-full border border-ink/20 transition-all duration-500"
              style={{
                width: i === activeShade ? 26 : 12,
                height: 12,
                backgroundColor: s.color,
                opacity: i === activeShade ? 1 : 0.45,
              }}
            />
          </button>
        ))}
      </aside>

      {/* ---------- live shade readout (desktop) ---------- */}
      <div className="fixed bottom-7 left-10 z-40 hidden items-center gap-3 rounded-full border border-ink/10 bg-white/25 py-2 pl-2 pr-5 backdrop-blur-md md:flex">
        <span
          className="h-8 w-8 rounded-full border border-ink/15"
          style={{
            backgroundColor: shade.color,
            backgroundImage: 'radial-gradient(circle at 32% 28%, rgba(255,255,255,.85), transparent 55%)',
          }}
        />
        <div>
          <p className="text-[8px] font-bold uppercase tracking-[0.28em] opacity-50">Currently showing</p>
          <p className="font-serif text-base italic leading-tight">
            {shade.index} — {shade.name}
          </p>
        </div>
      </div>

      {/* ---------- content ---------- */}
      <main className="relative z-10">
        {/* ============ HERO ============ */}
        <section className="flex min-h-screen items-end px-6 pb-24 pt-32 md:items-center md:px-10 md:pb-0">
          <div className="max-w-xl">
            <h1 className="sr-only">KERRIE+ — Lip Gloss</h1>
            <Reveal>
              <p className="text-[11px] font-bold uppercase tracking-[0.4em] opacity-60">
                Kerrie+ · Since 2026
              </p>
            </Reveal>
            <Reveal delay={120}>
              <div className="mt-8 h-px w-28 bg-ink/25" />
            </Reveal>
            <Reveal delay={240}>
              <div className="mt-8 flex flex-wrap items-center gap-6">
                <div className="flex items-center gap-4">
                  <div className="h-14 w-px overflow-hidden bg-ink/20">
                    <div className="animate-scroll-cue h-full w-full bg-ink" />
                  </div>
                  <span className="text-[11px] font-semibold uppercase tracking-[0.3em] opacity-60">
                    Scroll to explore
                  </span>
                  <ArrowDown className="h-4 w-4 animate-bounce opacity-60" />
                </div>
                <button
                  onClick={() => scrollTo('finale')}
                  className="rounded-full border border-ink/30 px-6 py-3 text-[11px] font-bold uppercase tracking-[0.22em] transition hover:bg-ink hover:text-cream"
                >
                  Shop the set{setPrice > 0 ? ` — ${money(setPrice)}` : ''}
                </button>
              </div>
            </Reveal>
          </div>
        </section>

        {/* ============ MARQUEE ============ */}
        <div className="overflow-hidden border-y border-ink/10 bg-white/10 py-4 backdrop-blur-[2px]">
          <div className="animate-marquee flex w-max whitespace-nowrap">
            {[0, 1].map((n) => (
              <span
                key={n}
                className="flex items-center text-[12px] font-semibold uppercase tracking-[0.35em] opacity-60"
              >
                {Array.from({ length: 4 }).map((_, i) => (
                  <span key={i} className="flex items-center">
                    <span className="px-6">Kerrie+</span>
                    <span className="h-1.5 w-1.5 rounded-full bg-ink/40" />
                    <span className="px-6">Since 2026</span>
                    <span className="h-1.5 w-1.5 rounded-full bg-ink/40" />
                    <span className="px-6">Lip gloss</span>
                    <span className="h-1.5 w-1.5 rounded-full bg-ink/40" />
                    <span className="px-6">KR</span>
                    <span className="h-1.5 w-1.5 rounded-full bg-ink/40" />
                  </span>
                ))}
              </span>
            ))}
          </div>
        </div>

        {/* ============ SHADE CHAPTERS ============ */}
        {products.map((s, i) => {
          const inBag = (cart[i] ?? 0) > 0
          return (
            <section
              key={s.index}
              id={`shade-${i}`}
              className="flex min-h-screen items-end px-6 pb-24 pt-32 md:items-center md:px-10 md:pb-0"
            >
              <div
                ref={(el) => {
                  shadeSections.current[i] = el
                }}
                className="relative max-w-xl"
              >
                <span
                  className="text-outline pointer-events-none absolute -top-20 left-0 select-none font-serif text-[8rem] leading-none md:-top-32 md:text-[13rem]"
                  aria-hidden
                >
                  {s.index}
                </span>

                <Reveal className="relative">
                  <p
                    className="text-[11px] font-bold uppercase tracking-[0.4em]"
                    style={{ color: s.deep }}
                  >
                    Shade {s.index} · Lip gloss
                  </p>
                </Reveal>
                <Reveal delay={120} className="relative">
                  <h2 className="mt-5 font-serif text-[clamp(2.8rem,6.5vw,5.5rem)] font-light leading-[0.95]">
                    <em className="font-normal">{s.name}</em>
                  </h2>
                  {s.image && (
                    <img
                      src={s.image}
                      alt={`KERRIE+ lip gloss in ${s.name}`}
                      loading="lazy"
                      decoding="async"
                      className="mt-5 block h-32 w-full max-w-xs object-contain object-left sm:h-40 md:h-[clamp(10rem,23vh,15rem)]"
                    />
                  )}
                </Reveal>
                <Reveal delay={240} className="relative">
                  <p className="mt-6 max-w-md text-base leading-relaxed opacity-75 md:text-lg">
                    {s.description}
                  </p>
                </Reveal>

                <Reveal delay={360} className="relative">
                  <dl className="mt-9 grid max-w-md grid-cols-3 gap-6 border-t border-ink/15 pt-6">
                    <div>
                      <dt className="text-[10px] font-bold uppercase tracking-[0.25em] opacity-50">Product</dt>
                      <dd className="mt-1.5 text-sm font-semibold">Lip gloss</dd>
                    </div>
                    <div>
                      <dt className="text-[10px] font-bold uppercase tracking-[0.25em] opacity-50">Shade</dt>
                      <dd className="mt-1.5 text-sm font-semibold">{s.index}</dd>
                    </div>
                    <div>
                      <dt className="text-[10px] font-bold uppercase tracking-[0.25em] opacity-50">Price</dt>
                      <dd className="mt-1.5 text-sm font-semibold">{money(s.price)}</dd>
                    </div>
                  </dl>
                </Reveal>

                <Reveal delay={480} className="relative">
                  <div className="mt-9 flex flex-wrap items-center gap-4">
                    <button
                      disabled={!s.inStock}
                      onClick={() => addShade(i)}
                      className={`inline-flex items-center gap-3 rounded-full px-7 py-3.5 text-[12px] font-bold uppercase tracking-[0.2em] transition-all duration-300 disabled:cursor-not-allowed disabled:opacity-50 ${
                        inBag
                          ? 'bg-ink text-cream'
                          : 'border border-ink/30 hover:bg-ink hover:text-cream disabled:hover:bg-transparent disabled:hover:text-ink'
                      }`}
                    >
                      {!s.inStock ? (
                        'Sold out'
                      ) : inBag ? (
                        <>
                          <CheckIcon className="h-4 w-4" /> {cart[i]} in bag · add another
                        </>
                      ) : (
                        <>
                          <BagIcon className="h-4 w-4" /> Add to bag — {money(s.price)}
                        </>
                      )}
                    </button>
                    <button
                      onClick={() => setBagOpen(true)}
                      className="text-[11px] font-bold uppercase tracking-[0.2em] underline decoration-ink/30 underline-offset-4 opacity-60 transition hover:opacity-100"
                    >
                      View bag
                    </button>
                  </div>
                </Reveal>
              </div>
            </section>
          )
        })}

        {/* ============ FINALE ============ */}
        <section
          id="finale"
          className="flex min-h-screen flex-col justify-center border-t border-ink/10 px-6 py-28 md:px-10"
        >
          <div className="mx-auto w-full max-w-5xl text-center">
            <Reveal>
              <p className="text-[11px] font-bold uppercase tracking-[0.4em] opacity-60">
                The complete set
              </p>
            </Reveal>
            <Reveal delay={120}>
              <h2 className="mt-5 font-serif text-[clamp(2.8rem,7vw,6rem)] font-light leading-[0.95]">
                Find your <em className="font-normal">shade.</em>
              </h2>
            </Reveal>
            <Reveal delay={240}>
              <p className="mx-auto mt-6 max-w-lg text-base leading-relaxed opacity-75 md:text-lg">
                Four lip gloss colours. Tap a shade to bring the tube back to it.
              </p>
            </Reveal>

            <div className="mt-14 grid grid-cols-2 gap-4 md:grid-cols-4 md:gap-5">
              {products.map((s, i) => {
                const qty = cart[i] ?? 0
                return (
                  <Reveal key={s.index} delay={i * 100}>
                    <div className="group flex h-full flex-col rounded-3xl border border-ink/10 bg-white/40 p-5 text-left backdrop-blur-sm transition-all duration-300 hover:-translate-y-1.5 hover:bg-white/70 hover:shadow-xl hover:shadow-ink/10 md:p-6">
                      <span className="text-[10px] font-bold uppercase tracking-[0.3em] opacity-50">
                        {s.index} · {money(s.price)}
                      </span>
                      <h3 className="mt-1 font-serif text-2xl italic leading-tight">{s.name}</h3>
                      <ProductThumb
                        product={s}
                        className={s.image ? 'my-4 aspect-[4/5] w-full' : 'my-4 h-20 w-14'}
                      />
                      <span className="mt-1 text-[10px] uppercase tracking-[0.16em] opacity-50">
                        Lip gloss
                      </span>

                      <div className="mt-4 flex items-center gap-2">
                        <button
                          disabled={!s.inStock}
                      onClick={() => addShade(i)}
                          className="flex-1 rounded-full border border-ink/25 px-3 py-2 text-[9px] font-bold uppercase tracking-[0.15em] transition hover:bg-ink hover:text-cream disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent disabled:hover:text-ink"
                        >
                          {!s.inStock ? 'Sold out' : qty > 0 ? `Add · ${qty} in bag` : 'Add to bag'}
                        </button>
                        <button
                          onClick={() => scrollTo(`shade-${i}`)}
                          aria-label={`Bring bottle to ${s.name}`}
                          className="flex h-8 w-8 items-center justify-center rounded-full border border-ink/25 transition hover:bg-ink hover:text-cream"
                        >
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="h-3.5 w-3.5">
                            <path d="M20 11a8 8 0 1 0-2.5 6M20 5v6h-6" />
                          </svg>
                        </button>
                      </div>
                    </div>
                  </Reveal>
                )
              })}
            </div>

            <Reveal delay={200}>
              <button
                onClick={addAll}
                disabled={available.length === 0}
                className="mt-12 inline-flex items-center gap-3 rounded-full bg-ink px-9 py-4 text-[12px] font-bold uppercase tracking-[0.2em] text-cream transition-transform duration-300 hover:scale-105 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:scale-100"
              >
                <BagIcon className="h-4 w-4" />
                {bundleLabel}
              </button>
              <p className="mt-3 text-[10px] uppercase tracking-[0.2em] opacity-45">
                {priceNote}
              </p>
            </Reveal>

            <footer className="mt-24 border-t border-ink/10 pt-10">
              <div className="flex flex-col items-center justify-between gap-6 md:flex-row md:items-end">
                <div className="text-center md:text-left">
                  <p className="font-script text-5xl">KR</p>
                  <p className="mt-3 text-[11px] font-bold uppercase tracking-[0.4em]">
                    Kerrie+ · Since 2026
                  </p>
                </div>
                <div className="flex flex-wrap justify-center gap-6 text-[10px] font-semibold uppercase tracking-[0.22em] opacity-55">
                  <button onClick={() => scrollTo('shade-0')} className="transition hover:opacity-100">
                    Shades
                  </button>
                  <button onClick={() => scrollTo('finale')} className="transition hover:opacity-100">
                    Collection
                  </button>
                  <button onClick={() => setBagOpen(true)} className="transition hover:opacity-100">
                    Bag ({itemCount})
                  </button>
                  <button onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })} className="transition hover:opacity-100">
                    Top
                  </button>
                  <a href="#/admin" className="transition hover:opacity-100">
                    Admin
                  </a>
                </div>
              </div>
              <p className="mt-7 text-center text-[11px] opacity-45 md:text-left">
                KR · KERRIE+ · Since 2026 · Concept storefront
              </p>
            </footer>
          </div>
        </section>
      </main>

      {/* ---------- bag drawer ---------- */}
      <BagDrawer
        open={bagOpen}
        cart={cart}
        onClose={() => setBagOpen(false)}
        onQty={changeQty}
        onClear={() => setCart({})}
      />

      {/* ---------- toast ---------- */}
      <div
        className={`pointer-events-none fixed inset-x-0 bottom-6 z-[75] flex justify-center px-6 transition-all duration-300 ${
          toast ? 'translate-y-0 opacity-100' : 'translate-y-3 opacity-0'
        }`}
        role="status"
        aria-live="polite"
      >
        <div className="flex items-center gap-2.5 rounded-full bg-ink px-5 py-3 text-cream shadow-xl shadow-ink/20">
          <CheckIcon className="h-3.5 w-3.5" />
          <span className="text-[10px] font-bold uppercase tracking-[0.2em]">{toast ?? 'Added'}</span>
          {toast && (
            <button
              onClick={() => setBagOpen(true)}
              className="pointer-events-auto ml-2 border-l border-cream/25 pl-3 text-[10px] font-bold uppercase tracking-[0.2em] underline underline-offset-4"
            >
              View bag
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
