import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import * as pdfjs from 'pdfjs-dist';
import worker from 'pdfjs-dist/build/pdf.worker.mjs?url';
import { callClaude, useBookLibrary } from './App.jsx';
import './desk.css';
import { translationRules } from './translationRules.js';

pdfjs.GlobalWorkerOptions.workerSrc = worker;
const tabs = ['Translate', 'Research', 'Library', 'Saved', 'Study', 'Planner'];
const symbols = ['文', '✎', '▤', '♡', '◇', '▦'];
const read = (key, fallback) => {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
};
function useStore(key, fallback) {
  const [value, setValue] = useState(() => read(key, fallback));
  useEffect(() => {
    try { localStorage.setItem(key, JSON.stringify(value)); }
    catch { window.alert('Local storage is full. Your latest changes could not be saved.'); }
  }, [key, value]);
  return [value, setValue];
}
function IconNav({ tab, setTab }) {
  return <nav className="desk-nav" aria-label="Workspace">
    {tabs.map((t, i) => <button key={t} className={tab === t ? 'selected' : ''} onClick={() => setTab(t)} aria-current={tab === t ? 'page' : undefined}><span aria-hidden="true">{symbols[i]}</span>{t}</button>)}
  </nav>;
}
function SubjectPicker({ subjects, setSubjects, subject, setSubject }) {
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  function add() {
    const clean = name.trim();
    if (!clean) return;
    if (!subjects.some(s => s.name.toLowerCase() === clean.toLowerCase())) {
      setSubjects(old => [...old, { id: crypto.randomUUID(), name: clean, topics: [] }]);
    }
    setSubject(clean); setName(''); setAdding(false);
  }
  return <div className="subject-picker"><label>Subject <select value={subject} onChange={e => setSubject(e.target.value)}>
    <option value="">Detect automatically</option>{subjects.map(s => <option key={s.id} value={s.name}>{s.name}</option>)}
  </select></label><button onClick={() => setAdding(!adding)}>{adding ? 'Cancel' : '+ Subject'}</button>
    {adding && <div className="actions"><input className="search" value={name} onChange={e => setName(e.target.value)} placeholder="Subject name" /><button onClick={add}>Add</button></div>}
  </div>;
}
function TranslationLab() {
  const [passage, setPassage] = useState('');
  const [results, setResults] = useState([]);
  const [ratings, setRatings] = useStore('ss-translation-ratings', {});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function run() {
    if (!passage.trim() || busy) return;
    setBusy(true); setError(''); setResults([]);
    try {
      const response = await fetch('/api/translate', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passage: passage.trim(), instructions: translationRules })
      });
      const responseText = await response.text();
      let data;
      try { data = JSON.parse(responseText); }
      catch { throw new Error(`Translation service returned an invalid response (HTTP ${response.status}, ${response.headers.get('content-type') || 'unknown content type'}).`); }
      if (!response.ok) throw new Error(data.error || `The comparison request failed (HTTP ${response.status}).`);
      setResults(Array.isArray(data.results) ? data.results : []);
    } catch (e) { setError(e.message || 'Could not reach the translation service.'); }
    finally { setBusy(false); }
  }
  const statusText = { not_configured: 'Key not configured in Netlify yet.', rate_limited: 'Provider rate limit reached. Try later.', invalid_key: 'Provider rejected this API key (HTTP 401). Check that the key is active and copied correctly.', access_denied: 'Provider denied API access for this key (HTTP 403).', model_unavailable: 'Provider could not use this model (HTTP 404 or 422). Check model access.', provider_error: 'Provider request failed.', timeout: 'Provider took too long to respond.', empty_response: 'Provider returned an empty translation.', possibly_incomplete: 'The response may have been cut off; check its ending.' };
  return <section>
    <div className="eyebrow">TRANSLATION COMPARISON</div><h1>Translate and compare</h1>
    <p className="intro">One passage, four independent translations, all following your translation instructions. Rate each result to help choose the best fit.</p>
    <div className="paper">
      <label htmlFor="translation-passage" className="eyebrow">ARABIC PASSAGE</label>
      <textarea id="translation-passage" className="arabic" dir="rtl" value={passage} onChange={e => setPassage(e.target.value)} placeholder="أدخل النص العربي هنا…" />
      <div className="actions"><span className="hint">Each provider runs independently.</span><button className="primary" disabled={busy || !passage.trim()} onClick={run}>{busy ? 'Translating…' : 'Translate with all four'}</button></div>
    </div>
    {error && <p role="alert">{error}</p>}
    {busy && <div className="translation-comparison">{['Groq', 'Gemini', 'Cohere · Command A Translate', 'OpenRouter · Free Router'].map(name => <div className="paper" key={name}><div className="eyebrow">{name.toUpperCase()}</div><div className="skeleton" /><div className="skeleton" /></div>)}</div>}
    {!busy && results.length > 0 && <div className="translation-comparison">{results.map(item => <article className="paper comparison-card" key={item.id}>
      <div className="eyebrow">{item.name.toUpperCase()}{item.model ? ` · ${item.model}` : ''}</div>
      {item.content ? <>
        <div className="reading translation-output" dir="auto">{item.content}</div>
        {item.status === 'possibly_incomplete' && <p className="hint" role="status">{statusText[item.status]}</p>}
        <div className="rating" aria-label={`Rate ${item.name} translation`}><span>Your rating</span>{[1,2,3,4,5].map(n => <button key={n} className={ratings[item.id]?.score === n ? 'selected-rating' : ''} aria-label={`${n} out of 5`} aria-pressed={ratings[item.id]?.score === n} onClick={() => setRatings(old => ({ ...old, [item.id]: { ...old[item.id], score: n } }))}>{n}★</button>)}</div>
        <label className="rating-note">Optional note<textarea value={ratings[item.id]?.note || ''} onChange={e => setRatings(old => ({ ...old, [item.id]: { ...old[item.id], note: e.target.value } }))} placeholder="What worked or needs improvement?" /></label>
      </> : <p role="status" className="hint">{statusText[item.status] ? `${statusText[item.status]}${item.status === 'provider_error' && item.httpStatus ? ` (HTTP ${item.httpStatus})` : ''}` : 'No result available.'}</p>}
    </article>)}</div>}
    {results.length === 0 && !busy && <p className="hint">Results will appear here after you request a comparison.</p>}
  </section>;
}

function normalize(s) { return s.toLowerCase().replace(/[\u064B-\u065F\u0670]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي'); }
function excerpt(text, words) {
  const parts = text.match(/[\s\S]{1,3500}/g) || [];
  return parts.map(part => ({ part, score: words.reduce((n,w) => n + Number(normalize(part).includes(w)), 0) }))
    .sort((a,b) => b.score-a.score)[0]?.part || '';
}
function Library({ library, addBook, removeBook }) {
  const [selected, setSelected] = useState('');
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  const [citations, setCitations] = useState([]);
  const [progress, setProgress] = useState('');
  const [busy, setBusy] = useState(false);
  const [highlights, setHighlights] = useStore('ss-highlights', []);
  const book = library.find(b => b.id === selected);
  async function upload(file) {
    if (!file) return;
    setProgress('Opening PDF…');
    try {
      const pdf = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
      const pages = [];
      for (let i=1; i<=pdf.numPages; i++) {
        setProgress(`Reading page ${i} of ${pdf.numPages}…`);
        const content = await (await pdf.getPage(i)).getTextContent();
        pages.push({ page: i, text: content.items.map(x => x.str || '').join(' ').trim() });
      }
      const text = pages.map(p => p.text).join('\n\n').trim();
      if (!text) { setProgress('This PDF has no readable text layer. Use an OCR version and upload it again.'); return; }
      const added = addBook(file.name, text, pages); setSelected(added.id); setProgress('Book added.');
      await pdf.destroy();
    } catch (e) { setProgress('Could not read PDF: ' + e.message); }
  }
  async function ask() {
    if (!book || !question.trim()) return;
    const words = normalize(question).split(/\s+/).filter(w => w.length > 2);
    const pages = (book.pages || [{ page: null, text: book.text }])
      .map(p => ({ ...p, score: words.reduce((n,w) => n + (normalize(p.text).includes(w) ? 1 : 0), 0) }))
      .sort((a,b) => b.score-a.score).filter(p => p.score > 0).slice(0, 3)
      .map(p => ({ ...p, text: excerpt(p.text, words) }));
    if (!pages.length) { setAnswer('No matching passage found. Try a word from the book.'); setCitations([]); return; }
    setBusy(true); setAnswer(''); setCitations(pages);
    try {
      const response = await callClaude([{ role:'user', content: question + '\n\n' + pages.map(p => `Page ${p.page ?? 'unknown'}: ${p.text.slice(0,4500)}`).join('\n\n') }], 'Answer using only the supplied book excerpts. Cite page numbers where available. State when evidence is insufficient.', 1200);
      setAnswer(response);
    } catch (e) { setAnswer(e.message); } finally { setBusy(false); }
  }
  return <section><div className="eyebrow">YOUR BOOKSHELF</div><h1>Library</h1><p className="intro">Keep your texts close and consult passages by page.</p>
    <div className="paper"><label className="upload">Add a PDF <input type="file" accept="application/pdf,.pdf" onChange={e => upload(e.target.files?.[0])} /></label>
      {progress && <p role="status">{progress}</p>}
      {library.length === 0 && <p className="hint">Your library is empty.</p>}
      {library.map(b => <div className="book-row" key={b.id}><button onClick={() => { setSelected(b.id); setAnswer(''); setCitations([]); }}>{b.name}</button><button onClick={() => { if (window.confirm('Remove this book from the library?')) { removeBook(b.id); if (selected === b.id) setSelected(''); } }}>Remove</button></div>)}
    </div>
    {book && <div className="paper"><h2>Ask this book</h2><p>{book.name}</p><textarea value={question} onChange={e => setQuestion(e.target.value)} placeholder="Ask about a topic or phrase in the text…" /><button className="primary" disabled={busy || !question.trim()} onClick={ask}>{busy ? 'Reading…' : 'Find an answer'}</button>
      {answer && <p className="reading">{answer}</p>}
      {citations.map((p,i) => <details key={i}><summary>Source · {p.page ? `page ${p.page}` : 'legacy text'}</summary><p className="arabic" dir="auto">{p.text}</p><button onClick={() => setHighlights(old => [...old, { book: book.name, page: p.page, text: window.getSelection()?.toString().trim() || p.text }])}>Save highlight</button></details>)}
    </div>}
    {highlights.length > 0 && <div className="paper"><h2>Highlights</h2>{highlights.map((h,i) => <details key={i}><summary>{h.book} · {h.page ?? 'unknown page'}</summary><p dir="auto">{h.text}</p></details>)}</div>}
  </section>;
}
function Saved({ entries, setEntries }) {
  const [query, setQuery] = useState('');
  const filtered = entries.filter(e => JSON.stringify(e).toLowerCase().includes(query.toLowerCase()));
  return <section><div className="eyebrow">READING JOURNAL</div><h1>Saved work</h1><p className="intro">Search translations and vocabulary, and add your own notes.</p>
    <input className="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Search saved work" />
    {!filtered.length && <div className="paper">No saved items found.</div>}
    {filtered.map(e => <article className="paper" key={e.id}><div className="eyebrow">{e.vocabulary ? 'VOCABULARY' : 'TRANSLATION'} · {new Date(e.date).toLocaleDateString()}</div>
      <h2 dir="auto">{e.vocabulary?.arabic || e.input}</h2><p dir="auto">{e.vocabulary?.meaning || e.vocabulary?.english || e.result?.translation}</p>
      <textarea value={e.notes || ''} onChange={ev => setEntries(old => old.map(x => x.id === e.id ? { ...x, notes: ev.target.value } : x))} placeholder="Your notes…" />
      <div className="actions"><button onClick={() => setEntries(old => old.map(x => x.id === e.id ? { ...x, bookmarked: !x.bookmarked } : x))}>{e.bookmarked ? '♥ Bookmarked' : '♡ Bookmark'}</button><button onClick={() => { if (window.confirm('Remove this saved item?')) setEntries(old => old.filter(x => x.id !== e.id)); }}>Remove</button></div>
    </article>)}
  </section>;
}
function SubjectPractice({ subjects, entries, setSubjects }) {
  const [request, setRequest] = useState('');
  const [questions, setQuestions] = useState([]);
  const [shown, setShown] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function generate() {
    setBusy(true); setError(''); setQuestions([]); setShown([]);
    try {
      const source = entries.filter(e => e.subject === subject).slice(0,8)
        .map(e => e.vocabulary ? JSON.stringify(e.vocabulary) : (e.input || '') + '\n' + (e.result?.translation || '')).join('\n\n').slice(0,10000);
      const response = await callClaude([{ role:'user', content: JSON.stringify({ subject, request, source }) }],
        'Create 5 short study questions following the student request and subject. Use the supplied source when available. Return only a JSON array of objects with question, answer and explanation strings. State uncertainty and avoid invented facts.', 1400);
      const parsed = JSON.parse(response.replace(/```json|```/g, '').trim());
      if (!Array.isArray(parsed) || !parsed.every(q => typeof q.question === 'string' && typeof q.answer === 'string')) throw new Error('Could not read the questions. Try again.');
      setQuestions(parsed);
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  }
  return <div className="paper"><div className="eyebrow">CUSTOM PRACTICE</div><h2>Subject study helper</h2>
    <SubjectPicker subjects={subjects} setSubjects={setSubjects} subject={subject} setSubject={setSubject} />
    <textarea value={request} onChange={e => setRequest(e.target.value)} placeholder="What would you like to practise? For example, explain a grammatical role or recall a definition." />
    <button className="primary" disabled={busy || !subject || !request.trim()} onClick={generate}>{busy ? 'Preparing…' : 'Generate questions'}</button>
    {error && <p role="alert">{error}</p>}
    {questions.map((q,i) => <article className="practice-question" key={i}><h3>{i+1}. {q.question}</h3>
      <button onClick={() => setShown(old => old.includes(i) ? old.filter(x => x !== i) : [...old,i])}>{shown.includes(i) ? 'Hide answer' : 'Reveal answer'}</button>
      {shown.includes(i) && <p>{q.answer} {q.explanation}</p>}</article>)}
  </div>;
}
function Study({ entries, subjects, setSubjects }) {
  const [schedule, setSchedule] = useStore('ss-schedule', {});
  const [revealed, setRevealed] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [quiz, setQuiz] = useState('meaning');
  const cards = entries.flatMap(e => e.vocabulary ? [{ id: e.id, word: e.vocabulary.arabic, answer: e.vocabulary.meaning || e.vocabulary.english }] :
    (e.result?.wordByWord || []).map((w,i) => ({ id: e.id + ':' + i, word: w.arabic, answer: w.english,
      irab: e.result.irab?.find(r => normalize(r.word || '') === normalize(w.arabic || '')) })));
  const quizCards = quiz === 'irab' ? cards.filter(c => c.irab) : cards;
  const due = quizCards.filter(c => !schedule[quiz + c.id] || schedule[quiz + c.id].due <= now);
  const card = due[0];
  function grade(days) { const time = Date.now(); setSchedule(old => {
    const key = quiz + card.id;
    const interval = days < 1 ? days : Math.max(days, (old[key]?.interval || 1) * 2);
    return { ...old, [key]: { due: time + interval*86400000, interval } };
  }); setNow(time); setRevealed(false); }
  return <section><div className="eyebrow">DAILY REVISION</div><h1>Study mode</h1><p className="intro">Recall the meaning before revealing each card.</p>
    <div className="controls"><select value={quiz} onChange={e => { setQuiz(e.target.value); setRevealed(false); }}><option value="meaning">Word meanings</option><option value="irab">I’rab practice</option></select></div>
    <div className="paper flash">{card ? <><h2 className="arabic">{card.word}</h2>{revealed ? <><p>{quiz === 'irab' ? [card.irab.role, card.irab.state, card.irab.explanation].join(' · ') : card.answer}</p><div className="actions"><button onClick={() => grade(0.01)}>Again</button><button className="primary" onClick={() => grade(3)}>Remembered</button></div></> : <button className="primary" onClick={() => setRevealed(true)}>Reveal answer</button>}</> : <p>No cards due. Save a translation to create cards.</p>}</div>
    <SubjectPractice subjects={subjects} setSubjects={setSubjects} entries={entries} />
  </section>;
}
function ResearchDesk({ initial, library, save }) {
  const [text, setText] = useState(initial || '');
  const [topic, setTopic] = useState('');
  const [bookId, setBookId] = useState('');
  const [language, setLanguage] = useState('English');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function generate() {
    setBusy(true); setError(''); setNotes('');
    try {
      const book = library.find(b => b.id === bookId);
      const words = normalize(topic).split(/\s+/).filter(w => w.length > 2);
      const pages = (book ? book.pages || [{ page: 'unknown', text: book.text }] : []).map(p => ({ ...p, score: words.reduce((n,w) => n + Number(normalize(p.text).includes(w)), 0) }))
        .sort((a,b) => b.score-a.score).filter(p => p.score > 0).slice(0,3);
      if (book && !text.trim() && !pages?.length) throw new Error('No matching pages found. Paste an excerpt or try a topic from the book.');
      const context = text.trim() || pages.map(p => `Page ${p.page}: ${excerpt(p.text, words)}`).join('\n\n');
      const response = await callClaude([{ role:'user', content: `Topic: ${topic}\n\nSource text:\n${context}` }],
        `Make clear Dars-e-Nizami study notes in ${language}. Preserve Arabic and Urdu terminology. Organize according to the actual content, using narrative for stories and lists for classifications. Cite supplied page numbers. Do not invent categories or sources.`, 1600);
      setNotes(response);
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  }
  return <section><div className="eyebrow">RESEARCH DESK</div><h1>Research notes</h1><p className="intro">Turn a passage or book excerpt into structured lesson notes.</p>
    <div className="paper"><div className="controls"><select value={bookId} onChange={e => setBookId(e.target.value)}><option value="">Pasted text</option>{library.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}</select>
      <select value={language} onChange={e => setLanguage(e.target.value)}><option>English</option><option>Urdu</option></select></div>
      <input className="search" value={topic} onChange={e => setTopic(e.target.value)} placeholder="Topic or question" />
      <textarea dir="auto" value={text} onChange={e => setText(e.target.value)} placeholder="Paste source text here…" />
      <div className="actions"><span className="hint">Use a book topic or paste a passage.</span><button className="primary" disabled={busy || (!text.trim() && !(bookId && topic.trim()))} onClick={generate}>{busy ? 'Writing…' : 'Make notes'}</button></div>
    </div>
    {error && <p role="alert">{error}</p>}{busy && <div className="paper skeleton" />}
    {notes && <div className="paper"><div className="eyebrow">LESSON NOTES</div><p className="reading" dir="auto">{notes}</p><button onClick={() => save({ id: crypto.randomUUID(), input: topic || text.slice(0,80), result: { translation: notes }, date: new Date().toISOString(), bookmarked: true })}>Save notes</button></div>}
  </section>;
}
function Planner({ subjects, setSubjects }) {
  const [name, setName] = useState('');
  const [topic, setTopic] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  function addSubject() {
    if (!name.trim()) return;
    setSubjects(old => [...old, { id: crypto.randomUUID(), name: name.trim(), topics: [] }]); setName('');
  }
  function addTopic(id, value) {
    if (!value.trim()) return;
    setSubjects(old => old.map(s => s.id === id ? { ...s, topics: [...s.topics, { id: crypto.randomUUID(), name: value.trim(), done: false }] } : s));
    setTopic('');
  }
  async function suggest(s) {
    setBusy(s.id); setError('');
    try {
      const response = await callClaude([{ role:'user', content:s.name }], 'Suggest 6 concise study topics for this subject. Return only a JSON array of strings. Avoid unsupported classifications.', 500);
      const topics = JSON.parse(response.replace(/```json|```/g,'').trim());
      if (!Array.isArray(topics) || !topics.every(t => typeof t === 'string')) throw new Error('Invalid topic list');
      setSubjects(old => old.map(x => x.id === s.id ? { ...x, topics: [...x.topics, ...topics.filter(t => !x.topics.some(q => q.name === t)).map(t => ({ id: crypto.randomUUID(), name:t, done:false }))] } : x));
    } catch (e) { setError(e.message); } finally { setBusy(''); }
  }
  return <section><div className="eyebrow">STUDY PLAN</div><h1>Planner</h1><p className="intro">Track subjects and mark each topic as you study.</p>
    <div className="paper"><div className="actions"><input className="search" value={name} onChange={e => setName(e.target.value)} placeholder="New subject" /><button className="primary" onClick={addSubject}>Add</button></div></div>
    {error && <p role="alert">{error}</p>}
    {subjects.map(s => <div className="paper" key={s.id}><h2>{s.name}</h2><p className="hint">{s.topics.filter(t => t.done).length} of {s.topics.length} topics complete</p>
      {s.topics.map(t => <label className="topic-row" key={t.id}><input type="checkbox" checked={t.done} onChange={() => setSubjects(old => old.map(x => x.id === s.id ? { ...x, topics: x.topics.map(q => q.id === t.id ? { ...q, done: !q.done } : q) } : x))} /> {t.name}</label>)}
      <div className="actions"><input className="search" value={topic} onChange={e => setTopic(e.target.value)} placeholder="Add a topic" /><button onClick={() => addTopic(s.id,topic)}>Add</button></div>
      <button disabled={!!busy} onClick={() => suggest(s)}>{busy === s.id ? 'Generating…' : 'Suggest topics'}</button>
    </div>)}
  </section>;
}
export default function StudyDesk() {
  const [tab, setTab] = useState('Translate');
  const [theme, setTheme] = useStore('ss-theme', 'light');
  const [entries, setEntries] = useStore('ss-entries', []);
  const [subjects, setSubjects] = useStore('ss-planner', []);
  const [subject, setSubject] = useState('');
  const [prefill, setPrefill] = useState('');
  const library = useBookLibrary();
  return <div className={`desk ${theme}`}>
    <aside className="desk-side"><div className="brand"><span className="seal">✦</span><div>Scholar Suite<small>STUDY DESK</small></div></div><IconNav tab={tab} setTab={setTab} /></aside>
    <main className="desk-main"><header className="desk-header"><div className="mobile-brand">✦ Scholar Suite</div><span className="desktop-label">Personal study desk</span><button onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}>{theme === 'light' ? '☾ Dark' : '☀ Light'}</button></header>
      <AnimatePresence mode="wait"><motion.div key={tab} className="desk-content" initial={{ opacity: 0, y: 5 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: .15 }}>
        {tab === 'Translate' && <TranslationLab />}
        {tab === 'Research' && <ResearchDesk initial={prefill} library={library.library} save={e => setEntries(old => [e, ...old])} />}
        {tab === 'Library' && <Library {...library} />}
        {tab === 'Saved' && <Saved entries={entries} setEntries={setEntries} />}
        {tab === 'Study' && <Study entries={entries} subjects={subjects} setSubjects={setSubjects} />}
        {tab === 'Planner' && <Planner subjects={subjects} setSubjects={setSubjects} />}
      </motion.div></AnimatePresence>
    </main>
  </div>;
}

