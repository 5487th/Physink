import { Component, StrictMode } from 'react'
import type { ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { MotionConfig } from 'motion/react'
import 'katex/dist/katex.min.css'
import './style.css'
import './layout.css'
import './polish.css'
import './assembly.css'
import './connection.css'
import './manager.css'
import './sandbox.css'
import './command.css'
import App from './App'
import { PairWindow, pairingWindow } from './PairWindow'
class Boundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    return this.state.failed ? (
      <main className="recovery">
        <img src="/mark.svg" width="60" alt="Physink" />
        <h1>The studio hit a problem.</h1>
        <p>Reload Physink and reopen your last saved experiment from Examples → Saved.</p>
        <button className="btn primary" onClick={() => location.reload()}>
          Reload studio
        </button>
      </main>
    ) : (
      this.props.children
    )
  }
}
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Boundary>
      <MotionConfig reducedMotion="user">{pairingWindow ? <PairWindow /> : <App />}</MotionConfig>
    </Boundary>
  </StrictMode>,
)

if (!pairingWindow && 'serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => void navigator.serviceWorker.register('/sw.js').catch(() => {}))
}
