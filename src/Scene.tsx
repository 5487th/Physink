import { Glyph } from './Glyph'
import { useId, useMemo } from 'react'
import { frameAt, radians } from './physics'
import type { Run, Body } from './physics'
import { round } from './schema'
import type { Project, Setup } from './schema'
import { useLang } from './language'
import { useSize } from './ui'
export const defaultsOverlay = {
  'Velocity vectors': true,
  'Acceleration vectors': false,
  'Net force': false,
  'Motion trail': true,
  'Center of mass': false,
  Measurements: true,
  'Coordinate axes': false,
  'Predicted path': true,
}
export type Overlay = typeof defaultsOverlay
const violet = '#a995ff',
  mint = '#4cdbc7',
  gold = '#f4b967',
  pink = '#f687a9'
function spring(x1: number, x2: number, y: number, h: number) {
  const points = [x1 + ',' + y]
  for (let i = 1; i <= 28; i++) points.push(x1 + (i * (x2 - x1)) / 29 + ',' + (y + h * (i % 2 ? 1 : -1)))
  return points.concat(x2 + ',' + y).join(' ')
}
function arrow(
  x: number,
  y: number,
  dx: number,
  dy: number,
  c: string,
  label: string,
  w: number,
  h: number,
) {
  const len = Math.hypot(dx, dy)
  if (len < 1e-7) return null
  const d = Math.min(98, 36 + Math.sqrt(len) * 10)
  const tx = x + (dx / len) * d,
    ty = y + (dy / len) * d
  return (
    <g>
      <line x1={x} y1={y} x2={tx} y2={ty} stroke={c} strokeWidth={2.3} />
      <path
        d="M0 0 -11 -5 -8 0 -11 5Z"
        fill={c}
        transform={
          'translate(' + tx + ' ' + ty + ') rotate(' + (Math.atan2(dy, dx) * 180) / Math.PI + ')'
        }
      />
      <text
        x={Math.max(49, Math.min(w - 49, tx + (dx / len) * 22))}
        y={Math.min(h - 9, Math.max(15, ty + (dy > 0 ? 19 : -11)))}
        fill={c}
        textAnchor="middle"
      >
        {label}
      </text>
    </g>
  )
}
function niceIncrement(v: number) {
  const power = 10 ** Math.floor(Math.log10(Math.max(v, 0.001)))
  return [1, 2, 5, 10].find((x) => x * power >= v)! * power
}
export function Scene({
  s,
  run,
  time,
  art,
  shared,
  overlay = defaultsOverlay,
  mini = false,
  accent = false,
}: {
  art?: Project['art']
  s: Setup
  run: Run
  shared?: Run
  time: number
  overlay?: Overlay
  mini?: boolean
  accent?: boolean
}) {
  const { ref, width, height } = useSize()
  const { t } = useLang()
  const uid = useId().replaceAll(':', '')
  const { kind, p } = s
  const frame = frameAt(run, time),
    a = frame.b[0],
    b = frame.b[1],
    show = !mini && overlay.Measurements
  const flat = ['push', 'collision', 'spring'].includes(kind),
    proj = kind === 'projectile',
    ramp = kind === 'ramp',
    ground = proj || flat || ramp || kind === 'fall'
  const w = mini ? 340 : Math.max(width, 260),
    h = mini ? 150 : Math.max(height, 200)
  const padX = mini ? 36 : Math.min(w * 0.17, 108),
    padY = mini ? 28 : Math.min(h * 0.23, 91)
  const lowX = Math.min(run.minX, shared?.minX ?? Infinity),
    highX = Math.max(run.maxX, shared?.maxX ?? -Infinity),
    lowY = Math.min(run.minY, shared?.minY ?? Infinity),
    highY = Math.max(run.maxY, shared?.maxY ?? -Infinity)
  const dx = highX - lowX,
    dy = highY - lowY
  const scale = Math.min(
    (w - 2 * padX) / Math.max(dx, 0.01),
    (h - 2 * padY) / Math.max(dy * (kind === 'pulley' ? 1.14 : 1), 0.01),
    2000,
  )
  const x = (v: number) => w / 2 + (v - (lowX + highX) / 2) * scale
  const y = (v: number) =>
    h / 2 -
    (v - (lowY + highY) / 2) * scale +
    (flat ? (mini ? 18 : 36) : ground ? h * 0.025 : kind === 'pulley' ? h * 0.06 : 0)
  const r = mini ? 9 : Math.min(20, w / 22, h / 15)
  const base = y(0),
    floor = base + r,
    co = accent ? mint : violet
  const cx = (o: Body, i: number) =>
    x(o.x) +
    (kind === 'collision'
      ? (i ? 1 : -1) * r
      : kind === 'pulley'
        ? (i ? 1 : -1) * Math.max(0, r * 1.75 - (dx * scale) / 2)
        : 0)
  const pa = cx(a, 0),
    qa = y(a.y),
    pb = b ? cx(b, 1) : 0,
    qb = b ? y(b.y) : 0
  const d1 = niceIncrement(70 / scale)
  const marks = Array.from(
    { length: Math.floor(w / (scale * d1)) + 3 },
    (_, i) => (i + Math.floor(-x(0) / (scale * d1))) * d1,
  )
  const sample = useMemo(() => {
    const step = Math.max(1, Math.floor(run.frames.length / 260))
    return run.frames.filter((_, i) => i % step === 0 || i === run.frames.length - 1)
  }, [run])
  const apex = useMemo(() => sample.reduce((a, b) => (a.b[0].y > b.b[0].y ? a : b)).b[0], [sample])
  const center = frame.b.reduce(
    (acc, o) => ({ x: acc.x + o.x * o.m, y: acc.y + o.y * o.m, m: acc.m + o.m }),
    { x: 0, y: 0, m: 0 },
  )
  const axisColor = 'var(--axis)'
  const angle = radians(p.angle)
  const block =
    ['spring', 'push', 'collision', 'pulley', 'torque'].includes(kind) || (ramp && !s.rolling)
  return (
    <div className={'scene ' + (mini ? 'mini' : '')} ref={ref}>
      <svg
        viewBox={'0 0 ' + w + ' ' + h}
        xmlns="http://www.w3.org/2000/svg"
        aria-label={t('Physics simulation', 'የፊዚክስ ሙከራ')}
        role="img"
        style={{ fontSize: mini ? 10 : w < 440 ? 10 : 12 }}
      >
        <defs>
          {[co, accent ? violet : mint].map((c, i) => (
            <radialGradient id={uid + 'ball' + i} key={c} cx=".3" cy=".23" r=".78">
              <stop stopColor="#f7f6ff" />
              <stop offset=".33" stopColor={c} />
              <stop offset="1" stopColor={c === violet ? '#6341cf' : '#128d86'} />
            </radialGradient>
          ))}
          <pattern id={uid + 'slash'} width="9" height="9" patternUnits="userSpaceOnUse">
            <path d="m0 9 9-9" stroke={axisColor} opacity=".45" />
          </pattern>
          <linearGradient id={uid + 'slope'} x2="0" y2="1">
            <stop stopColor={co} stopOpacity=".22" />
            <stop offset="1" stopColor={co} stopOpacity=".035" />
          </linearGradient>
        </defs>
        {ground && (
          <g>
            <path d={'M15 ' + floor + 'H' + (w - 15)} stroke={axisColor} strokeWidth="1.6" />
            <rect
              x="15"
              width={w - 30}
              height={mini ? 7 : 12}
              y={floor + 1}
              fill={'url(#' + uid + 'slash)'}
            />
            {show &&
              !ramp &&
              marks
                .filter((k) => x(k) > 25 && x(k) < w - 25)
                .map((k) => (
                  <g key={k} fill="var(--muted)">
                    <path d={'M' + x(k) + ' ' + floor + 'v7'} stroke={axisColor} />
                    <text x={x(k)} y={floor + 29} textAnchor="middle">
                      {round(k)} m
                    </text>
                  </g>
                ))}
          </g>
        )}
        {ramp && (
          <g>
            <path
              d={
                'M' +
                x(0) +
                ' ' +
                floor +
                'V' +
                (y(run.maxY) + r) +
                'L' +
                x(run.maxX) +
                ' ' +
                floor +
                'Z'
              }
              fill={'url(#' + uid + 'slope)'}
              stroke={axisColor}
              strokeWidth="2"
              strokeLinejoin="round"
            />
            {show && (
              <>
                <text x={x(run.maxX) - 18} y={floor + 30} fill="var(--sub)" textAnchor="middle">
                  {p.angle}°
                </text>
                <text
                  x={w / 2}
                  y={h / 2 - r - 19}
                  textAnchor="middle"
                  fill="var(--sub)"
                  transform={'rotate(' + p.angle + ' ' + w / 2 + ' ' + h / 2 + ')'}
                >
                  {p.l} m
                </text>
              </>
            )}
          </g>
        )}
        {kind === 'pendulum' && (
          <g>
            <path
              d={'M' + (x(0) - 38) + ' ' + y(p.l) + 'h76M' + x(0) + ' ' + y(p.l) + 'V' + base}
              stroke={axisColor}
              strokeDasharray="4 4"
            />
            <rect x={x(0) - 36} y={y(p.l) - 10} width="72" height="10" fill={'url(#' + uid + 'slash)'} />
            <line x1={x(0)} y1={y(p.l)} x2={pa} y2={qa} stroke={co} strokeWidth={2.5} />
            <circle cx={x(0)} cy={y(p.l)} r="6" fill={axisColor} stroke={co} />
            {show && (
              <text x={x(0) + 15} y={y(p.l) - 15} fill="var(--sub)">
                {p.l} m
              </text>
            )}
          </g>
        )}
        {kind === 'spring' && (
          <g>
            <path d={'M12 ' + (base - 42) + 'v' + (42 + r)} stroke={axisColor} strokeWidth="4" />
            <polyline
              points={spring(12, pa - r, base, r * 0.54)}
              stroke={co}
              strokeLinejoin="round"
              strokeWidth="2"
              fill="none"
            />
            <line
              x1={x(0)}
              y1={base - 43}
              x2={x(0)}
              y2={floor}
              stroke={axisColor}
              strokeDasharray="5 4"
            />
            {show && (
              <text x={x(0)} y={base - 63} fill="var(--sub)" textAnchor="middle">
                k = {p.k} N/m
              </text>
            )}
          </g>
        )}
        {kind === 'pulley' && (
          <g>
            <circle
              cx={w / 2}
              cy={y(p.l * 2) - r}
              r={(pb - pa) / 2}
              stroke={axisColor}
              strokeWidth="3"
              fill={'url(#' + uid + 'slash)'}
            />
            <path
              d={
                'M' +
                pa +
                ' ' +
                qa +
                'V' +
                (y(p.l * 2) - r) +
                'a' +
                (pb - pa) / 2 +
                ' ' +
                (pb - pa) / 2 +
                ' 0 0 1 ' +
                (pb - pa) +
                ' 0V' +
                qb
              }
              stroke={co}
              fill="none"
              strokeWidth="2"
            />
            <circle cx={w / 2} cy={y(p.l * 2) - r} r="4" fill={co} />
          </g>
        )}
        {(kind === 'torque' || kind === 'circle') && (
          <g>
            <line
              x1={pa}
              y1={qa}
              x2={b ? pb : x(0)}
              y2={b ? qb : y(0)}
              stroke={axisColor}
              strokeWidth={b ? 6 : 2}
            />
            <circle cx={x(0)} cy={y(0)} r={6} fill={co} />
          </g>
        )}
        {proj && show && run.maxX > 0.1 && run.maxY > 0.01 && (
          <g stroke={axisColor}>
            <line x1={x(apex.x)} y1={y(apex.y)} x2={x(apex.x)} y2={base} strokeDasharray="3 5" />
            <circle cx={x(apex.x)} cy={y(apex.y)} r="4" fill={co} stroke="none" />
            <text
              fill="var(--sub)"
              stroke="none"
              x={Math.max(42, x(apex.x))}
              y={y(apex.y) - (run.maxX * scale < 150 ? 88 : 29)}
              textAnchor="middle"
            >
              h = {round(run.maxHeight)} m
            </text>
            {p.angle > 0 && run.maxX * scale > 125 && (
              <path
                d={
                  'M' +
                  (x(0) + 43) +
                  ' ' +
                  y(p.h) +
                  'a43 43 0 0 0 ' +
                  43 * (Math.cos(angle) - 1) +
                  ' ' +
                  -43 * Math.sin(angle)
                }
                fill="none"
                stroke={co}
              />
            )}
            {run.maxX * scale > 125 && (
              <text x={x(0) + 55} y={y(p.h) - 4} stroke="none" fill="var(--sub)">
                {p.angle}°
              </text>
            )}
          </g>
        )}
        {!mini && overlay['Coordinate axes'] && (
          <g stroke={axisColor} strokeDasharray="7 6">
            <path d={'M15 ' + base + 'H' + (w - 15) + 'M' + x(0) + ' 18V' + (h - 28)} />
            <text x={x(0) + 7} y="32" stroke="none" fill="var(--muted)">
              y
            </text>
            <text x={w - 25} y={base - 7} stroke="none" fill="var(--muted)">
              x
            </text>
          </g>
        )}
        {frame.b.map((o, i) => {
          const c = i ? (accent ? violet : mint) : co
          const path = (until: number) =>
            sample
              .filter((f) => f.t <= until)
              .map((f) => cx(f.b[i], i) + ',' + y(f.b[i].y))
              .join(' ')
          const ox = cx(o, i) + (ramp ? r * Math.sin(angle) : 0),
            oy = y(o.y) + (ramp ? r * (1 - Math.cos(angle)) : 0)
          return (
            <g key={i}>
              {overlay['Predicted path'] && (
                <polyline
                  points={path(Infinity)}
                  stroke={c}
                  strokeWidth={mini ? 1.5 : 2}
                  strokeDasharray="5 6"
                  fill="none"
                  opacity=".69"
                />
              )}
              {!mini && overlay['Motion trail'] && (
                <polyline
                  points={path(frame.t)}
                  stroke={c}
                  fill="none"
                  opacity=".64"
                  strokeWidth="2.5"
                />
              )}
              <g transform={'translate(' + ox + ',' + oy + ') rotate(' + (ramp ? p.angle : 0) + ')'}>
                {art && !s.rolling && i === (art === 'bucket' ? 1 : 0) ? (
                  <Glyph
                    art={art}
                    r={r}
                    color={c}
                    uid={uid}
                    travel={(o.x * scale) / Math.max(0.01, Math.cos(angle))}
                  />
                ) : block ? (
                  <>
                    <rect
                      x={-r}
                      y={-r}
                      width={2 * r}
                      height={2 * r}
                      rx={r * 0.23}
                      stroke={c}
                      strokeWidth="1.6"
                      fill={'url(#' + uid + 'ball' + i + ')'}
                    />
                    <text y=".35em" textAnchor="middle" fill="#211f38" fontWeight="700">
                      {i ? 'B' : 'A'}
                    </text>
                  </>
                ) : (
                  <>
                    <circle r={r * 1.38} fill={c} opacity=".12" />
                    <circle r={r} stroke={c} fill={'url(#' + uid + 'ball' + i + ')'} />
                    {ramp && (
                      <path
                        d={'M0 0H' + r}
                        transform={
                          'rotate(' + (((o.x * scale) / r) * 180) / Math.PI / Math.cos(angle) + ')'
                        }
                        stroke="white"
                        strokeWidth="2"
                      />
                    )}
                  </>
                )}
              </g>
              {show && (!proj || Math.abs(pa - x(apex.x)) > 70) && (
                <text
                  x={Math.max(38, Math.min(w - 38, ox + (b ? (i ? 1 : -1) * 38 : 0)))}
                  y={oy - r - (art === 'bicycle' ? 24 : 15)}
                  fill="var(--sub)"
                  textAnchor="middle"
                >
                  {o.m} kg
                </text>
              )}
              {!mini &&
                overlay['Velocity vectors'] &&
                arrow(ox, oy, o.vx, -o.vy, mint, show ? round(o.speed) + ' m/s' : 'v', w, h)}
              {!mini &&
                overlay['Acceleration vectors'] &&
                arrow(ox, oy, o.ax, -o.ay, gold, show ? round(o.acc) + ' m/s²' : 'a', w, h)}
              {!mini &&
                overlay['Net force'] &&
                arrow(
                  ox + 6,
                  oy + 6,
                  o.ax * o.m,
                  -o.ay * o.m,
                  pink,
                  show ? round(o.acc * o.m) + ' N' : 'F',
                  w,
                  h,
                )}
            </g>
          )
        })}
        {!mini && overlay['Center of mass'] && (
          <g transform={'translate(' + x(center.x / center.m) + ' ' + y(center.y / center.m) + ')'}>
            <circle r={6} fill="black" stroke="white" />
            <path d="M0 0V-6A6 6 0 0 1 6 0ZM0 0V6A6 6 0 0 1-6 0Z" fill="white" />
          </g>
        )}
      </svg>
    </div>
  )
}
