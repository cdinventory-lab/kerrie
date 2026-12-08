import type { Product } from '../lib/store'

/**
 * Shows the real uploaded product picture when there is one, otherwise the
 * small illustrated KR tube in the product's gloss colour.
 * Size it from outside with className (e.g. "h-20 w-14").
 */
export function ProductThumb({
  product,
  className = '',
}: {
  product: Pick<Product, 'image' | 'color' | 'name'>
  className?: string
}) {
  return (
    <span
      className={`relative block shrink-0 overflow-hidden rounded-md border border-ink/10 bg-[#f3ebdd] ${className}`}
      style={{ containerType: 'inline-size' }}
    >
      {product.image ? (
        <img
          src={product.image}
          alt={`KERRIE+ lip gloss in ${product.name}`}
          loading="lazy"
          decoding="async"
          className="absolute inset-0 h-full w-full bg-white object-contain"
        />
      ) : (
        <>
          <span
            className="absolute inset-x-[6%] bottom-[4%] top-[24%] rounded-b-sm"
            style={{
              backgroundColor: product.color,
              backgroundImage:
                'linear-gradient(255deg, rgba(255,255,255,0.55) 0%, rgba(255,255,255,0) 38%)',
            }}
          />
          <span className="absolute inset-x-[6%] top-[2%] h-[24%] rounded-t-sm bg-[#f3ebdd] shadow-sm" />
          <span
            className="absolute inset-0 flex items-center justify-center pt-[10%] font-script text-[#143c4b]"
            style={{ fontSize: '24cqw' }}
          >
            KR
          </span>
        </>
      )}
    </span>
  )
}
