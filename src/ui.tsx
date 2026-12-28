import { useEffect, useRef, useState } from 'react'
import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { X, Sun, Moon, Check, Languages } from 'lucide-react'

import { useLang } from './language'
export function Button({
  title,
  children,
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" title={title} aria-label={title} className={'btn ' + className} {...props}>
      {children}
    </button>
  )
}
export function Logo() {
  return (
    <div className="logo">
      <img src="/mark.svg" alt="" width="31" height="31" />
      Physink
    </div>
  )
}
export function Modal({
  title,
  children,
  onClose,
  wide = false,
  actions,
}: {
  title: string
  children: ReactNode
  onClose: () => void
  wide?: boolean
  actions?: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const { t } = useLang()
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      className={wide ? 'wide' : ''}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose()
      }}
    >
      <div className="modal-body">
        <header>
          <h2>{title}</h2>
          <Button title={t('Close')} onClick={onClose}>
            <X />
          </Button>
        </header>
        <main>{children}</main>
        {actions}
      </div>
    </dialog>
  )
}
export type Preferences = { dark: boolean; am: boolean; lite: boolean; advanced?: boolean }
export function Switches({ prefs, set }: { prefs: Preferences; set: (p: Preferences) => void }) {
  const { t, am } = useLang()
  return (
    <>
      <Button
        title={t('Language')}
        aria-label={t('Language') + ' · ' + (am ? 'EN' : 'አማ')}
        onClick={() => set({ ...prefs, am: !am })}
      >
        <Languages />
        {am ? 'EN' : 'አማ'}
      </Button>
      <Button title={t('Theme')} onClick={() => set({ ...prefs, dark: !prefs.dark })}>
        {prefs.dark ? <Sun /> : <Moon />}
      </Button>
    </>
  )
}
export function Toggle({
  disabled,
  value,
  onChange,
  label,
}: {
  disabled?: boolean
  value: boolean
  onChange: (v: boolean) => void
  label: string
}) {
  return (
    <button
      disabled={disabled}
      className="toggle"
      role="switch"
      aria-checked={value}
      onClick={() => onChange(!value)}
    >
      <span>{label}</span>
      <i />
    </button>
  )
}
export function CheckRow({
  value,
  onChange,
  label,
}: {
  value: boolean
  onChange: (v: boolean) => void
  label: string
}) {
  return (
    <button className="checkrow" role="checkbox" aria-checked={value} onClick={() => onChange(!value)}>
      <i>{value && <Check />}</i>
      {label}
    </button>
  )
}
export function PendulumArt() {
  const { t } = useLang()
  return (
    <svg className="pendulum" viewBox="0 0 530 392" aria-hidden="true">
      <defs>
        <radialGradient id="pearl" cx=".32" cy=".2" r=".84">
          <stop stopColor="#fcfaff" />
          <stop offset=".22" stopColor="#c9bcff" />
          <stop offset=".57" stopColor="#9780ff" />
          <stop offset=".9" stopColor="#6244c9" />
          <stop offset="1" stopColor="#ad9bff" />
        </radialGradient>
        <radialGradient id="aura">
          <stop stopColor="#9275ff" stopOpacity=".34" />
          <stop offset="1" stopColor="#8160fe" stopOpacity="0" />
        </radialGradient>
        <pattern id="edge" width="7" height="6" patternUnits="userSpaceOnUse">
          <path d="M0 6L6 0" stroke="currentColor" opacity=".45" />
        </pattern>
        <marker id="tip" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto">
          <path d="M0 0 8 4 0 8 2 4" fill="#49dec9" />
        </marker>
      </defs>
      <g transform="translate(265,49)">
        <path d="M-68 -17h136v15H-68z" fill="url(#edge)" />
        <path d="M-68 -2H68M0 0V302" stroke="currentColor" strokeDasharray="4 5" opacity=".55" />
        <path
          d="M-213 164 A269 269 0 0 0 213 164"
          stroke="#a493ff"
          fill="none"
          strokeDasharray="5 6"
          strokeWidth="1.6"
        />
        {Array.from({ length: 53 }, (_, i) => (
          <line
            key={i}
            y1="294"
            y2={i % 5 === 1 ? 304 : 298}
            transform={'rotate(' + (i * 2 - 52) + ')'}
            stroke="currentColor"
            opacity=".4"
          />
        ))}
        {[-45, -30, -15, 0, 15, 30, 45].map((a, i) => (
          <g key={a} transform={'rotate(' + a + ')'} opacity={0.22 + i * 0.065}>
            <path d="M0 0V269" stroke="#a896ff" />
            <circle cy="269" r="24" stroke="#bbaaff" fill="#9678ff" fillOpacity=".23" />
          </g>
        ))}
        <path d="M0 75 A75 75 0 0 1 -53 53" fill="none" stroke="#bdaaff" />
        <text x="-47" y="96" fill="#bdaaff" fontSize="17">
          θ₀
        </text>
        <g className="swing">
          <path d="M0 0V269" stroke="#c9baff" strokeWidth="2.2" />
          <circle cy="269" r="91" fill="url(#aura)" />
          <circle cy="269" r="26" fill="url(#pearl)" stroke="#e5deff" />
          <g transform="translate(0,269)">
            <g className="counter">
              <path d="M0 0V62" fill="none" stroke="#49dec9" strokeWidth="2" markerEnd="url(#tip)" />
              <text x="11" y="54" fill="#49dec9" fontSize="15">
                mg
              </text>
            </g>
          </g>
        </g>
        <circle r="8" fill="#222537" stroke="#baaaff" strokeWidth="2" />
        <circle r="2.5" fill="white" />
      </g>
      <g fill="currentColor" fontSize="11" letterSpacing="1.3">
        <text x="25" y="45">
          FIG. 01
        </text>
        <text x="25" y="65">
          {t('Simple pendulum')}
        </text>
        <text x="382" y="45">
          T ≈ 2π√(L/g)
        </text>
      </g>
    </svg>
  )
}
export function useSize() {
  const ref = useRef<HTMLDivElement>(null)
  const [size, set] = useState({ width: 0, height: 0 })
  useEffect(() => {
    const el = ref.current!
    const obs = new ResizeObserver(([e]) =>
      set({ width: Math.floor(e.contentRect.width), height: Math.floor(e.contentRect.height) }),
    )
    obs.observe(el)
    return () => obs.disconnect()
  }, [])
  return { ref, ...size }
}

export function SkillSwitch({ advanced, set }: { advanced: boolean; set: (v: boolean) => void }) {
  const { t } = useLang()
  return (
    <div className="skill-control" role="group" aria-label={t('Inspector detail', 'የዝርዝር ደረጃ')}>
      <button type="button" aria-pressed={!advanced} onClick={() => set(false)}>
        {t('Beginner')}
      </button>
      <button type="button" aria-pressed={advanced} onClick={() => set(true)}>
        {t('Advanced')}
      </button>
    </div>
  )
}
