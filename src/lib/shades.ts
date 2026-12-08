export interface Shade {
  index: string
  name: string
  description: string
  color: string // gloss colour inside the tube
  deep: string // UI accent colour
  bg: string // page background tint
}

/** Default price per tube — editable per product from the admin dashboard. */
export const PRICE = 10

export const SHADES: Shade[] = [
  {
    index: '01',
    name: 'Hot Pink / Magenta',
    description: 'Lip gloss in hot pink / magenta.',
    color: '#e5007d',
    deep: '#c00068',
    bg: '#fdeef4',
  },
  {
    index: '02',
    name: 'Coral Pink / Peach',
    description: 'Lip gloss in coral pink / peach.',
    color: '#f4796f',
    deep: '#d95d52',
    bg: '#fff0ed',
  },
  {
    index: '03',
    name: 'Clear',
    description: 'Lip gloss in clear.',
    color: '#f1efe9',
    deep: '#b3a893',
    bg: '#faf8f3',
  },
  {
    index: '04',
    name: 'Chocolate Brown',
    description: 'Lip gloss in chocolate brown.',
    color: '#5b4033',
    deep: '#463025',
    bg: '#f2ebe4',
  },
]

/** Linear interpolation between two hex colours, returns an rgb() string. */
export function lerpHex(a: string, b: string, t: number): string {
  const pa = parseInt(a.slice(1), 16)
  const pb = parseInt(b.slice(1), 16)
  const r = Math.round(((pa >> 16) & 255) + (((pb >> 16) & 255) - ((pa >> 16) & 255)) * t)
  const g = Math.round(((pa >> 8) & 255) + (((pb >> 8) & 255) - ((pa >> 8) & 255)) * t)
  const bl = Math.round((pa & 255) + ((pb & 255) - (pa & 255)) * t)
  return `rgb(${r}, ${g}, ${bl})`
}

/** Smoothstep easing for colour stops. */
export const smooth = (t: number) => t * t * (3 - 2 * t)
