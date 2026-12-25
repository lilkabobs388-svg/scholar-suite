const providers = [
  { id: 'groq', name: 'Groq', key: 'TRANSLATOR_GROQ_API_KEY', model: 'openai/gpt-oss-120b', url: 'https://api.groq.com/openai/v1/chat/completions' },
  { id: 'gemini', name: 'Gemini', key: 'TRANSLATOR_GEMINI_API_KEY', model: 'gemini-3.5-flash-lite', url: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions' },
  { id: 'cohere', name: 'Cohere · Command A Translate', key: 'TRANSLATOR_COHERE_API_KEY', model: 'command-a-translate-08-2025', url: 'https://api.cohere.com/v2/chat', format: 'cohere' },
  { id: 'openrouter', name: 'OpenRouter · Free Router', key: 'TRANSLATOR_OPENROUTER_API_KEY', model: 'openrouter/free', url: 'https://openrouter.ai/api/v1/chat/completions' }
];
const PROVIDER_TIMEOUT_MS = 14000;
const reply = (data, statusCode = 200) => ({ statusCode, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });

async function translate(provider, passage, instructions) {
  const key = process.env[provider.key];
  if (!key) return { id: provider.id, name: provider.name, status: 'not_configured' };
  try {
    const messages = [
        { role: 'system', content: instructions },
        { role: 'user', content: passage }
      ];
    const response = await fetch(provider.url, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      body: JSON.stringify({ model: provider.model, max_tokens: 5000, messages }),
      // Netlify's 20-second response-header window is shorter than the function's
      // 60-second execution cap. Bound each parallel provider call so one stalled
      // model becomes a per-provider timeout instead of a whole-request 502.
      signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS)
    });
    if (!response.ok) {
      const status = response.status === 429 ? 'rate_limited' : response.status === 401 ? 'invalid_key' : response.status === 403 ? 'access_denied' : [404, 422].includes(response.status) ? 'model_unavailable' : 'provider_error';
      return { id: provider.id, name: provider.name, status, httpStatus: response.status };
    }
    const data = await response.json();
    const choice = data.choices?.[0];
    const content = provider.format === 'cohere'
      ? data.message?.content?.filter(part => part.type === 'text').map(part => part.text).join('')
      : choice?.message?.content;
    if (typeof content !== 'string' || !content.trim()) return { id: provider.id, name: provider.name, status: 'empty_response' };
    const finish = provider.format === 'cohere' ? data.finish_reason : choice?.finish_reason;
    return { id: provider.id, name: provider.name, model: data.model || provider.model, status: ['stop', 'COMPLETE'].includes(finish) ? 'complete' : 'possibly_incomplete', content };
  } catch (error) {
    return { id: provider.id, name: provider.name, status: error?.name === 'TimeoutError' || error?.name === 'AbortError' ? 'timeout' : 'provider_error' };
  }
}

export const handler = async event => {
  if (event.httpMethod !== 'POST') return reply({ error: 'Method not allowed' }, 405);
  let body;
  try { body = JSON.parse(event.body || '{}'); } catch { return reply({ error: 'Invalid request body' }, 400); }
  if (typeof body.passage !== 'string' || !body.passage.trim()) return reply({ error: 'Enter an Arabic passage to translate.' }, 400);
  if (body.passage.length > 24000) return reply({ error: 'This passage is too long for a comparison. Please split it into shorter sections.' }, 413);
  if (typeof body.instructions !== 'string' || body.instructions.length > 16000) return reply({ error: 'Translation instructions are missing or invalid.' }, 400);
  const results = await Promise.all(providers.map(provider => translate(provider, body.passage, body.instructions)));
  return reply({ results });
};
