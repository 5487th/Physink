// Development contract test only. Do not import this in production.
// No external network. The switch test can reach the real loopback Qwen process.
import { randomUUID } from 'node:crypto'
import assert from 'node:assert/strict'
if (process.env.PHYSINK_QA !== '1' || !process.send) throw Error('Isolated test required')
const secret = 'sk-hc-v1-' + randomUUID()
process.send({ sentinel: secret })
delete process.env.PHYSINK_SCHOOL_TOKEN
const id = 'qwen/qwen3-vl-30b-a3b-instruct'
const smaller='qwen/qwen3-vl-8b-instruct'
const loopbackFetch = globalThis.fetch
globalThis.fetch = async (input, init) => {
  const url = new URL(String(input))
  if (
    process.env.PHYSINK_QA_SWITCH === '1' &&
    url.protocol === 'http:' &&
    url.hostname === '127.0.0.1' &&
    ['/v1/models', '/v1/chat/completions'].includes(url.pathname)
  ) {
    assert.ok(!new Headers(init.headers).get('Authorization')?.includes(secret))
    assert.ok(!String(init.body).includes(secret))
    if (url.pathname.endsWith('completions')) process.send({ local: true })
    return loopbackFetch(input, { ...init, redirect: 'error' })
  }
  assert.equal(url.origin, 'https://ai.hackclub.com')
  assert.equal(url.search, '')
  assert.equal(init.redirect, 'error')
  assert.ok(!String(init.body).includes(secret))
  const auth = new Headers(init.headers).get('Authorization')
  if (url.pathname === '/proxy/v1/models') {
    assert.equal(auth, null)
    process.send({ catalogue: true })
    return Response.json({
      data: [id,smaller].map(id=>({
          id,
          architecture: { input_modalities: ['text', 'image'], output_modalities: ['text'] },
          supported_parameters: ['structured_outputs', 'response_format'],
        })),
    })
  }
  if (auth !== 'Bearer ' + secret) return Response.json({ error: secret }, { status: 401 })
  if (url.pathname === '/proxy/v1/stats') {
    assert.equal(init.method, 'GET')
    assert.equal(init.body, undefined)
    process.send({ checked: true })
    return Response.json({ totalRequests: 0, totalTokens: 0 })
  }
  assert.equal(url.pathname, '/proxy/v1/chat/completions')
  const data = JSON.parse(init.body)
  assert.equal(data.model, id)
  assert.equal(data.response_format.type, 'json_schema')
  const content = data.messages.at(-1).content
  const prompt = content.find((p) => p.type === 'text').text
  const image = content.find((p) => p.type === 'image_url')
  if (image) assert.match(image.image_url.url, /^data:image\/jpeg;base64,/)
  process.send({ run: true, image: !!image, vectors: prompt.includes('traced shapes') })
  if (prompt.includes('development failure')) throw Error(secret)
  if (prompt.includes('development quota')) return Response.json({ error: secret }, { status: 402 })
  if (prompt.includes('development expiry')) return Response.json({ error: secret }, { status: 401 })
  if (prompt.includes('development cancel')) {
    await new Promise((resolve) => init.signal.addEventListener('abort', resolve, { once: true }))
    process.send({ cancelled: true })
    throw Error('Aborted')
  }
  const isEdit = !!data.response_format.json_schema.schema.properties.edits
  let proposal
  if (isEdit) {
    const scene = JSON.parse(prompt.split('Scene: ')[1].split('\n')[0])
    const target = scene.mentioned[0] || scene.lastEdited[0]
    process.send({ edit: true, context: scene, hasImage: !!image })
    proposal = {
      note: 'Development fixture for a targeted physics change.',
      edits: [{
        action: scene.mentioned.length ? 'set' : 'scale',
        targets: [target],
        property: 'mass',
        value: scene.mentioned.length ? 7 : 2,
      }],
    }
  }
  const result = prompt.includes('development malformed')
    ? { design: [{}] }
    : isEdit
      ? proposal
      : data.response_format.json_schema.schema.properties.design
      ? {
          labels: '5 kg, 30°',
          confidence: 'high',
          observation: 'Development fixture for a marble and an inclined plane.',
          design: [
            { shape: 'ramp-right', x1: 150, y1: 360, x2: 800, y2: 820, label: '30°' },
            { shape: 'disc', x1: 230, y1: 250, x2: 340, y2: 402, label: '5 kg' },
          ],
        }
      : { answer: 'Development fixture for a question about the velocity graph.', changes: [] }
  return Response.json({
    choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(result) } }],
  })
}
