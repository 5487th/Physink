import { useState } from 'react'
import { Arrow, Circle, Group, Line, Rect, Text, Shape } from 'react-konva'
import { waterInk } from './waterInk'
import { constrain, limit, type Point } from './assembly'
import { jointPaths } from './cables'
import { hinged } from './assembly'
import { movedAnchor } from './connections'
import { GROUND, keyOf, waterPatch } from './editor'
import { depth, shown, hasFloor, surface, toPaper, toWorld } from './environment'
import { round } from './schema'
import type { Frame } from './physics'
import type { Editor } from './useEditor'
import type { Overlay } from './Scene'
import { useLang } from './language'

type PaperProps = {
  editor: Editor
  view: { x: number; y: number; z: number }
  width: number
  height: number
  dark: boolean
  interactive: boolean
  frame?: Frame
}

export function PaperWorld({ editor: e, view, width, height, dark, interactive, frame }: PaperProps) {
  const { t } = useLang()
  const s = e.sheet,
    ground = surface(s),
    scale = s.pixelsPerMeter,
    z = view.z
  const a = e.a,
    origin = s.origin ?? { x: 0, y: 0 }
  const left = -view.x / z,
    right = (width - view.x) / z,
    top = -view.y / z,
    bottom = (height - view.y) / z
  const anchor = toPaper(s, ground),
    gStart = ground.infinite ? left : anchor.x - (ground.width * scale) / 2,
    gEnd = ground.infinite ? right : anchor.x + (ground.width * scale) / 2
  const start = Math.max(left, gStart),
    end = Math.min(right, gEnd)
  const selected = e.id === GROUND
  const [stretch, showSize] = useState<{ start: number; end: number }>()
  const ends = ground.infinite ? [left + Math.min(width * 0.24, 94) / z, right - 42 / z] : [gStart, gEnd]
  const resizable = selected && interactive && !e.locked(GROUND) && width > 190
  const inactive = dark ? '#8291ad' : '#5a6982',
    axis = selected ? (dark ? '#bbaaff' : '#6444de') : (ground.color ?? inactive)
  const text = {
    fontFamily: 'JetBrains Mono, Noto Sans Ethiopic Variable, sans-serif',
    fontSize: 11 / z,
    fill: inactive,
  }
  const step =
    [0.1, 0.25, 0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500, 1000].find((k) => scale * k * z >= 48) ?? 1000
  const ticks = (low: number, high: number, start: number) =>
    Array.from(
      { length: Math.min(130, Math.ceil((high - low) / scale / step) + 1) },
      (_, i) => (Math.ceil((low - start) / scale / step) + i) * step,
    )
  return (
    <>
      {s.axes && (
        <Group listening={false} opacity={0.78}>
          <Arrow
            points={[left, origin.y, right - 8 / z, origin.y]}
            stroke={inactive}
            fill={inactive}
            pointerLength={7 / z}
            pointerWidth={6 / z}
            dash={[4 / z, 5 / z]}
            strokeWidth={1 / z}
          />
          <Arrow
            points={[origin.x, bottom, origin.x, top + 8 / z]}
            stroke={inactive}
            fill={inactive}
            pointerLength={7 / z}
            pointerWidth={6 / z}
            dash={[4 / z, 5 / z]}
            strokeWidth={1 / z}
          />
          <Text {...text} x={right - 48 / z} y={origin.y - 18 / z} text="x (m)" />
          <Text {...text} x={origin.x + 8 / z} y={top + 10 / z} text="y (m)" />
        </Group>
      )}
      {s.ruler && (
        <Group listening={false}>
          {ticks(left, right, origin.x).map((v) => (
            <Group key={v} x={origin.x + v * scale} y={top}>
              <Line points={[0, 0, 0, 7 / z]} stroke={inactive} strokeWidth={1 / z} />
              <Text
                {...text}
                x={-20 / z}
                y={10 / z}
                width={40 / z}
                align="center"
                text={round(v) + ' m'}
              />
            </Group>
          ))}
          {ticks(top, bottom, origin.y).map((v) => (
            <Group key={v} x={right} y={origin.y + v * scale}>
              <Line points={[0, 0, -6 / z, 0]} stroke={inactive} strokeWidth={1 / z} />
              <Text
                {...text}
                x={-55 / z}
                y={-5 / z}
                width={45 / z}
                align="right"
                text={round(-v) + ' m'}
              />
            </Group>
          ))}
        </Group>
      )}
      {s.gravityArrow && height > 230 && width > 310 && (
        <Group listening={false} x={left + 114 / z} y={top + (s.ruler ? 52 : 32) / z}>
          <Arrow
            points={[0, -8 / z, 0, 16 / z]}
            stroke={inactive}
            fill={inactive}
            strokeWidth={1.5 / z}
            pointerLength={6 / z}
            pointerWidth={5 / z}
            opacity={e.p.p.g ? 0.92 : 0.28}
          />
          <Text
            {...text}
            x={-48 / z}
            width={96 / z}
            align="center"
            y={24 / z}
            text={'g ' + round(e.p.p.g) + ' m/s²'}
          />
        </Group>
      )}
      {s.walls?.enabled && (
        <Rect
          listening={false}
          x={toPaper(s, s.walls).x - (s.walls.width * scale) / 2}
          y={toPaper(s, s.walls).y - s.walls.height * scale}
          width={s.walls.width * scale}
          height={s.walls.height * scale}
          stroke={inactive}
          strokeWidth={2 / z}
          dash={[10 / z, 5 / z]}
        />
      )}
      {[...(s.waters ?? [])]
        .filter((w) => shown(s, w))
        .sort((a, b) => depth(s, a) - depth(s, b))
        .map((w) => {
          const pos = toPaper(s, w),
            x = pos.x - w.width * scale,
            y = pos.y - w.height * scale
          const dx = w.width * scale,
            dy = w.height * scale,
            h = dy * w.fill,
            begin = x + dx / 2
          const ink = w.color ?? (dark ? '#58cdef' : '#147da8')
          const active = e.ids.includes(w.id),
            can = interactive && !e.locked(w.id)
          const tick = frame?.t ?? 0
          const fluid = waterInk(w, frame)
          return (
            <Group
              key={w.id}
              id={w.id}
              name="environment"
              x={begin}
              y={y}
              opacity={w.opacity ?? 1}
              listening={interactive}
              draggable={can}
              onDragEnd={(ev) => {
                if (ev.target !== ev.currentTarget) return
                const moved = toWorld(s, { x: ev.target.x() + dx / 2, y: ev.target.y() + dy })
                e.world(waterPatch(s, w.id, { x: limit('x', moved.x), y: limit('y', moved.y) }))
              }}
            >
              <Rect
                x={0}
                y={0}
                width={dx}
                height={dy}
                stroke={ink}
                opacity={active ? 0.85 : 0.42}
                strokeWidth={1.2 / z}
                dash={[5 / z, 4 / z]}
                fill={ink + '09'}
              />
              {w.model === 'particles' && w.tank !== false && (
                <Line
                  points={[0, 0, 0, dy, dx, dy, dx, 0]}
                  stroke={ink}
                  strokeWidth={2.4 / z}
                  lineCap="round"
                  hitStrokeWidth={13 / z}
                />
              )}
              {w.model === 'particles' && !!w.emit && (
                <Line
                  points={[(w.spout ?? 0.5) * dx, -12 / z, (w.spout ?? 0.5) * dx, 2 / z]}
                  stroke={ink}
                  strokeWidth={6 / z}
                  lineCap="round"
                />
              )}
              {w.model === 'particles' && !!w.drain && (
                <Circle
                  x={(w.outlet ?? 0.5) * dx}
                  y={dy}
                  radius={5 / z}
                  stroke={ink}
                  strokeWidth={2 / z}
                  fill={dark ? '#12151c' : '#fff'}
                />
              )}
              {fluid ? (
                <Group scaleX={scale} scaleY={scale} listening={false}>
                  <Shape
                    sceneFunc={(context) => {
                      const ctx = context._context
                      ctx.save()
                      const alpha = ctx.globalAlpha
                      const outline = new Path2D(fluid.surface)
                      ctx.fillStyle = ink
                      ctx.strokeStyle = ink
                      ctx.globalAlpha = alpha * (w.dots ? 0.14 : 0.29)
                      ctx.fill(outline, 'evenodd')
                      ctx.globalAlpha = alpha * 0.75
                      ctx.lineWidth = 1.25 / (z * scale)
                      ctx.stroke(outline)
                      if (fluid.drops) ctx.fill(new Path2D(fluid.drops))
                      ctx.restore()
                    }}
                  />
                </Group>
              ) : (
                <>
                  <Rect x={0} y={dy - h} width={dx} height={h} fill={ink} opacity={0.16} />
                  <Line points={[0, dy - h, dx, dy - h]} stroke={ink} strokeWidth={1.8 / z} />
                  <Group clipWidth={dx} clipHeight={h} y={dy - h} listening={false}>
                    {Array.from({ length: Math.min(60, Math.floor((dx * z) / 30)) }, (_, i) => {
                      const cx = (((i + 0.5) * 38) / z + tick * w.flowX * scale) % (dx || 1)
                      const cy = ((((i % 4) + 1) * h) / 5 - tick * w.flowY * scale) % (h || 1)
                      return (
                        <Line
                          key={i}
                          x={cx < 0 ? cx + dx : cx}
                          y={cy < 0 ? cy + h : cy}
                          points={[-5 / z, 0, 6 / z, 0]}
                          stroke={ink}
                          strokeWidth={1.4 / z}
                          lineCap="round"
                          opacity={0.6}
                          rotation={(-Math.atan2(w.flowY, w.flowX) * 180) / Math.PI}
                        />
                      )
                    })}
                  </Group>
                </>
              )}
              {dx * z > 125 && h * z > 27 && (
                <Text
                  {...text}
                  fill={ink}
                  x={10 / z}
                  y={fluid ? -19 / z : dy - h + 8 / z}
                  text={
                    w.name +
                    ' · ' +
                    (fluid ? round(fluid.area, 2) + ' m²' : round(w.fill * 100, 0) + '%')
                  }
                />
              )}
              {active && can && (
                <Group
                  x={dx * 0.5}
                  y={dy - h}
                  name="level"
                  draggable
                  onPointerDown={(ev) => (ev.cancelBubble = true)}
                  dragBoundFunc={(q) => ({
                    x: (begin + dx * 0.5) * z + view.x,
                    y: constrain(q.y, y * z + view.y, (y + dy) * z + view.y),
                  })}
                  onDragEnd={(ev) => {
                    ev.cancelBubble = true
                    e.world(
                      waterPatch(s, w.id, { fill: constrain(1 - ev.currentTarget.y() / dy, 0, 1) }),
                    )
                  }}
                >
                  <Rect
                    x={-14 / z}
                    y={-5 / z}
                    width={28 / z}
                    height={10 / z}
                    fill={ink}
                    cornerRadius={5 / z}
                  />
                  <Line
                    points={[-7 / z, 0, 7 / z, 0]}
                    stroke={dark ? '#132233' : '#fff'}
                    strokeWidth={1.8 / z}
                  />
                </Group>
              )}
            </Group>
          )
        })}
      {hasFloor(s) && shown(s, ground) && end > start && (
        <Group
          id={GROUND}
          name="environment"
          x={0}
          y={anchor.y}
          listening={interactive}
          opacity={ground.opacity ?? 1}
          draggable={interactive && !e.locked(GROUND)}
          dragBoundFunc={(p) => ({ x: ground.infinite ? view.x : p.x, y: p.y })}
          onDragEnd={(ev) => {
            if (ev.currentTarget !== ev.target) return
            const moved = toWorld(s, { x: anchor.x + ev.target.x(), y: ev.target.y() })
            ev.target.x(0)
            e.world({ ground: { ...ground, x: limit('x', moved.x), y: limit('y', moved.y) } })
          }}
        >
          <Rect x={start} y={0} width={end - start} height={16 / z} fill={axis} opacity={0.08} />
          {Array.from(
            { length: Math.max(0, Math.min(360, Math.floor(((end - start) * z) / 11))) },
            (_, i) => (
              <Line
                key={i}
                points={[start + ((i + 1) * 11) / z, 2 / z, start + (i * 11) / z, 13 / z]}
                strokeWidth={1 / z}
                stroke={axis}
                opacity={0.36}
                listening={false}
              />
            ),
          )}
          <Line
            points={[start, 0, end, 0]}
            stroke={axis}
            strokeWidth={(selected ? 2.5 : 1.6) / z}
            hitStrokeWidth={18 / z}
          />
          {(end - start) * z > 152 && (
            <Text
              {...text}
              fill={axis}
              x={Math.max(start + 9 / z, Math.min(end - 155 / z, left + 81 / z))}
              y={-20 / z}
              text={(ground.name ?? t('Ground', 'መሬት')) + '  ' + round(ground.y) + ' m'}
            />
          )}
          {stretch && (
            <>
              <Line
                points={[stretch.start, -5 / z, stretch.end, -5 / z]}
                stroke={axis}
                strokeWidth={3 / z}
                listening={false}
              />
              <Text
                {...text}
                x={(stretch.start + stretch.end) / 2 - 30 / z}
                y={-26 / z}
                fill={axis}
                text={round((stretch.end - stretch.start) / scale) + ' m'}
                listening={false}
              />
            </>
          )}
          {resizable &&
            ends.map((x, i) => {
              const opposite = ends[1 - i],
                sign = i === 0 ? -1 : 1
              const lengthAt = (pos: number) => constrain((sign * (pos - opposite)) / scale, 0.08, 400)
              return (
                <Circle
                  key={i}
                  x={x}
                  y={0}
                  radius={6 / z}
                  stroke={axis}
                  strokeWidth={2 / z}
                  hitStrokeWidth={15 / z}
                  fill={dark ? '#151727' : '#fff'}
                  draggable
                  onMouseEnter={(ev) => {
                    const stage = ev.target.getStage()
                    if (stage) stage.container().style.cursor = 'ew-resize'
                  }}
                  onMouseLeave={(ev) => {
                    const stage = ev.target.getStage()
                    if (stage) stage.container().style.cursor = ''
                  }}
                  dragBoundFunc={(pos) => ({
                    x: (opposite + sign * lengthAt((pos.x - view.x) / z) * scale) * z + view.x,
                    y: anchor.y * z + view.y,
                  })}
                  onDragMove={(ev) => {
                    const pos = ev.target.x()
                    showSize({ start: i ? opposite : pos, end: i ? pos : opposite })
                  }}
                  onDragEnd={(ev) => {
                    ev.cancelBubble = true
                    const width = lengthAt(ev.target.x())
                    const center = toWorld(s, { x: opposite + (sign * width * scale) / 2, y: anchor.y })
                    showSize(undefined)
                    e.world({ ground: { ...ground, width, x: limit('x', center.x), infinite: false } })
                  }}
                />
              )
            })}
        </Group>
      )}
      {a &&
        a.links
          .filter(
            (l) => shown(s, l) && (!l.inkId || !!frame || !e.p.marks.some((m) => m.id === l.inkId)),
          )
          .map((l) => {
            const {
              lines,
              points,
              start: p,
              end: q,
              cut,
            } = jointPaths(a, l, frame, (v) => toPaper(s, v), 6 / z)
            const color = cut
              ? '#ff946e'
              : e.ids.includes(keyOf(l))
                ? '#a78aff'
                : (l.color ?? (l.type === 'spring' || l.type === 'torsion' ? '#35b9ab' : inactive))
            return (
              <Group
                key={l.id}
                name="environment"
                id={keyOf(l)}
                listening={interactive}
                opacity={l.opacity ?? 1}
              >
                {lines.map((line, k) => (
                  <Line
                    key={k}
                    points={line.flatMap((v) => [v.x, v.y])}
                    stroke={color}
                    strokeWidth={(l.type === 'rod' || l.type === 'slider' ? 4 : 2.2) / z}
                    dash={l.type === 'distance' ? [5 / z, 4 / z] : undefined}
                    hitStrokeWidth={16 / z}
                    lineJoin="round"
                  />
                ))}
                {l.type === 'pulley' &&
                  points
                    .slice(1, 3)
                    .map((v, i) => (
                      <Circle
                        key={i}
                        x={v.x}
                        y={v.y}
                        fill={dark ? '#111521' : '#fff'}
                        stroke={color}
                        radius={9 / z}
                        strokeWidth={2 / z}
                      />
                    ))}
                {l.type === 'slider' && (
                  <Rect
                    x={q.x - 5 / z}
                    y={q.y - 5 / z}
                    width={10 / z}
                    height={10 / z}
                    fill="#35b9ab"
                    cornerRadius={2 / z}
                  />
                )}
                {cut > 0 &&
                  lines.map((line, k) => (
                    <Circle
                      key={k}
                      x={line[k ? 0 : line.length - 1].x}
                      y={line[k ? 0 : line.length - 1].y}
                      radius={3 / z}
                      fill={color}
                    />
                  ))}
                <Circle
                  x={p.x}
                  y={p.y}
                  radius={(hinged(l.type) ? 9 : 4) / z}
                  stroke={color}
                  fill={dark ? '#111521' : '#fff'}
                  strokeWidth={2 / z}
                />
                {l.type === 'torsion' && <Circle x={p.x} y={p.y} radius={3 / z} fill={color} />}
              </Group>
            )
          })}
    </>
  )
}
export function LiveVectors({
  e,
  frame,
  overlay,
  z,
}: {
  e: Editor
  frame: Frame
  overlay: Overlay
  z: number
}) {
  const a = e.a
  if (!a) return null
  const ids = e.objects.length ? e.objects.map((o) => o.id) : [e.current?.id]
  return (
    <Group listening={false}>
      {a.parts.map((o, i) => {
        const b = frame.b[i]
        if (!b || !shown(a, o) || o.fixed || !ids.includes(o.id)) return null
        const p = toPaper(a, b)
        function arrow(enabled: boolean, x: number, y: number, color: string) {
          const n = Math.hypot(x, y)
          if (!enabled || n < 0.001) return
          const k = Math.min(74, 20 + Math.sqrt(n) * 11) / z / n
          return (
            <Arrow
              points={[0, 0, x * k, -y * k]}
              fill={color}
              stroke={color}
              strokeWidth={2 / z}
              pointerWidth={7 / z}
              pointerLength={8 / z}
            />
          )
        }
        return (
          <Group key={o.id} x={p.x} y={p.y}>
            {arrow(overlay['Velocity vectors'], b.vx, b.vy, '#35baaa')}
            {arrow(overlay['Net force'], b.ax * b.m, b.ay * b.m, '#f5a348')}
            {arrow(overlay['Acceleration vectors'], b.ax, b.ay, '#e36fb3')}
            {overlay['Center of mass'] && (
              <Circle radius={5 / z} stroke="#a483fa" fill="#ffffff" strokeWidth={2 / z} />
            )}
          </Group>
        )
      })}
    </Group>
  )
}

export function JointHandles({ e, z, hold }: { e: Editor; z: number; hold: (v: boolean) => void }) {
  const a = e.a,
    l = e.joint
  if (!a || !l || !shown(a, l) || e.locked(keyOf(l))) return null
  const { start, end, points } = jointPaths(a, l, e.frame, (p) => toPaper(e.sheet, p))
  const pointsToEdit: [Parameters<typeof movedAnchor>[2], Point][] = hinged(l.type)
    ? [['pin', start]]
    : [
        ['a', start],
        ['b', end],
      ]
  if (l.type === 'pulley') pointsToEdit.push(['groundA', points[1]], ['groundB', points[2]])
  return (
    <>
      {pointsToEdit.map(([key, p]) => (
        <Circle
          key={key}
          x={p.x}
          y={p.y}
          radius={5.5 / z}
          stroke="#8b7cff"
          strokeWidth={2 / z}
          fill="#f5f4ff"
          draggable
          hitStrokeWidth={12 / z}
          onPointerDown={(ev) => {
            ev.cancelBubble = true
            hold(true)
          }}
          onDragEnd={(ev) => {
            const q = toWorld(e.sheet, { x: ev.target.x(), y: ev.target.y() })
            e.updateLink(movedAnchor(a, l, key, q, e.frame))
            hold(false)
          }}
        />
      ))}
    </>
  )
}
