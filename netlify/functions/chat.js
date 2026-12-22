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

async function complete(provider, messages, maxTokens) {
  const key = process.env[provider.key];
  if (!key) throw new Error('Provider unavailable');
  const response = await fetch(provider.url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
    body: JSON.stringify({ model: provider.model, messages, max_tokens: maxTokens }),
    signal: AbortSignal.timeout(20000)
  });
  if (!response.ok) throw new Error(`${provider.name} returned ${response.status}`);
  const data = await response.json();
  const text = data.choices?.[0]?.message?.content;
  if (!text) throw new Error('Empty model response');
  return text;
}
function parseJson(text) {
  return JSON.parse(text.replace(/^\s*```(?:json)?\s*|\s*```\s*$/g, '').trim());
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
    review = { status: 'unavailable', provider: primary.name };
    for (const provider of available.filter(p => p.name !== primary.name)) {
      try {
        const original = parseJson(draft);
        const response = await complete(provider, [
          ...messages,
          { role: 'assistant', content: draft },
          { role: 'user', content: 'Review the draft against the original passage. Return JSON only with corrected (the complete eight-field translation object) and flags (an array of concise disagreements or uncertainties). Check grammar, terminology and vowel marks. Avoid inventing information.' }
        ], maxTokens);
        const checked = parseJson(response);
        if (!checked.corrected?.translation || !Array.isArray(checked.flags)) throw new Error('Incomplete review');
        review = { status: 'reviewed', provider: primary.name, reviewer: provider.name, draft: original, reviewed: checked.corrected, flags: checked.flags };
        draft = JSON.stringify(checked.corrected);
        break;
      } catch { /* Keep the draft if another reviewer is unavailable. */ }
    }
  }
  return reply({ content: [{ type: 'text', text: draft }], ...(review ? { review } : {}) });
};
