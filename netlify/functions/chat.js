// Providers are selected by availability. Paid model IDs are never selected by default.
const providers = [
  {
    name: 'Groq', key: 'GROQ_API_KEY', model: 'openai/gpt-oss-120b',
    url: 'https://api.groq.com/openai/v1/chat/completions'
  },
  {
    name: 'Gemini', key: 'GEMINI_API_KEY', model: 'gemini-3.5-flash-lite',
    url: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions'
  },
  {
    name: 'OpenRouter', key: 'OPENROUTER_API_KEY', model: 'openrouter/free',
    url: 'https://openrouter.ai/api/v1/chat/completions'
  }
];
// A different model on Groq can review when another provider is unavailable.
// Both Groq models share the provider's quota.
const groqReviewer = {
  name: 'Groq Qwen', key: 'GROQ_API_KEY', model: 'qwen/qwen3.8-27b',
  url: 'https://api.groq.com/openai/v1/chat/completions'
};
const stringField = { type: 'string' };
const objectSchema = properties => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false });
const reviewSchema = objectSchema({
  translation: stringField,
  explanation: stringField,
  terms: { type: 'array', items: objectSchema({ arabic: stringField, transliteration: stringField, meaning: stringField }) },
  irab: { type: 'array', items: objectSchema({ word: stringField, role: stringField, state: stringField, explanation: stringField }) },
  flags: { type: 'array', items: stringField }
});

async function complete(provider, messages, maxTokens) {
  const key = process.env[provider.key];
  if (!key) throw new Error('Provider unavailable');
  const response = await fetch(provider.url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model: provider.model, messages, max_tokens: maxTokens,
      ...(provider === groqReviewer ? {
        reasoning_effort: 'none',
        response_format: { type: 'json_schema', json_schema: { name: 'translation_review', strict: true, schema: reviewSchema } }
      } : {})
    }),
    signal: AbortSignal.timeout(20000)
  });
  if (!response.ok) {
    const error = new Error('Provider request failed');
    error.kind = response.status === 429 ? 'rate_limited' : 'provider_error';
    throw error;
  }
  const data = await response.json();
  const text = data.choices?.[0]?.message?.content;
  if (!text) throw new Error('Empty model response');
  return text;
}
function parseJson(text) {
  return JSON.parse(text.replace(/^\s*```(?:json)?\s*|\s*```\s*$/g, '').trim());
}
function failureKind(error) {
  if (error?.kind) return error.kind;
  if (error?.name === 'TimeoutError' || error?.name === 'AbortError') return 'timeout';
  if (error instanceof SyntaxError) return 'invalid_json';
  return 'provider_error';
}
function applyReview(original, checked) {
  if (checked.corrected?.translation) return checked.corrected;
  if (typeof checked.translation !== 'string' || !checked.translation.trim()) throw new SyntaxError('Incomplete review');
  const result = { ...original, translation: checked.translation };
  for (const field of ['explanation', 'studyTip']) {
    if (typeof checked[field] === 'string' && checked[field].trim()) result[field] = checked[field];
  }
  for (const field of ['terms', 'irab']) {
    if (Array.isArray(checked[field])) result[field] = checked[field].slice(0, field === 'irab' ? 3 : 5);
  }
  return result;
}
function reply(data, statusCode = 200) {
  return { statusCode, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) };
}
export const handler = async (event) => {
  if (event.httpMethod !== 'POST') return reply({ error: 'Method not allowed' }, 405);
  let body;
  try { body = JSON.parse(event.body || '{}'); } catch { return reply({ error: 'Invalid request' }, 400); }
  if (!Array.isArray(body.messages) || !body.messages.length) return reply({ error: 'Messages are required' }, 400);
  const messages = [
    ...(body.system ? [{ role: 'system', content: String(body.system) }] : []),
    ...body.messages
  ];
  const maxTokens = Math.min(2000, Math.max(256, Number(body.max_tokens) || 1200));
  const available = providers.filter(p => process.env[p.key]);
  let draft, primary;
  for (const provider of available) {
    try { draft = await complete(provider, messages, maxTokens); primary = provider; break; }
    catch { /* Try the next configured provider. */ }
  }
  if (!draft) return reply({ error: 'No model is available. Check provider availability and try again later.' });
  let review;
  if (body.review) {
    const attempts = [];
    review = { status: 'unavailable', provider: primary.name, reason: 'no_alternate', attempts };
    let original;
    try { original = parseJson(draft); }
    catch { review.reason = 'invalid_draft'; }
    const reviewers = available.filter(p => p.name !== primary.name);
    if (primary.name === 'Groq') reviewers.push(groqReviewer);
    for (const provider of original ? reviewers : []) {
      try {
        const response = await complete(provider, [
          { role: 'system', content: 'Review a classical Arabic translation against the supplied passage. Return JSON only with translation (complete corrected translation), explanation (short), terms (up to 5 objects with arabic, transliteration, meaning), irab (up to 3 corrected entries with word, role, state, explanation), and flags (short disagreements or uncertainties). Keep the response concise. Preserve the source meaning and technical terms. An imperative such as اعلم is built on sukun. In Hikmah, distinguish the substrate from the form inhering in it. Omit uncertain grammatical labels.' },
          { role: 'user', content: JSON.stringify({ passage: body.messages.filter(m => m.role === 'user').map(m => m.content).join('\n'), draft: original, instructions: String(body.system || '') }) }
        ], Math.min(maxTokens, 1600));
        const checked = parseJson(response);
        if (!Array.isArray(checked.flags)) throw new SyntaxError('Incomplete review');
        const corrected = applyReview(original, checked);
        const flags = checked.flags.filter(f => typeof f === 'string').slice(0, 5);
        if (corrected.translation.trim() !== original.translation?.trim()) {
          flags.push('Translation wording differs. Verify both versions against the passage.');
        }
        review = { status: 'reviewed', provider: primary.name, reviewer: provider.name, draft: original, reviewed: corrected, flags };
        break;
      } catch (error) {
        attempts.push({ provider: provider.name, reason: failureKind(error) });
        review.reason = 'review_failed';
      }
    }
  }
  return reply({ content: [{ type: 'text', text: draft }], ...(review ? { review } : {}) });
};
