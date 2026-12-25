# Scholar Suite

A mobile-first study desk for classical Arabic and Dars-e-Nizami texts. Built with React, Vite, Tailwind CSS, Framer Motion and a Netlify Function.

## Running locally

Use a current Node.js release supported by Vite 8. Run `npm ci`, then `npm run dev` for the interface. The Netlify function requires a Netlify local development environment or a deployed Netlify site for AI requests. Run `npm run lint`, `npm test` and `npm run build` to verify the source.

## Workspace

- **Translate** is a translation-only comparison lab. It sends the same Arabic passage and custom translation rules independently to Groq, Gemini, Cohere and OpenRouter, then shows each output separately for a user rating from 1 to 5 and an optional note. It does not route one provider’s request through another provider or invoke the app’s reviewer. Ratings and notes are stored in this browser only.
- **Passage vocabulary** shows the full passage beside the translator on wider screens and below the input on phones. Select unfamiliar words to add contextual meanings and grammar details to Study.
- **Research** creates notes from pasted material or matching library pages.
- **Library** imports text-layer PDFs, keeps page numbers, retrieves matching excerpts and saves excerpt highlights. Scanned PDFs require OCR before import. Existing library entries without page metadata remain readable but cannot provide reliable page citations.
- **Saved** searches history and vocabulary and stores personal notes.
- **Study** creates meaning and available i’rab cards from saved translations. Review intervals increase after successful recall. The subject study helper generates questions from a chosen subject and your own practice request, using matching saved work when available.
- **Planner** tracks subjects and topics and can request suggestions.
- **Offline** caches the built interface and local content after the first successful online visit. AI requests require a connection. Browser storage is device-specific and may be evicted.

## Translation keys and other AI features

The translation comparison uses its own `/api/translate` Netlify Function and three independent credentials. Configure these environment variables in Netlify under **Site configuration → Environment variables**, with Functions access enabled, then redeploy:

- `TRANSLATOR_GROQ_API_KEY`
- `TRANSLATOR_GEMINI_API_KEY`
- `TRANSLATOR_COHERE_API_KEY`

For local Netlify development, put the same names in an ignored `.env.local` file at the project root. Never put keys in the browser, source files, or chat. These names are read only by `netlify/functions/translate.js`; the existing Research, Library and Planner API route continues using its existing provider variables. A missing translation key disables only its matching comparison card. Cohere’s Command A Translate trial key is limited to 1,000 calls per month and 20 requests per minute; long outputs can be limited by the model’s documented output window.

Other AI features continue to use the existing `/api/chat` function and its existing provider settings. The translation comparison does not call that function.

No existing credentials were replaced or tested against live accounts. The project does not include credentials. Provider availability and billing depend on the account and model.

## Provider research

Terms checked in December 2026. Recheck before relying on a free allowance.

- [Gemini pricing](https://ai.google.dev/gemini-api/docs/pricing) and [rate limits](https://ai.google.dev/gemini-api/docs/rate-limits) vary by model and project.
- [OpenRouter free models](https://openrouter.ai/collections/free-models) have request limits. The free router can select different models.
- [Mistral usage limits](https://docs.mistral.ai/admin/billing-usage/usage-limits/) describe Free mode as having no API usage included.
- [Cerebras rate limits](https://inference-docs.cerebras.ai/support/rate-limits) describe a time-limited credit trial.
- [Hugging Face inference pricing](https://huggingface.co/docs/inference-providers/en/pricing) describes limited included credits and metered usage beyond them.

OpenRouter is enabled for translation comparisons through its free-model router, which may select different underlying models. Cerebras and Hugging Face are research candidates and are not enabled in the router.

## Limitations

PDF extraction depends on the document’s text layer and reading order. There is no built-in OCR. Page retrieval uses normalized keyword matching and can miss relevant passages. Word details and review flags are model-generated. Existing live deployment behavior and real provider responses have not been verified in this local build.

