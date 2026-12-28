// Development-only provider contract. This module is preloaded by the isolated
// online test process. Nothing in the shipped server or UI imports it.
import { randomUUID } from 'node:crypto'
import assert from 'node:assert/strict'
if (process.env.PHYSINK_QA !== '1') throw Error('Fixtures require the isolated test port.')
const secret = randomUUID()
process.env.PHYSINK_SCHOOL_TOKEN = secret
process.env.PHYSINK_SCHOOL_ACCESS = 'approved-free-mode'
process.env.PHYSINK_GUARDIAN_CONSENT = 'verified'
process.send?.({ sentinel: secret })
globalThis.fetch = async (input, init) => {
  const url = String(input)
  assert.equal(new URL(url).origin, 'https://api.mistral.ai')
  assert.equal(init.redirect, 'error')
  assert.equal(new Headers(init.headers).get('Authorization'), 'Bearer ' + secret)
  if (url.endsWith('models/mistral-small-latest'))
    return Response.json({ id: 'school-model-fixture', capabilities: { vision: true } })
  assert.equal(url, 'https://api.mistral.ai/v1/chat/completions')
  const body = JSON.parse(init.body)
  assert.equal(body.response_format.type, 'json_schema')
  assert.ok(!init.body.includes(secret))
  const content = body.messages.at(-1).content
  const prompt = content.find((c) => c.type === 'text').text
  const image = content.find((c) => c.type === 'image_url')
  if (image) assert.match(image.image_url, /^data:image\/jpeg;base64,/)
  process.send?.({ request: true, image: !!image })
  if (prompt.includes('test quota')) return Response.json({ error: secret }, { status: 429 })
  if (prompt.includes('test failure')) throw Error('Offline fixture')
  let result
  if (body.response_format.json_schema.schema.properties.design) {
    result = {
      labels: '',
      confidence: 'medium',
      observation: 'Development fixture with two objects and a platform.',
      design: [
        { shape: 'disc', x1: 165, y1: 170, x2: 265, y2: 320, label: '2 kg' },
        { shape: 'block', x1: 430, y1: 260, x2: 520, y2: 420, label: '4 kg' },
        { shape: 'platform', x1: 40, y1: 720, x2: 970, y2: 760, label: '' },
      ],
    }
  } else result = { answer: 'Development fixture for the online tutor contract.', changes: [] }
  return Response.json({ choices: [{ message: { content: JSON.stringify(result) } }] })
}
