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
  assert.equal(JSON.parse(result.content[0].text).translation, 'Draft')
  assert.equal(result.review.reviewed.translation, 'Review')
  assert.deepEqual(result.review.flags, ['Check wording', 'Translation wording differs. Verify both versions against the passage.'])
  assert.equal(result.review.draft.translation, 'Draft')
})

test('reports a rate-limited reviewer and keeps the draft', async t => {
  const keys = ['GROQ_API_KEY', 'GEMINI_API_KEY', 'OPENROUTER_API_KEY']
  const old = Object.fromEntries(keys.map(k => [k, process.env[k]]))
  t.after(() => { for (const [k,v] of Object.entries(old)) { if (v === undefined) delete process.env[k]; else process.env[k] = v } })
  process.env.GROQ_API_KEY = 'test'; process.env.GEMINI_API_KEY = 'test'; delete process.env.OPENROUTER_API_KEY
  t.mock.method(globalThis, 'fetch', async (url, options) => url.includes('groq') && JSON.parse(options.body).model !== 'qwen/qwen3.8-27b' ?
    { ok: true, json: async () => ({ choices: [{ message: { content: '{"translation":"Draft"}' } }] }) } : { ok: false, status: 429 })
  const result = JSON.parse((await handler(event({ review: true }))).body)
  assert.equal(result.review.reason, 'review_failed')
  assert.deepEqual(result.review.attempts, [{ provider: 'Gemini', reason: 'rate_limited' }, { provider: 'Groq Qwen', reason: 'rate_limited' }])
  assert.equal(JSON.parse(result.content[0].text).translation, 'Draft')
})

test('uses a distinct Groq model when no other reviewer is available', async t => {
  const keys = ['GROQ_API_KEY', 'GEMINI_API_KEY', 'OPENROUTER_API_KEY']
  const old = Object.fromEntries(keys.map(k => [k, process.env[k]]))
  t.after(() => { for (const [k,v] of Object.entries(old)) { if (v === undefined) delete process.env[k]; else process.env[k] = v } })
  process.env.GROQ_API_KEY = 'test'; delete process.env.GEMINI_API_KEY; delete process.env.OPENROUTER_API_KEY
  t.mock.method(globalThis, 'fetch', async (_url, options) => {
    const body = JSON.parse(options.body)
    const model = body.model
    if (model === 'qwen/qwen3.8-27b') {
      assert.equal(body.response_format.type, 'json_schema')
      assert.equal(body.response_format.json_schema.strict, true)
    }
    return { ok: true, json: async () => ({ choices: [{ message: { content: JSON.stringify(
      model === 'qwen/qwen3.8-27b' ? { translation: 'Reviewed', flags: [] } : { translation: 'Draft' }
    ) } }] }) }
  })
  const result = JSON.parse((await handler(event({ review: true }))).body)
  assert.equal(result.review.reviewer, 'Groq Qwen')
  assert.equal(result.review.status, 'reviewed')
  assert.equal(JSON.parse(result.content[0].text).translation, 'Draft')
  assert.equal(result.review.reviewed.translation, 'Reviewed')
})

test('applies compact reviewer corrections without losing other fields', async t => {
  const keys = ['GROQ_API_KEY', 'GEMINI_API_KEY', 'OPENROUTER_API_KEY']
  const old = Object.fromEntries(keys.map(k => [k, process.env[k]]))
  t.after(() => { for (const [k,v] of Object.entries(old)) { if (v === undefined) delete process.env[k]; else process.env[k] = v } })
  process.env.GROQ_API_KEY = 'test'; process.env.GEMINI_API_KEY = 'test'; delete process.env.OPENROUTER_API_KEY
  t.mock.method(globalThis, 'fetch', async url => ({ ok: true, json: async () => ({ choices: [{ message: {
    content: JSON.stringify(url.includes('groq') ? { translation: 'Draft', source: 'Nahw' } :
      { translation: 'Corrected', irab: [], flags: ['Check the term'] })
  } }] }) }))
  const result = JSON.parse((await handler(event({ review: true }))).body)
  const answer = JSON.parse(result.content[0].text)
  assert.equal(answer.translation, 'Draft')
  assert.equal(answer.source, 'Nahw')
  assert.equal(result.review.reviewed.translation, 'Corrected')
  assert.ok(result.review.flags.some(f => f.includes('Verify both versions')))
  assert.equal(result.review.status, 'reviewed')
})
