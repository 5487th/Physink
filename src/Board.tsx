import { useId, useState, useMemo, useRef } from 'react'
import { active, edited, replacePart, constrain, type Assembly, type Part, type Point } from './assembly'
import { depth, hasFloor, surface, frozen, shown } from './environment'
import { modeOf, aboveGround } from './assembly'
import { linkPoints, jointPaths, linkBreak } from './cables'
import { keyOf } from './editor'
import { hinged } from './assembly'
import { captions } from './captions'
import { waterInk } from './waterInk'
import { linkLabels } from './connections'
import { frameAt, type Run } from './physics'
import { round } from './schema'
import { useSize } from './ui'
import { useLang } from './language'
import type { Overlay } from './Scene'

const colors = ['#a38aff', '#44cfbf', '#f7b35e', '#6ea1ff', '#ee89ad', '#a2ce71']
export const colorOf = (o: Part, i: number) =>
  o.color ?? (o.fixed ? 'var(--axis)' : colors[i % colors.length])
export function symbol(i: number) {
  return i < 26 ? String.fromCharCode(65 + i) : 'A' + String.fromCharCode(65 + i - 26)
}

type Props = {
  a: Assembly
  run?: Run
  shared?: Run
  time?: number
  overlay?: Overlay
  selection?: string
  select?: (id: string, extend?: boolean) => void
  pickExtra?: (id: string) => void
  highlight?: string[]
  live?: boolean
  grip?: import('./useLive').Grip
  hold?: (holding: boolean) => void
  update?: (a: Assembly) => void
  mini?: boolean
}

export function Board({
  a,
  run,
  shared,
  time = 0,
  overlay,
  selection,
  select,
  pickExtra,
  highlight,
  live = false,
  grip,
  hold,
  update,
  mini = false,
}: Props) {
  const { t } = useLang()
  const { ref, width, height } = useSize()
  const w = Math.max(110, width),
    h = Math.max(86, height)
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '')
  const focus = active(a, selection)
  const frame = run ? frameAt(run, time) : undefined
  const initial = useMemo(
    () =>
      a.parts.map((o) => ({
        ...o,
        angle: (o.angle * Math.PI) / 180,
        speed: Math.hypot(o.vx, o.vy),
        ax: 0,
        ay: 0,
        m: o.mass,
      })),
    [a.parts],
  )
  const points = frame?.b ?? initial
  const start = useRef<{ i: number; x: number; y: number } | null>(null)
  const holding = useRef<{ x: number; y: number; from: Point; scale: number } | undefined>(undefined)
  const [drag, move] = useState<{ i: number; x: number; y: number } | null>(null)
  const preview = !run
  const pathData = useMemo(
    () => run?.frames.filter((_, i) => i % Math.max(3, Math.ceil(run.frames.length / 220)) === 0),
    [run],
  )
  let left = Infinity,
    top = -Infinity,
    right = -Infinity,
    bottom = hasFloor(a) ? surface(a).y : Infinity
  function include(p: Point, sx = 0, sy = sx) {
    left = Math.min(left, p.x - sx)
    right = Math.max(right, p.x + sx)
    top = Math.max(top, p.y + sy)
    bottom = Math.min(bottom, p.y - sy)
  }
  function fit(scene: Assembly, samples: Point[]) {
    scene.parts.forEach((o, i) => {
      const x = o.shape === 'polygon' ? o.width * 0.75 : o.width * 0.5,
        y = o.shape === 'polygon' ? o.height * 0.75 : o.height * 0.5
      if (o.shape === 'disk' || o.shape === 'box') include(o, x, y)
      const b = samples[i]
      if (o.shape === 'polygon' || o.shape === 'track') {
        const angle = (o.angle * Math.PI) / 180,
          spin = 'angle' in b ? Number(b.angle) : angle
        for (const v of o.vertices) {
          for (const [center, r] of [
            [o, angle],
            [b, spin],
          ] as const) {
            include({
              x: center.x + v.x * Math.cos(r) - v.y * Math.sin(r),
              y: center.y + v.y * Math.cos(r) + v.x * Math.sin(r),
            })
          }
        }
      } else {
        const turn = 'angle' in b ? Number(b.angle) : 0
        const ax = o.shape === 'disk' ? x : Math.abs(x * Math.cos(turn)) + Math.abs(y * Math.sin(turn))
        const ay = o.shape === 'disk' ? y : Math.abs(y * Math.cos(turn)) + Math.abs(x * Math.sin(turn))
        include(b, ax, ay)
      }
    })
    for (const l of scene.links) {
      if (!l.a || hinged(l.type)) include(l)
      if (l.type === 'pulley' || l.type === 'rope' || l.type === 'slider') {
        const view = jointPaths(scene, l, scene === a ? frame : undefined, (p) => p)
        for (const p of view.path) include(p)
      }
    }
    if (hasFloor(scene)) {
      const f = surface(scene)
      bottom = Math.min(bottom, f.y)
      if (!f.infinite) include(f, f.width / 2, 0)
    }
    for (const w of [...(scene.waters ?? []), ...(scene.walls?.enabled ? [scene.walls] : [])])
      include({ x: w.x, y: w.y + w.height / 2 }, w.width / 2, w.height / 2)
  }
  fit(a, points)
  // A command can change a drawing's floor or water before any solids exist.
  if (!a.parts.length) {
    const f = surface(a)
    include({ x: f.x, y: f.y + 2 }, Math.min(10, f.width / 2), 3)
  }
  if (shared?.assembly) fit(shared.assembly, frameAt(shared, time).b)
  const padx = mini ? 15 : Math.min(64, w * 0.12),
    pady = mini ? 11 : Math.min(62, h * 0.21)
  const scale = Math.min(
    mini ? 65 : 155,
    (w - padx * 2) / Math.max(3.2, right - left),
    (h - pady * 2) / Math.max(2.3, top - bottom),
  )
  const x = (v: number) => w / 2 + (v - (left + right) / 2) * scale
  const y = (v: number) => h / 2 - (v - (top + bottom) / 2) * scale
  const screen = (p: Point) => ({ x: x(p.x), y: y(p.y) })
  const at = (i: number) => (drag?.i === i ? screen(drag) : screen(points[i]))
  const floor = surface(a),
    floorX = floor.infinite ? 0 : x(floor.x - floor.width / 2),
    floorW = floor.infinite ? w : floor.width * scale
  function extra(id: string, label: string) {
    if (!pickExtra || mini) return {}
    return {
      role: 'button',
      tabIndex: 0,
      'aria-label': label,
      style: { cursor: 'pointer' },
      onClick: () => pickExtra(id),
      onKeyDown: (e: React.KeyboardEvent<SVGGElement>) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          e.stopPropagation()
          pickExtra(id)
        }
      },
    }
  }
  function edit(i: number, p: Point) {
    const o = a.parts[i]
    if (!frozen(a, o))
      update?.(replacePart(a, aboveGround(a, edited(edited(o, 'x', round(p.x, 3)), 'y', round(p.y, 3)))))
  }
  const selected = a.parts[focus],
    origin = selected ? at(focus) : screen(surface(a))
  const canMove = !!update && !mini && (time < 0.00001 || live)
  const onScreen = (p: Point) => p.x > 0 && p.x < w && p.y > 0 && p.y < h
  const axis = !mini && (a.axes || overlay?.['Coordinate axes'])
  const ticks =
    [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500, 1000].find(
      (n) => n * scale > Math.min(56, w * 0.21),
    ) ?? 1000
  const showInfo = !!selected && !mini && (!run || overlay?.Measurements)
  const labels = !mini && a.parts.length < 12
  // Keep the selected body's tag above adjacent bodies, especially at impact.
  const tagX = constrain(origin.x, 54, w - 54)
  const tagTop = origin.y - (selected?.height ?? 0) * scale * 0.5 - 15
  let tagY = tagTop
  if (showInfo) {
    for (let pass = 0; pass < 3; pass++) {
      const old = tagY
      a.parts.forEach((o, i) => {
        if (i === focus || o.fixed) return
        const p = at(i)
        if (Math.abs(p.x - tagX) > o.width * scale * 0.5 + 40) return
        const half = o.height * scale * 0.5
        if (tagY + 5 >= p.y - half && tagY - 12 <= p.y + half) tagY = p.y - half - 11
      })
      if (tagY === old) break
    }
  }
  tagY = constrain(tagY, 16, h - 12)
  const tags = captions(w, h)
  const showTag = showInfo && shown(a, selected) && onScreen(origin) && w > 170
  if (showTag && h > 138 && w > 210) tags.reserve(9, h - 30, ticks * scale + 66, 30)
  if (labels)
    a.parts.forEach((obj, i) => {
      if (!shown(a, obj) || obj.shape === 'track') return
      const p = at(i)
      const sx = constrain(obj.width * scale * 0.5, 10, 23)
      const sy = constrain(obj.height * scale * 0.5, 10, 23)
      tags.reserve(p.x - sx, p.y - sy, sx * 2, sy * 2)
    })
  // Reserve each arrow shaft before placing any captions. The same geometry
  // drives the SVG, so rising bodies cannot overprint their own mass labels.
  type Arrow = { vx: number; vy: number; len: number; color: string; txt: string }
  const arrows = mini
    ? []
    : a.parts.flatMap((body, i) => {
        const included = highlight?.length ? highlight.includes(body.id) : focus === i
        if (!included || body.fixed || !shown(a, body) || !points[i]) return []
        const b = points[i],
          from = at(i)
        if (!onScreen(from)) return []
        const lines: Arrow[] = []
        function add(dx: number, dy: number, color: string, txt: string) {
          const norm = Math.hypot(dx, dy)
          if (norm < 0.001) return
          const len = Math.min(85, Math.min(h, w) * 0.22, 25 + Math.sqrt(norm) * 12),
            vx = (len * dx) / norm,
            vy = (-len * dy) / norm
          lines.push({ vx, vy, len, color, txt })
          for (let k = 1; k <= 8; k++)
            tags.reserve(from.x + (vx * k) / 8 - 5, from.y + (vy * k) / 8 - 5, 10, 10)
        }
        if (preview || overlay?.['Velocity vectors'])
          add(b.vx, b.vy, 'var(--teal)', round(b.speed) + ' m/s')
        if (overlay?.['Acceleration vectors'])
          add(b.ax, b.ay, 'var(--accent)', round(Math.hypot(b.ax, b.ay)) + ' m/s²')
        if (overlay?.['Net force'])
          add(b.m * b.ax, b.m * b.ay, '#f69c50', round(b.m * Math.hypot(b.ax, b.ay)) + ' N')
        if (preview) add(body.fx, body.fy, '#f69c50', round(Math.hypot(body.fx, body.fy)) + ' N')
        const gap =
          overlay?.['Center of mass'] || (labels && Math.min(body.width, body.height) * scale > 20)
            ? 8
            : 0
        return [{ id: body.id, from, lines, gap }]
      })
  const massLabel = showTag
    ? symbol(focus) + ' · ' + (selected.fixed ? t('Fixed', 'ቋሚ') : round(selected.mass) + ' kg')
    : ''
  if (showTag) {
    for (const l of a.links) {
      if (
        l.type !== 'spring' ||
        (l.a !== selected.id && l.b !== selected.id) ||
        !shown(a, l) ||
        linkBreak(l, frame)
      )
        continue
      const [start, end] = linkPoints(a, l, frame).map(screen)
      if (
        start &&
        end &&
        tagY >= Math.min(start.y, end.y) &&
        tagY <= Math.max(start.y, end.y) &&
        Math.abs(end.y - start.y) > 1
      ) {
        const springX = start.x + ((tagY - start.y) * (end.x - start.x)) / (end.y - start.y)
        tags.reserve(springX - 10, tagY - 10, 20, 20)
      }
    }
  }
  const side = massLabel.length * 3.4 + 23
  const sign = origin.x < w / 2 ? -1 : 1
  const tag = showTag
    ? tags.place(massLabel, [
        { x: tagX, y: tagY },
        { x: tagX + sign * side, y: tagY },
        { x: tagX - sign * side, y: tagY },
        { x: tagX, y: tagY - 23 },
      ])
    : undefined
  function vector({ vx, vy, len, color, txt }: Arrow, from: Point, gap: number, index: number) {
    const offset = Math.min(0.4, gap / len)
    const ex = from.x + vx,
      ey = from.y + vy

    const yLabel = ey + (vy > 0 ? 18 : -10)
    const space = txt.length * 3.4 + 10
    const tag = tags.place(txt, [
      { x: ex, y: yLabel },
      { x: ex + space, y: ey + 3 },
      { x: ex - space, y: ey + 3 },
    ])
    return (
      <g pointerEvents="none" key={index}>
        <line
          x1={from.x + offset * vx}
          y1={from.y + offset * vy}
          x2={ex}
          y2={ey}
          stroke={color}
          strokeWidth="2.4"
        />
        <path
          d="M0 0L-10 -4.5 -8 0 -10 4.5Z"
          fill={color}
          transform={
            'translate(' + ex + ' ' + ey + ') rotate(' + (Math.atan2(vy, vx) * 180) / Math.PI + ')'
          }
        />
        {tag && (
          <text
            data-caption="vector"
            x={tag.x}
            y={tag.y}
            textAnchor="middle"
            fontSize="11"
            stroke="var(--canvas)"
            strokeWidth="4"
            paintOrder="stroke"
            fill={color}
          >
            {txt}
          </text>
        )}
      </g>
    )
  }
  return (
    <div ref={ref} className="scene board">
      <svg
        viewBox={'0 0 ' + w + ' ' + h}
        role="group"
        aria-label={t('Rigid-body scene', 'የቁሶች እንቅስቃሴ')}
        style={{ fontFamily: 'var(--mono)', touchAction: canMove ? 'none' : 'auto' }}
      >
        <defs>
          <pattern id={'hatch' + uid} width="8" height="8" patternUnits="userSpaceOnUse">
            <path
              d="M-1 1L1 -1 M0 8L8 0 M7 9L9 7"
              stroke="var(--axis)"
              opacity=".34"
              strokeWidth="1.1"
            />
          </pattern>
          {colors.map((c, i) => (
            <radialGradient id={uid + 'shade' + i} key={i} cx=".32" cy=".24" r=".85">
              <stop offset="0" stopColor="white" stopOpacity=".93" />
              <stop offset=".24" stopColor={c} stopOpacity="1" />
              <stop offset=".62" stopColor={c} />
              <stop offset="1" stopColor={c} stopOpacity=".57" />
            </radialGradient>
          ))}
        </defs>
        {axis && (
          <g stroke="var(--axis)" strokeWidth="1" fill="var(--sub)">
            <path d={'M0 ' + y(0) + 'H' + w + ' M' + x(0) + ' 0V' + h} strokeDasharray="4 4" />
            {Array.from({ length: Math.min(60, Math.ceil(w / (ticks * scale)) + 1) }, (_, i) => {
              const n = Math.ceil((left - padx / scale) / ticks) + i
              return (
                <g key={i}>
                  <path d={'M' + x(n * ticks) + ' ' + (y(0) - 4) + 'v9'} />
                  <text x={x(n * ticks)} y={y(0) + 19} textAnchor="middle" stroke="none" fontSize="10">
                    {round(n * ticks, 1)}
                  </text>
                </g>
              )
            })}
            <text x={x(0) + 7} y="14" stroke="none">
              y
            </text>
            <text x={w - 16} y={y(0) - 7} stroke="none">
              x
            </text>
          </g>
        )}
        {a.walls?.enabled && (
          <rect
            x={x(a.walls.x - a.walls.width / 2)}
            y={y(a.walls.y + a.walls.height)}
            width={a.walls.width * scale}
            height={a.walls.height * scale}
            fill="none"
            stroke="var(--axis)"
            strokeDasharray="10 4"
          />
        )}
        {a.waters
          ?.filter((q) => shown(a, q))
          .map((q) => {
            const width = q.width * scale,
              height = q.height * scale,
              filled = height * q.fill
            const color = q.color ?? '#4ab8dc'
            const fluid = waterInk(q, frame)
            const detail =
              (fluid ? round(fluid.area, 2) + ' m²' : round(q.fill * 100, 0) + '%') +
              ' · ' +
              q.density +
              ' kg/m³'
            const x0 = x(q.x) - width / 2,
              y0 = y(q.y) - height
            const margin = detail.length * 3.4 + 11
            const waterTag =
              !mini &&
              width >= 2 * margin &&
              filled > 32 &&
              tags.place(
                detail,
                [
                  { x: x0 + margin, y: y0 - 8 },
                  { x: x0 + width - margin, y: y0 - 8 },
                  { x: x0 + margin, y: y0 + 17 },
                  { x: x0 + width - margin, y: y0 + 17 },
                ],
                true,
              )
            return (
              <g
                key={q.id}
                data-water={q.id}
                transform={'translate(' + x0 + ',' + y0 + ')'}
                opacity={q.opacity ?? 1}
                {...extra(q.id, q.name + ' · ' + detail)}
              >
                <rect
                  width={width}
                  height={height}
                  stroke={highlight?.includes(q.id) ? 'var(--accent)' : color}
                  strokeDasharray="4 4"
                  strokeWidth={highlight?.includes(q.id) ? 2 : 1}
                  strokeOpacity={highlight?.includes(q.id) ? 1 : 0.5}
                  fill={color}
                  fillOpacity=".025"
                />
                {q.model === 'particles' && q.tank !== false && (
                  <path
                    d={'M0 0V' + height + 'H' + width + 'V0'}
                    stroke={color}
                    strokeWidth={2.4}
                    strokeLinecap="round"
                    fill="none"
                  />
                )}
                {fluid ? (
                  <g transform={'scale(' + scale + ')'} pointerEvents="none">
                    <path
                      d={fluid.surface}
                      fillRule="evenodd"
                      fill={color}
                      fillOpacity={q.dots ? 0.1 : 0.25}
                      stroke={color}
                      strokeOpacity=".85"
                      strokeWidth={1.4 / scale}
                    />
                    {fluid.drops && <path d={fluid.drops} fill={color} opacity={0.75} />}
                  </g>
                ) : (
                  <>
                    <rect
                      width={width}
                      y={height - filled}
                      height={filled}
                      fill={color}
                      fillOpacity=".18"
                    />
                    <line
                      y1={height - filled}
                      y2={height - filled}
                      x2={width}
                      stroke={color}
                      strokeWidth="1.7"
                    />
                    {filled > 15 &&
                      Array.from({ length: Math.min(32, Math.floor(width / 18)) }, (_, i) => {
                        const rx = (i * 35 + time * q.flowX * scale) % width,
                          ry = (i * 15 + time * q.flowY * scale) % filled
                        return (
                          <circle
                            key={i}
                            cx={rx < 0 ? rx + width : rx}
                            cy={height - (ry < 0 ? ry + filled : ry)}
                            r="1.3"
                            fill={color}
                            fillOpacity=".55"
                          />
                        )
                      })}
                  </>
                )}
                {q.model === 'particles' && !!q.emit && (
                  <path
                    d={'M' + (q.spout ?? 0.5) * width + ' -12v14'}
                    stroke={color}
                    strokeWidth={6}
                    strokeLinecap="round"
                  />
                )}
                {q.model === 'particles' && !!q.drain && (
                  <circle
                    cx={(q.outlet ?? 0.5) * width}
                    cy={height}
                    r={5}
                    stroke={color}
                    fill="var(--canvas)"
                  />
                )}
                {waterTag && (
                  <text
                    data-caption="water"
                    x={waterTag.x - x0}
                    y={waterTag.y - y0}
                    textAnchor="middle"
                    stroke="var(--canvas)"
                    strokeWidth="4"
                    paintOrder="stroke"
                    fill="var(--sub)"
                    fontSize="11"
                  >
                    {detail}
                  </text>
                )}
              </g>
            )
          })}
        {hasFloor(a) && shown(a, floor) && (
          <g opacity={floor.opacity ?? 1} {...extra(':ground', floor.name ?? t('Ground', 'መሬት'))}>
            <rect
              x={floorX}
              y={y(floor.y)}
              width={floorW}
              height={mini ? 7 : 11}
              fill={'url(#hatch' + uid + ')'}
            />
            <line
              x1={floorX}
              y1={y(floor.y)}
              x2={floorX + floorW}
              y2={y(floor.y)}
              stroke={highlight?.includes(':ground') ? 'var(--accent)' : (floor.color ?? 'var(--axis)')}
              strokeWidth={highlight?.includes(':ground') ? 3.2 : 1.6}
            />
          </g>
        )}
        {!mini &&
          pathData &&
          a.parts.map((o, i) => {
            if (!shown(a, o) || o.fixed || (i !== focus && a.parts.length > 8)) return null
            const positions = pathData.map((f) => x(f.b[i].x) + ',' + y(f.b[i].y))
            return (
              <g key={o.id} fill="none" stroke={colorOf(o, i)} pointerEvents="none">
                {overlay?.['Predicted path'] && (
                  <polyline
                    points={positions.join(' ')}
                    opacity={i === focus ? 0.53 : 0.28}
                    strokeDasharray="3 5"
                    strokeWidth="1.5"
                  />
                )}
                {overlay?.['Motion trail'] && (
                  <polyline
                    points={positions
                      .filter((_, j) => pathData[j].t <= time && time - pathData[j].t < 2)
                      .join(' ')}
                    opacity=".68"
                    strokeWidth="2.1"
                  />
                )}
              </g>
            )
          })}
        {a.links
          .filter((l) => shown(a, l) && (!hinged(l.type) || l.type === 'slider'))
          .map((l) => {
            const { start, end, cut, lines, points } = jointPaths(a, l, frame, screen)
            const tint = highlight?.includes(l.id)
              ? 'var(--accent)'
              : cut
                ? '#ff946e'
                : (l.color ?? (l.type === 'spring' ? 'var(--teal)' : 'var(--sub)'))
            return (
              <g
                key={l.id}
                data-link={l.id}
                data-type={l.type}
                data-cut={cut || undefined}
                stroke={tint}
                opacity={l.opacity ?? 1}
                fill="none"
                strokeWidth={highlight?.includes(l.id) ? 3.5 : 2}
                {...extra(keyOf(l), l.name ?? linkLabels(t)[l.type])}
              >
                {lines.map((line, k) => {
                  const geometry = line.map((v) => v.x + ',' + v.y).join(' ')
                  return (
                    <g key={k}>
                      <polyline points={geometry} stroke="transparent" strokeWidth="18" />
                      <polyline
                        points={geometry}
                        strokeWidth={l.type === 'rod' ? 3 : l.type === 'slider' ? 5 : 2}
                        strokeLinejoin="round"
                        strokeLinecap="round"
                        strokeDasharray={l.type === 'distance' ? '6 4' : undefined}
                      />
                    </g>
                  )
                })}
                {l.type === 'pulley' &&
                  points.slice(1, 3).map((p, i) => (
                    <g key={i}>
                      <circle cx={p.x} cy={p.y} r={9} fill="var(--canvas)" />
                      <circle cx={p.x} cy={p.y} r={2.5} fill={tint} />
                    </g>
                  ))}
                {l.type === 'slider' && (
                  <rect x={end.x - 6} y={end.y - 6} width={12} height={12} rx={2} fill="var(--teal)" />
                )}
                {!l.a && <circle cx={start.x} cy={start.y} r={4.5} fill="var(--canvas)" />}
                {cut > 0 &&
                  lines.map((line, k) => (
                    <circle
                      key={k}
                      cx={line[k ? 0 : line.length - 1].x}
                      cy={line[k ? 0 : line.length - 1].y}
                      r={3}
                      fill="#ff946e"
                    />
                  ))}
              </g>
            )
          })}

        {a.parts
          .map((o, i) => ({ o, i }))
          .filter(({ o }) => shown(a, o))
          .sort((u, v) => depth(a, u.o) - depth(a, v.o) || Number(v.o.fixed) - Number(u.o.fixed))
          .map(({ o, i }) => {
            const p = at(i),
              b = points[i],
              c = colorOf(o, i),
              sx = (o.width * scale) / 2,
              sy = (o.height * scale) / 2
            const focusBody = highlight?.length
              ? highlight.includes(o.id)
              : focus === i && !mini && !!select
            const v = o.vertices.map((q) => q.x * scale + ',' + -q.y * scale).join(' ')
            const style = {
              stroke: c,
              strokeWidth: mini ? 1.3 : 1.85,
              fill: o.fixed ? 'url(#hatch' + uid + ')' : c,
              fillOpacity: o.fixed ? 1 : 0.4,
            }
            const hit = canMove && !frozen(a, o) ? 'grab' : select ? 'pointer' : 'default'
            return (
              <g
                key={o.id}
                data-body={o.id}
                data-highlight={focusBody || undefined}
                data-fixed={o.fixed}
                data-mode={modeOf(o)}
                opacity={o.opacity ?? 1}
                strokeDasharray={modeOf(o) === 'sensor' ? '5 4' : undefined}
                transform={'translate(' + p.x + ' ' + p.y + ')'}
                style={{ cursor: hit }}
                role={select ? 'button' : undefined}
                aria-label={select ? o.name : undefined}
                aria-pressed={select && i === focus}
                tabIndex={select ? 0 : undefined}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    e.stopPropagation()
                    select?.(o.id)
                  }
                  if (!canMove || frozen(a, o) || !e.key.startsWith('Arrow')) return
                  e.preventDefault()
                  select?.(o.id)
                  const step = e.shiftKey ? 0.5 : 0.05
                  edit(i, {
                    x: b.x + (e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0),
                    y: b.y + (e.key === 'ArrowDown' ? -step : e.key === 'ArrowUp' ? step : 0),
                  })
                }}
                onPointerDown={(e) => {
                  select?.(o.id, e.shiftKey)
                  if (!canMove || frozen(a, o) || e.button !== 0) return
                  if (grip) {
                    const rect = e.currentTarget.ownerSVGElement!.getBoundingClientRect()
                    const from = {
                      x: (e.clientX - rect.left - x(0)) / scale,
                      y: (y(0) - e.clientY + rect.top) / scale,
                    }
                    if (grip.grab(o.id, from)) {
                      e.currentTarget.setPointerCapture(e.pointerId)
                      holding.current = { x: e.clientX, y: e.clientY, from, scale }
                    }
                    return
                  }
                  hold?.(true)
                  e.currentTarget.setPointerCapture(e.pointerId)
                  start.current = { i, x: e.clientX, y: e.clientY }
                }}
                onPointerMove={(e) => {
                  const h = holding.current
                  if (grip && h && e.currentTarget.hasPointerCapture(e.pointerId)) {
                    grip.aim({
                      x: h.from.x + (e.clientX - h.x) / h.scale,
                      y: h.from.y - (e.clientY - h.y) / h.scale,
                    })
                    return
                  }
                  if (
                    !start.current ||
                    start.current.i !== i ||
                    !e.currentTarget.hasPointerCapture(e.pointerId)
                  )
                    return
                  const dx = e.clientX - start.current.x,
                    dy = e.clientY - start.current.y
                  if (Math.hypot(dx, dy) > 2) move({ i, x: b.x + dx / scale, y: b.y - dy / scale })
                }}
                onPointerUp={() => {
                  if (holding.current) {
                    grip?.release()
                    holding.current = undefined
                  }
                  if (drag?.i === i) edit(i, drag)
                  hold?.(false)
                  move(null)
                  start.current = null
                }}
                onPointerCancel={() => {
                  if (holding.current) {
                    grip?.release()
                    holding.current = undefined
                  }
                  hold?.(false)
                  move(null)
                  start.current = null
                }}
              >
                <title>{o.name + ' · ' + (o.fixed ? t('Fixed', 'ቋሚ') : round(o.mass) + ' kg')}</title>
                <g transform={'rotate(' + (-b.angle * 180) / Math.PI + ')'}>
                  {o.shape === 'disk' ? (
                    <>
                      <circle
                        r={sx}
                        fill={
                          o.color ??
                          (o.fixed ? style.fill : 'url(#' + uid + 'shade' + (i % colors.length) + ')')
                        }
                        stroke={c}
                        strokeWidth={1.5}
                      />
                      <line
                        x1={sx * 0.57}
                        x2={sx * 0.92}
                        stroke="var(--canvas)"
                        strokeWidth={Math.min(3, sx * 0.11)}
                        opacity=".65"
                      />
                      {focusBody && (
                        <circle r={sx + 5} fill="none" stroke={c} strokeDasharray="3 4" opacity=".8" />
                      )}
                    </>
                  ) : o.shape === 'box' ? (
                    <>
                      <rect
                        {...style}
                        x={-sx}
                        y={-sy}
                        width={2 * sx}
                        height={2 * sy}
                        rx={Math.min(4, sx / 4, sy / 4)}
                      />
                      {focusBody && (
                        <rect
                          x={-sx - 4}
                          y={-sy - 4}
                          width={2 * sx + 8}
                          height={2 * sy + 8}
                          rx="6"
                          fill="none"
                          stroke={c}
                          strokeDasharray="4 4"
                        />
                      )}
                    </>
                  ) : o.shape === 'track' ? (
                    <>
                      <polyline points={v} stroke="transparent" strokeWidth="16" fill="none" />
                      <polyline
                        points={v}
                        stroke={focusBody ? 'var(--accent)' : c}
                        strokeWidth="4"
                        strokeLinejoin="round"
                        strokeLinecap="round"
                        fill="none"
                      />
                    </>
                  ) : (
                    <polygon
                      {...style}
                      points={v}
                      strokeLinejoin="round"
                      stroke={focusBody ? 'var(--accent)' : c}
                    />
                  )}
                </g>
                {labels && Math.min(sx, sy) > 10 && o.shape !== 'track' && (
                  <text
                    x="0"
                    y="4"
                    textAnchor="middle"
                    fill={o.shape === 'disk' && !o.fixed ? '#171828' : 'var(--ink)'}
                    fontWeight="700"
                    fontSize="12"
                  >
                    {symbol(i)}
                  </text>
                )}
                {overlay?.['Center of mass'] && !o.fixed && (
                  <g stroke="var(--ink)">
                    <circle r="6.5" fill="var(--canvas)" />
                    <path d="M-10 0H10M0 -10V10" />
                  </g>
                )}
              </g>
            )
          })}
        {a.links
          .filter((l) => shown(a, l) && hinged(l.type) && l.type !== 'slider')
          .map((l) => {
            const p = screen(linkPoints(a, l, frame)[0])
            return (
              <g
                key={l.id}
                data-link={l.id}
                transform={'translate(' + p.x + ',' + p.y + ')'}
                opacity={l.opacity ?? 1}
                data-type={l.type}
                data-cut={linkBreak(l, frame) || undefined}
                {...extra(l.inkId ?? l.id, l.name ?? linkLabels(t)[l.type])}
              >
                <circle
                  r={l.type === 'pin' ? 6 : 11}
                  fill="var(--canvas)"
                  stroke={
                    highlight?.includes(l.id)
                      ? 'var(--accent)'
                      : linkBreak(l, frame)
                        ? '#ff946e'
                        : (l.color ?? 'var(--sub)')
                  }
                  strokeWidth={highlight?.includes(l.id) ? 3 : 2}
                />
                {l.type === 'weld' ? (
                  <path d="M-4 -4L4 4 M-4 4L4 -4" fill="none" stroke="var(--teal)" strokeWidth={2.5} />
                ) : l.type === 'motor' ? (
                  <path
                    d="M-5 1a5.4 5.4 0 1 0 3-6M-1-8l-3 4 4 2"
                    fill="none"
                    strokeWidth={1.8}
                    stroke="var(--teal)"
                  />
                ) : l.type === 'torsion' ? (
                  <path
                    d="M0 0a2 2 0 1 1 0 4a4 4 0 1 1 0-8a6 6 0 1 1 0 12"
                    stroke="var(--teal)"
                    fill="none"
                    strokeWidth="2"
                  />
                ) : (
                  <circle r="2" fill="var(--teal)" />
                )}
              </g>
            )
          })}
        {showTag && (
          <g pointerEvents="none">
            {tag && (
              <>
                {(tagTop - tag.y > 10 || Math.abs(tag.x - origin.x) > 26) && (
                  <path
                    d={'M' + tag.x + ' ' + (tag.y + 7) + ' L' + origin.x + ' ' + (tagTop + 8)}
                    stroke={colorOf(selected, focus)}
                    strokeWidth="1"
                    opacity=".65"
                    strokeDasharray="2 3"
                  />
                )}
                <text
                  data-caption="mass"
                  x={tag.x}
                  y={tag.y}
                  fill="var(--sub)"
                  fontSize="11"
                  textAnchor="middle"
                  stroke="var(--canvas)"
                  strokeWidth="5"
                  paintOrder="stroke"
                >
                  {massLabel}
                </text>
              </>
            )}
            {h > 138 && w > 210 && (
              <g transform={'translate(17 ' + (h - 16) + ')'}>
                <path
                  d={'M0 -5V0H' + ticks * scale + 'v-5'}
                  stroke="var(--axis)"
                  strokeWidth="1.5"
                  fill="none"
                />
                <text x={ticks * scale + 7} y="3" fill="var(--muted)" fontSize="10">
                  {ticks} m
                </text>
              </g>
            )}
          </g>
        )}
        {arrows.map(({ id, from, lines, gap }) => (
          <g key={id} data-vectors={id}>
            {lines.map((v, i) => vector(v, from, gap, i))}
          </g>
        ))}
      </svg>
    </div>
  )
}
