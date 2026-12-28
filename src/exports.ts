import { download } from './library'
export async function screenshot(root: HTMLElement, name: string, drawing?: string) {
  const list = Array.from(root.querySelectorAll<SVGSVGElement>('.scene svg'))
  if (!list.length) throw Error('No visible simulation.')
  const canvas = document.createElement('canvas')
  const rects = list.map((el) => el.getBoundingClientRect())
  const bounds = root.getBoundingClientRect()
  canvas.width = Math.round(bounds.width * 2)
  canvas.height = Math.round(bounds.height * 2)
  const ctx = canvas.getContext('2d')!
  const style = getComputedStyle(root)
  ctx.fillStyle = style.getPropertyValue('--canvas').trim()
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.scale(2, 2)
  ctx.font = 'bold 15px sans-serif'
  ctx.fillStyle = style.getPropertyValue('--sub').trim()
  ctx.fillText('Physink   /   ' + name, 18, 24, bounds.width - 36)
  const pad = root.querySelector('.pad')
  if (pad && drawing) {
    const area = pad.getBoundingClientRect(),
      img = new Image()
    img.src = drawing
    await img.decode()
    const scale = Math.max(
      0.01,
      Math.min((area.width - 28) / img.width, (area.height - 60) / img.height),
    )
    const h = img.height * scale,
      w = img.width * scale
    ctx.drawImage(
      img,
      area.x - bounds.x + (area.width - w) / 2,
      area.y - bounds.y + (area.height - h) / 2 + 8,
      w,
      h,
    )
  }
  for (let i = 0; i < list.length; i++) {
    const rect = rects[i]
    const svg = list[i].cloneNode(true) as SVGSVGElement
    svg.setAttribute('width', String(rect.width))
    svg.setAttribute('height', String(rect.height))
    svg.style.fontFamily = 'monospace'
    const serialized = new XMLSerializer()
      .serializeToString(svg)
      .replace(/var\((--[\w-]+)\)/g, (_, k) => style.getPropertyValue(k).trim())
    const img = new Image()
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(serialized)
    await img.decode()
    ctx.drawImage(img, rect.x - bounds.x, rect.y - bounds.y, rect.width, rect.height)
    const panel = list[i].closest('.simulation')!
    const title = panel.querySelector('.surface-label')?.textContent || ''
    const details = Array.from(panel.querySelectorAll('.readouts span'))
      .map((e) => e.textContent)
      .join('     ')
    ctx.font = '12px monospace'
    ctx.fillText(title, rect.x - bounds.x + 18, Math.max(42, rect.y - bounds.y - 6), rect.width - 36)
    ctx.fillText(
      details,
      rect.x - bounds.x + 18,
      Math.min(bounds.height - 8, rect.bottom - bounds.y + 18),
      rect.width - 36,
    )
  }
  canvas.toBlob((blob) => {
    if (blob) download(blob, name + '.png')
  })
}
export function downloadPNG(url: string, name: string) {
  const a = document.createElement('a')
  a.href = url
  a.download = name + '.png'
  a.click()
}
import type { Run } from './physics'
import { symbol } from './Board'
export function csv(run: Run) {
  const header = [
    't_s',
    'body',
    'mass_kg',
    'x_m',
    'y_m',
    'vx_m_s',
    'vy_m_s',
    'ax_m_s2',
    'ay_m_s2',
    'speed_m_s',
    'ke_J',
    'pe_J',
    'energy_J',
    'angle_rad',
    'spin_rad_s',
  ]
  const rows = run.frames.flatMap(({ t, b }) =>
    b.map((o, i) =>
      [
        t,
        symbol(i),
        o.m,
        o.x,
        o.y,
        o.vx,
        o.vy,
        o.ax,
        o.ay,
        o.speed,
        o.ke,
        o.pe,
        o.energy,
        o.angle,
        o.spin,
      ].join(','),
    ),
  )
  return new Blob([[header.join(','), ...rows].join('\r\n')], { type: 'text/csv' })
}
