import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import * as pdfjs from 'pdfjs-dist';
import worker from 'pdfjs-dist/build/pdf.worker.mjs?url';
import { callClaude, useBookLibrary } from './App.jsx';
import './desk.css';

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
function parseAnswer(text) {
  const clean = text.replace(/^\s*```(?:json)?\s*|\s*```\s*$/g, '').trim();
  const obj = JSON.parse(clean);
  if (typeof obj.translation !== 'string') throw new Error('The model returned an incomplete answer. Try again.');
  return obj;
}
const prompt = `Act as a Dars-e-Nizami teacher across subjects. Translate the entire passage closely in clear classroom language. Preserve technical terms and distinguish the author's claims from other views. Keep the explanation simple and grounded in the text. Do not invent classifications, arguments or definitions. Separate obvious footnotes and flag uncertain readings. Use subject-specific meanings. For grammatical or philosophical ambiguity, prefer a short cautious explanation. Return only valid JSON with exactly these eight fields, in this order:
{"translation":"complete close translation","explanation":"two short sentences","terms":[{"arabic":"term","transliteration":"romanization","meaning":"brief contextual definition"}],"wordByWord":[{"arabic":"vowelled phrase","english":"short meaning"}],"irab":[{"word":"word","role":"role","state":"state","explanation":"reason"}],"studyTip":"one sentence","source":"subject","formality":"classical"}
Limit terms to 5, wordByWord to 6 key phrases, and irab to 3 reliable examples. Use empty arrays when uncertain. The separate passage practice panel supports individual word lookup. Keep every field concise.
When relevant, distinguish the substrate (mahall) from that which inheres in it (hall) in Hikmah. Surah is form. In Nahw, do not interpret mufrad as having only one dictionary meaning. A harf conveys meaning through its relation to something else. An imperative such as اعلم is built on sukun. In Usul, translate the actual legal terms and preserve the scope of each ruling. الخروج والبروز can mean going out and appearing publicly in the relevant passage. Check grammatical labels against the sentence before including them.`;
function IconNav({ tab, setTab }) {
  return <nav className="desk-nav" aria-label="Workspace">
    {tabs.map((t, i) => <button key={t} className={tab === t ? 'selected' : ''} onClick={() => setTab(t)} aria-current={tab === t ? 'page' : undefined}><span aria-hidden="true">{symbols[i]}</span>{t}</button>)}
  </nav>;
}
function WordSheet({ word, close, save }) {
  const [detail, setDetail] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    callClaude([{ role: 'user', content: word.arabic }], 'Explain this Arabic word in context if possible. Return JSON only with root, pattern, meaning and irab strings. Say unknown when uncertain.', 500)
      .then(t => { if (active) setDetail(JSON.parse(t.replace(/```json|```/g, '').trim())); })
      .catch(e => { if (active) setError(e.message); });
    return () => { active = false; };
  }, [word]);
  return <div className="sheet-backdrop" onClick={close}><section className="word-sheet" role="dialog" aria-modal="true" aria-label="Word details" onClick={e => e.stopPropagation()}>
    <button className="close" onClick={close}>Close</button>
    <h2 className="arabic">{word.arabic}</h2><p>{word.english}</p>
    {detail ? <dl>{['root','pattern','meaning','irab'].map(k => <div key={k}><dt>{k === 'irab' ? "I’rab" : k}</dt><dd>{detail[k] || 'Unknown'}</dd></div>)}</dl> : error ? <p role="alert">{error}</p> : <div className="skeleton" />}
    <button className="primary" onClick={() => save({ ...word, ...detail })}>Save vocabulary</button>
  </section></div>;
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
function PassagePractice({ passage, subject, language, saveWords }) {
  const [selected, setSelected] = useState([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const tokens = passage.split(/([\p{L}\p{M}\p{N}]+)/gu);
  function toggle(i) { setSelected(old => old.includes(i) ? old.filter(x => x !== i) : [...old, i]); }
  async function addWords() {
    const words = selected.map(i => ({ id: i, word: tokens[i] }));
    if (!words.length) return;
    setBusy(true); setMessage('');
    try {
      const response = await callClaude([{ role:'user', content: JSON.stringify({ subject: subject || 'Detect from passage', passage, words }) }],
        `For each selected word, explain its meaning in this passage in ${language}. Return only a JSON array of objects with id (the supplied number), meaning, root, pattern, irab. Use unknown for uncertain or inapplicable fields. Respect the subject and context.`, 1400);
      const details = JSON.parse(response.replace(/```json|```/g, '').trim());
      if (!Array.isArray(details)) throw new Error('Invalid vocabulary response. Try again.');
      const items = words.map(w => {
        const detail = details.find(d => d.id === w.id);
        return { id: crypto.randomUUID(), subject, date: new Date().toISOString(), passage,
          vocabulary: { arabic: w.word, meaning: detail?.meaning || 'Needs review', root: detail?.root, pattern: detail?.pattern, irab: detail?.irab } };
      });
      saveWords(items); setSelected([]); setMessage('Added to Study practice.');
    } catch (e) { setMessage(e.message); } finally { setBusy(false); }
  }
  return <aside className="paper passage-practice"><div className="eyebrow">VOCABULARY PRACTICE</div><h2>Do you know this word?</h2>
    <p className="hint">Select unfamiliar words in your passage. Add them to your practice cards.</p>
    {passage.trim() ? <div className="passage-words" dir="auto">{tokens.map((t,i) => i % 2 ?
      <button key={i} className={selected.includes(i) ? 'unknown' : ''} aria-pressed={selected.includes(i)} onClick={() => toggle(i)}>{t}</button> : <span key={i}>{t}</span>)}</div>
      : <p className="hint">Your passage will appear here as you type.</p>}
    <button className="primary" disabled={!selected.length || busy} onClick={addWords}>{busy ? 'Preparing…' : `Add ${selected.length || ''} to practice`}</button>
    {message && <p role="status">{message}</p>}
  </aside>;
}
function Translate({ save, bookmark, acceptReview, sendToResearch, subjects, setSubjects, subject, setSubject, saveWords }) {
  const [input, setInput] = useState('');
  const [language, setLanguage] = useState('English');
  const [direction, setDirection] = useState('ar');
  const [review, setReview] = useState(true);
  const [result, setResult] = useState(null);
  const [meta, setMeta] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [word, setWord] = useState(null);
  const [compare, setCompare] = useState(false);
  const [savedId, setSavedId] = useState(null);
  async function run() {
    if (!input.trim()) return;
    setBusy(true); setError(''); setResult(null); setMeta(null);
    try {
      const system = direction === 'ar' ? prompt + ` Subject: ${subject || 'detect from passage'}. Write explanations and meanings in ${language}.` : 'Translate the English into natural formal Arabic. Return only JSON with translation, explanation, terms, wordByWord, irab, studyTip, source, formality.';
      async function request(instructions) {
        const response = await fetch('/api/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ system: instructions, messages: [{ role: 'user', content: input }], max_tokens: 2000, review }) });
        const data = await response.json();
        if (data.error) throw new Error(data.error);
        return data;
      }
      let data = await request(system);
      let answer;
      try { answer = parseAnswer(data.content.map(x => x.text).join('\n')); }
      catch {
        data = await request(system + ' Your previous response could not be read. Return compact JSON only. Prioritize a complete translation. Use empty arrays for wordByWord and irab if needed.');
        try { answer = parseAnswer(data.content.map(x => x.text).join('\n')); }
        catch { throw new Error('The model returned incomplete JSON twice. Try a shorter passage.'); }
      }
      setResult(answer);
      setMeta(data.review || null);
      const id = crypto.randomUUID();
      setSavedId(id);
      save({ id, input, subject: subject || answer.source, result: answer, meta: data.review || null, date: new Date().toISOString(), notes: '', bookmarked: false });
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }
  function exportCard() {
    const canvas = document.createElement('canvas'); canvas.width = 1200; canvas.height = 900;
    const ctx = canvas.getContext('2d'); ctx.fillStyle = '#f5edda'; ctx.fillRect(0, 0, 1200, 900);
    ctx.strokeStyle = '#a17b37'; ctx.lineWidth = 4; ctx.strokeRect(35,35,1130,830);
    ctx.fillStyle = '#24483e'; ctx.font = 'bold 36px Georgia'; ctx.fillText('Scholar Suite', 75, 95);
    ctx.font = '30px Georgia'; ctx.fillStyle = '#302b22';
    let y = 160;
    for (const paragraph of (input + '\n\n' + result.translation).split('\n')) {
      let line = '';
      for (const part of paragraph.split(/\s+/)) {
        if (ctx.measureText(line + ' ' + part).width > 1030) { ctx.fillText(line, 80, y); y += 43; line = ''; }
        line += (line ? ' ' : '') + part;
      }
      ctx.fillText(line, 80, y); y += 43;
      if (y > 810) break;
    }
    const a = document.createElement('a'); a.download = 'scholar-suite.png'; a.href = canvas.toDataURL('image/png'); a.click();
  }
  return <section>
    <div className="eyebrow">THE TRANSLATION DESK</div><h1>Read with understanding</h1>
    <p className="intro">Bring a passage to your desk for a close, classroom-style reading.</p>
    <div className="translation-layout"><div className="translation-main">
    <div className="paper">
      <div className="controls"><select value={direction} onChange={e => setDirection(e.target.value)}><option value="ar">Arabic → translation</option><option value="en">English → Arabic</option></select>
        <select value={language} onChange={e => setLanguage(e.target.value)} disabled={direction === 'en'}><option>English</option><option>Urdu</option></select></div>
      <SubjectPicker subjects={subjects} setSubjects={setSubjects} subject={subject} setSubject={setSubject} />
      <label htmlFor="passage" className="eyebrow">PASSAGE</label>
      <textarea id="passage" className={direction === 'ar' ? 'arabic' : ''} dir={direction === 'ar' ? 'rtl' : 'ltr'} value={input} onChange={e => setInput(e.target.value)} placeholder={direction === 'ar' ? 'أدخل النص العربي هنا…' : 'Enter English text…'} />
      <div className="actions"><label><input type="checkbox" checked={review} onChange={e => setReview(e.target.checked)} /> Request a second review</label><button className="primary" disabled={busy || !input.trim()} onClick={run}>{busy ? 'Reading…' : 'Translate →'}</button></div>
    </div>
    </div>
    <PassagePractice key={direction + (direction === 'ar' ? input : result?.translation || '')} passage={direction === 'ar' ? input : result?.translation || ''} subject={subject || result?.source} language={language} saveWords={saveWords} />
    <div className="translation-result">
    {busy && <div className="paper"><div className="skeleton" /><div className="skeleton" /></div>}
    {error && <p role="alert">{error}</p>}
    {result && <div className="paper result">
      <div className="eyebrow">RUNNING TRANSLATION</div><p className="reading" dir={language === 'Urdu' || direction === 'en' ? 'rtl' : 'ltr'}>{result.translation}</p>
      {result.explanation && <><h3>Simple explanation</h3><p>{result.explanation}</p></>}
      {result.wordByWord?.length > 0 && <><h3>Word by word</h3><div className="word-list" dir="rtl">{result.wordByWord.map((w,i) => <button className="arabic" key={i} onClick={() => setWord(w)}>{w.arabic}</button>)}</div><p className="hint">Tap a word for its meaning, root and i’rab.</p></>}
      {result.terms?.length > 0 && <><h3>Definitions of key terms</h3>{result.terms.map((t,i) => <p key={i}><span className="arabic">{t.arabic}</span> · {t.transliteration} · {t.meaning}</p>)}</>}
      {result.irab?.length > 0 && <><h3>I’rab notes</h3>{result.irab.map((r,i) => <p key={i}>{r.word} · {r.role} · {r.state} · {r.explanation}</p>)}</>}
      {result.studyTip && <p className="tip">Study tip · {result.studyTip}</p>}
      {meta && <><p className="hint">{meta.status === 'reviewed' ? `Reviewed by ${meta.reviewer}` : meta.reason === 'no_alternate' ? 'Second review unavailable. No alternate provider was available.' : meta.reason === 'invalid_draft' ? 'Second review could not read the draft.' : 'Second review failed. Try again later.'}</p><button onClick={() => setCompare(!compare)}>{compare ? 'Hide review' : 'Compare outputs'}</button>{compare && <div><p>{meta.status === 'reviewed' ? 'Second review completed. Verify disagreements against your text.' : 'Review unavailable.'}</p><div className="compare"><p>Draft · {meta.draft?.translation}</p><p>Review · {meta.reviewed?.translation || 'Unavailable'}</p></div>{meta.flags?.map((f,i) => <p key={i}>Verify this · {f}</p>)}{meta.attempts?.map((a,i) => <p className="hint" key={i}>{a.provider} · {a.reason.replaceAll('_',' ')}</p>)}{meta.reviewed && <button onClick={() => { setResult(meta.reviewed); const next = { ...meta, accepted: true }; setMeta(next); acceptReview(savedId, next); }} disabled={meta.accepted}>Use reviewed version</button>}</div>}</>}
      <div className="actions wrap"><button onClick={() => bookmark(savedId)}>♡ Bookmark</button><button onClick={() => sendToResearch(result.translation)}>Research notes</button><button onClick={exportCard}>Image card</button><button onClick={() => window.print()}>Print / PDF</button></div>
    </div>}
    </div></div>
    {word && <WordSheet word={word} close={() => setWord(null)} save={w => { save({ id: crypto.randomUUID(), subject, vocabulary: w, date: new Date().toISOString() }); setWord(null); }} />}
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
  const [subject, setSubject] = useState('');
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
        {tab === 'Translate' && <Translate subjects={subjects} setSubjects={setSubjects} subject={subject} setSubject={setSubject} saveWords={items => setEntries(old => [...items, ...old])} save={e => setEntries(old => [e, ...old])} acceptReview={(id, meta) => setEntries(old => old.map(e => e.id === id ? { ...e, result: meta.reviewed, meta } : e))} bookmark={id => setEntries(old => old.map(e => e.id === id ? { ...e, bookmarked: true } : e))} sendToResearch={t => { setPrefill(t); setTab('Research'); }} />}
        {tab === 'Research' && <ResearchDesk initial={prefill} library={library.library} save={e => setEntries(old => [e, ...old])} />}
        {tab === 'Library' && <Library {...library} />}
        {tab === 'Saved' && <Saved entries={entries} setEntries={setEntries} />}
        {tab === 'Study' && <Study entries={entries} subjects={subjects} setSubjects={setSubjects} />}
        {tab === 'Planner' && <Planner subjects={subjects} setSubjects={setSubjects} />}
      </motion.div></AnimatePresence>
    </main>
  </div>;
}
