import test from 'node:test'
import assert from 'node:assert/strict'
import { handler } from '../netlify/functions/chat.js'

function event(extra = {}) {
  return { httpMethod: 'POST', body: JSON.stringify({ messages: [{ role: 'user', content: 'Test passage' }], ...extra }) }
}
test('rejects invalid requests', async () => {
  assert.equal((await handler({ httpMethod: 'GET' })).statusCode, 405)
  assert.equal((await handler({ httpMethod: 'POST', body: '{' })).statusCode, 400)
  assert.equal((await handler({ httpMethod: 'POST', body: '{}' })).statusCode, 400)
})
test('falls back and retains the draft when review is unavailable', async t => {
  const old = { GROQ_API_KEY: process.env.GROQ_API_KEY, GEMINI_API_KEY: process.env.GEMINI_API_KEY, OPENROUTER_API_KEY: process.env.OPENROUTER_API_KEY }
  t.after(() => { for (const [key,value] of Object.entries(old)) { if (value === undefined) delete process.env[key]; else process.env[key] = value } })
  process.env.GROQ_API_KEY = 'test'; process.env.GEMINI_API_KEY = 'test'; delete process.env.OPENROUTER_API_KEY
  t.mock.method(globalThis, 'fetch', async url => url.includes('groq') ? { ok: false, status: 429 } :
    { ok: true, json: async () => ({ choices: [{ message: { content: '{"translation":"Example"}' } }] }) })
  const result = JSON.parse((await handler(event({ review: true }))).body)
  assert.equal(JSON.parse(result.content[0].text).translation, 'Example')
  assert.equal(result.review.status, 'unavailable')
  assert.equal(result.review.provider, 'Gemini')
})
test('returns reviewed output and flags', async t => {
  const old = { GROQ_API_KEY: process.env.GROQ_API_KEY, GEMINI_API_KEY: process.env.GEMINI_API_KEY, OPENROUTER_API_KEY: process.env.OPENROUTER_API_KEY }
  t.after(() => { for (const [key,value] of Object.entries(old)) { if (value === undefined) delete process.env[key]; else process.env[key] = value } })
  process.env.GROQ_API_KEY = 'test'; process.env.GEMINI_API_KEY = 'test'; delete process.env.OPENROUTER_API_KEY
  t.mock.method(globalThis, 'fetch', async url => ({ ok: true, json: async () => ({
    choices: [{ message: { content: JSON.stringify(url.includes('groq') ? { translation: 'Draft' } : { corrected: { translation: 'Review' }, flags: ['Check wording'] }) } }]
  }) }))
  const result = JSON.parse((await handler(event({ review: true }))).body)
  assert.equal(JSON.parse(result.content[0].text).translation, 'Review')
  assert.deepEqual(result.review.flags, ['Check wording'])
  assert.equal(result.review.draft.translation, 'Draft')
})
