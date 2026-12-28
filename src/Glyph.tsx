import type { Project } from './schema'
export function Glyph({
  art,
  r,
  color,
  uid,
  travel = 0,
}: {
  art: Project['art']
  r: number
  color: string
  uid: string
  travel?: number
}) {
  const paint = 'url(#' + uid + 'ball0)'
  const dark = '#292344'
  const line = {
    stroke: color,
    strokeWidth: 2.5,
    strokeLinejoin: 'round' as const,
    strokeLinecap: 'round' as const,
    fill: 'none',
  }
  const wheel = (x: number, y: number, n: number) => (
    <g transform={'translate(' + x + ' ' + y + ')'}>
      <circle r={n} stroke={color} strokeWidth={2.1} fill="#222334" />
      <g
        transform={'rotate(' + ((((travel / r) * 20) / n) * 180) / Math.PI + ')'}
        stroke={color}
        opacity=".6"
      >
        <path d={'M-' + n + ' 0H' + n + ' M0 -' + n + 'V' + n} />
      </g>
      <circle r="2" fill={color} />
    </g>
  )
  return (
    <g transform={'scale(' + r / 20 + ')'}>
      {art === 'football' && (
        <g>
          <circle r={26} fill={color} opacity=".1" />
          <circle r={20} fill={paint} stroke={color} />
          <path
            d="M0 -8L8 -2 5 7H-5L-8 -2Z M-5 -19L0 -14 5 -19 Q0 -21 -5 -19 M-19 -6L-14 -1 -18 5 Q-21 0 -19 -6 M19 -6L14 -1 18 5 Q21 0 19 -6 M-16 12L-9 12 -7 18 Q-12 17 -16 12 M16 12L9 12 7 18 Q12 17 16 12"
            fill={dark}
            opacity=".84"
          />
          <path
            d="M0 -8V-14M8 -2L14 -1M-8 -2L-14 -1M5 7L9 12M-5 7L-9 12"
            stroke={dark}
            fill="none"
            opacity=".68"
          />
        </g>
      )}
      {art === 'bicycle' && (
        <>
          {wheel(-24, 4, 15)}
          {wheel(24, 4, 15)}
          <path
            d="M-24 4 -11 -15 0 4H-24M0 4 15 -15 -11 -15 -15 -22M24 4 11 -23H19M-20 -22H-10"
            {...line}
          />
          <circle r="4" cy="4" stroke={color} fill={dark} />
        </>
      )}
      {art === 'cart' && (
        <>
          <path d="M-29 -15H29L23 9H-23Z" fill={paint} stroke={color} strokeWidth="1.6" />
          <path d="M-33 -15H33M-24 8H24" {...line} />
          {wheel(-15, 13, 6)}
          {wheel(15, 13, 6)}
          <path d="M-12 -10V3M0 -10V3M12 -10V3" stroke={dark} opacity=".42" strokeWidth="2" />
        </>
      )}
      {art === 'crate' && (
        <>
          <rect
            x="-20"
            y="-20"
            width="40"
            height="40"
            rx="4"
            fill={paint}
            stroke={color}
            strokeWidth={1.5}
          />
          <path
            d="M-15 -15H15V15H-15ZM-15 -15L15 15M-15 15L15 -15"
            stroke={dark}
            opacity=".55"
            fill="none"
            strokeWidth="2"
          />
        </>
      )}
      {art === 'bucket' && (
        <>
          <path d="M-19 -9Q0 -41 19 -9" {...line} />
          <path d="M-19 -8L-14 19H14L19 -8Z" stroke={color} strokeWidth={2} fill={paint} />
          <ellipse cy="-8" rx="19" ry="5" fill="#197475" stroke={color} strokeWidth="2" />
          <path d="M-7 -10Q-3 -7 4 -9" stroke="white" fill="none" />
        </>
      )}
      {art === 'swing' && (
        <>
          <path d="M0 -24 -24 10H24L0 -24" {...line} />
          <path d="M-27 7H27Q27 23 0 19Q-27 23 -27 7" fill={paint} stroke={color} />
        </>
      )}
    </g>
  )
}
