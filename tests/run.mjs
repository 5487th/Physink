import { spawn } from 'node:child_process'
import { setTimeout as delay } from 'node:timers/promises'
const origin = process.env.PHYSINK_QA === '1' ? 'http://127.0.0.1:4318' : 'http://127.0.0.1:4317'
const status = () =>
  fetch(origin + '/api/status', { signal: AbortSignal.timeout(3000) })
    .then((r) => r.json())
    .catch(() => null)
let server
if (!(await status())) {
  server = spawn(process.execPath, ['server/index.ts'], { stdio: 'inherit', windowsHide: true })
  for (let i = 0; i < 100; i++) {
    if ((await status())?.app === 'Physink') break
    await delay(200)
  }
}
try {
  for (const file of process.argv.slice(2)) {
    const result = await new Promise((res, rej) => {
      const child = spawn(process.execPath, ['tests/' + file + '.mjs'], {
        stdio: 'inherit',
        windowsHide: true,
      })
      child.on('exit', res)
      child.on('error', rej)
    })
    if (result !== 0) {
      process.exitCode = 1
      break
    }
  }
} finally {
  if (server) {
    await fetch(origin + '/api/disconnect', {
      method: 'POST',
      headers: { origin, 'content-type': 'application/json' },
      body: '{}',
    }).catch(() => {})
    server.kill()
  }
}
