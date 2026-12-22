# Scholar Suite

A mobile-first study desk for classical Arabic and Dars-e-Nizami texts. Built with React, Vite, Tailwind CSS, Framer Motion and a Netlify Function.

## Running locally

Use a current Node.js release supported by Vite 8. Run `npm ci`, then `npm run dev` for the interface. The Netlify function requires a Netlify local development environment or a deployed Netlify site for AI requests. Run `npm run lint`, `npm test` and `npm run build` to verify the source.

## Workspace

- **Translate** supports all study subjects, Arabic and English directions, English or Urdu explanations, an eight-field Arabic translation response, optional second-model review, comparison, definitions below the translation, history, bookmarks, image cards and printing to PDF. Choose a subject or let the model identify it.
- **Passage vocabulary** shows the full passage beside the translator on wider screens and below the input on phones. Select unfamiliar words to add contextual meanings and grammar details to Study.
- **Research** creates notes from pasted material or matching library pages.
- **Library** imports text-layer PDFs, keeps page numbers, retrieves matching excerpts and saves excerpt highlights. Scanned PDFs require OCR before import. Existing library entries without page metadata remain readable but cannot provide reliable page citations.
- **Saved** searches history and vocabulary and stores personal notes.
- **Study** creates meaning and available i’rab cards from saved translations. Review intervals increase after successful recall. The subject study helper generates questions from a chosen subject and your own practice request, using matching saved work when available.
- **Planner** tracks subjects and topics and can request suggestions.
- **Offline** caches the built interface and local content after the first successful online visit. AI requests require a connection. Browser storage is device-specific and may be evicted.

## Model routing

The function tries Groq, Gemini and OpenRouter in that order when available. A requested review uses a different available provider and returns the draft, corrected answer and uncertainty flags. If review fails, the draft remains available. The reviewer can still make mistakes, so check scholarly claims against the text.

No existing credentials were replaced or tested against live accounts. The project does not include credentials. Provider availability and billing depend on the account and model.

## Provider research

Terms checked in December 2026. Recheck before relying on a free allowance.

- [Gemini pricing](https://ai.google.dev/gemini-api/docs/pricing) and [rate limits](https://ai.google.dev/gemini-api/docs/rate-limits) vary by model and project.
- [OpenRouter free models](https://openrouter.ai/collections/free-models) have request limits. The free router can select different models.
- [Mistral usage limits](https://docs.mistral.ai/admin/billing-usage/usage-limits/) describe Free mode as having no API usage included.
- [Cerebras rate limits](https://inference-docs.cerebras.ai/support/rate-limits) describe a time-limited credit trial.
- [Hugging Face inference pricing](https://huggingface.co/docs/inference-providers/en/pricing) describes limited included credits and metered usage beyond them.

Mistral, Cerebras and Hugging Face are research candidates and are not enabled in the router.

## Limitations

PDF extraction depends on the document’s text layer and reading order. There is no built-in OCR. Page retrieval uses normalized keyword matching and can miss relevant passages. Word details and review flags are model-generated. Existing live deployment behavior and real provider responses have not been verified in this local build.
