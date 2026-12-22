# Live deployment check

The public site at https://scholar-suite.netlify.app/ returned HTTP 200. Three POST requests to /api/chat returned HTTP 200 with model text. The requested review metadata was absent, so these requests did not establish that the second-model checker ran.

## Initial format

All three model responses were incomplete JSON. The responses ended inside word-by-word or grammatical analysis fields. A compact prompt was then tested against the same endpoint and returned valid JSON for all three passages.

## Quality observations

- Usool produced a plausible main rule but mistranslated the final reference to preventing going out and appearing publicly. The output also introduced an unsupported marital bond.
- Hikmah rendered the main conclusion, but confused the substrate and the inhering form in its terminology. Its explanation introduced an indivisible substrate without support from this excerpt.
- Nahw conveyed the broad division, but the i’rab examples included unreliable labels. Its wording on a single meaning needs the clarification in the Nahw benchmark.

These are observations from one response per prompt and passage. Model output can vary. The deployed site was tested independently of the local source changes.

## Local changes

The translator now asks for a compact eight-field response, limits secondary analyses and retries once after an unreadable response. Individual vocabulary lookup remains available in the passage panel. Live deployment of these changes and verification of the checker remain pending.

The exact revised prompt was also exercised against the live endpoint. One run returned valid JSON for Hikmah and Nahw and incomplete JSON for Usool. A later Usool request returned valid JSON. Further requests encountered Groq's 8,000-token-per-minute limit. The retry path itself still needs deployment and end-to-end verification.
