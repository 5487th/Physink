import { build } from 'vite'

// Keep test browser storage, service workers, and the llama.cpp lifecycle
// separate from an active studio. All QA listeners are loopback-only.
process.env.PHYSINK_QA = '1'
const qa = 'http://127.0.0.1:4318/api/status'
const listener = await fetch(qa, { signal: AbortSignal.timeout(1500) }).catch(() => null)
if (listener) throw Error('QA port 4318 is already in use. Finish the other QA run first.')
await build({ build: { outDir: 'dist-qa' }, logLevel: 'warn' })
await import('./cache.mjs')
if (process.argv[2] === 'online') await import('../tests/online.mjs')
else if (process.argv[2] === 'student') await import('../tests/student.mjs')
else if (process.argv[2] === 'manager') await import('../tests/manager.mjs')
else if (process.argv[2] === 'pcLink') await import('../tests/pcLink.mjs')
else await import('../tests/run.mjs')
