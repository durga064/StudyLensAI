import { useEffect, useRef, useState } from 'react'
import {
  Leaf, ArrowUp, BarChart3, BookOpen, ChevronRight, CircleHelp,
  Clock3, Download, FileText, Files, History, Home, Menu, MessageSquare,
  Plus, Search, Settings, Sparkles, Trash2, UploadCloud
} from 'lucide-react'
import './App.css'

const API = 'http://localhost:8000'

const navItems = [
  { id: 'dashboard', label: 'Dashboard', icon: Home },
  { id: 'documents', label: 'My Documents', icon: Files },
  { id: 'workspace', label: 'Research Workspace', icon: MessageSquare },
  { id: 'summarize', label: 'Summarizer', icon: Sparkles },
  { id: 'compare', label: 'Compare', icon: BarChart3 },
  { id: 'history', label: 'Research History', icon: History },
]

function App() {
  const [page, setPage] = useState('dashboard')
  const [documents, setDocuments] = useState([])
  const [sessions, setSessions] = useState([])
  const [selectedIds, setSelectedIds] = useState([])
  const [selectedDocument, setSelectedDocument] = useState(null)
  const [loading, setLoading] = useState(false)
  const [mobileNav, setMobileNav] = useState(false)
  const [toast, setToast] = useState(null)

  const notify = (message, type = 'success') => {
    setToast({ message, type })
    window.setTimeout(() => setToast(null), 3500)
  }

  const refresh = async () => {
    try {
      const [docsRes, sessionsRes] = await Promise.all([
        fetch(`${API}/api/documents`),
        fetch(`${API}/api/research/sessions`),
      ])
      setDocuments(await docsRes.json())
      setSessions(await sessionsRes.json())
    } catch {
      notify('The backend is not reachable. Start it on port 8000.', 'error')
    }
  }

  useEffect(() => { refresh() }, [])

  const upload = async (files) => {
    if (!files?.length) return
    setLoading(true)
    let successCount = 0
    for (const file of Array.from(files)) {
      if (!file.name.toLowerCase().endsWith('.pdf')) {
        notify(`${file.name} is not a PDF`, 'error')
        continue
      }
      const form = new FormData()
      form.append('file', file)
      try {
        const response = await fetch(`${API}/api/documents/upload`, { method: 'POST', body: form })
        const result = await response.json()
        if (!response.ok) throw new Error(result.detail || 'Upload failed')
        if (result.processing_status === 'Completed') successCount += 1
        else notify(result.processing_error || 'Document processing failed', 'error')
      } catch (error) {
        notify(error.message, 'error')
      }
    }
    setLoading(false)
    await refresh()
    if (successCount) notify(`${successCount} document${successCount > 1 ? 's' : ''} processed successfully`)
  }

  const removeDocument = async (documentId) => {
    if (!window.confirm('Delete this document and its indexed content?')) return
    const response = await fetch(`${API}/api/documents/${documentId}`, { method: 'DELETE' })
    if (response.ok) {
      notify('Document deleted')
      setSelectedIds(ids => ids.filter(id => id !== documentId))
      await refresh()
    } else {
      notify('Could not delete the document', 'error')
    }
  }

  const openWorkspace = (ids) => {
    setSelectedIds(ids)
    if (ids.length) setSelectedDocument(documents.find(doc => doc.document_id === ids[0]) || null)
    setPage('workspace')
  }

  return (
    <div className="app-shell">
      {mobileNav && <button className="nav-backdrop" aria-label="Close navigation" onClick={() => setMobileNav(false)} />}
      <aside className={`sidebar ${mobileNav ? 'open' : ''}`}>
        <div className="brand" onClick={() => setPage('dashboard')}>
          <div className="brand-mark"><Leaf size={20} strokeWidth={1.8} /></div>
          <div>
            <strong>StudyLens</strong>
            <span>AI Research</span>
          </div>
        </div>

        <button className="new-session" onClick={() => openWorkspace([])}>
          <Plus size={17} /> New research
        </button>

        <nav className="main-nav">
          {navItems.map(({ id, label, icon: Icon }) => (
            <button key={id} className={page === id ? 'active' : ''} onClick={() => { setPage(id); setMobileNav(false) }}>
              <Icon size={18} strokeWidth={1.7} />
              <span>{label}</span>
              {id === 'documents' && documents.length > 0 && <b>{documents.length}</b>}
            </button>
          ))}
        </nav>

        <div className="sidebar-docs">
          <div className="sidebar-section-title">
            <span>Recent documents</span>
            <button aria-label="View documents" onClick={() => setPage('documents')}><ChevronRight size={15} /></button>
          </div>
          {documents.slice(0, 3).map(doc => (
            <button
              className="sidebar-doc"
              key={doc.document_id}
              onClick={() => openWorkspace([doc.document_id])}
            >
              <FileText size={16} />
              <span>
                <strong>{doc.document_name}</strong>
                <small>{doc.processing_status}</small>
              </span>
            </button>
          ))}
          {!documents.length && <p className="sidebar-empty">No documents yet</p>}
        </div>

        <button className="settings-link" onClick={() => setPage('settings')}>
          <Settings size={18} /> Settings
        </button>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <button className="menu-button" onClick={() => setMobileNav(true)}><Menu size={21} /></button>
          <div className="topbar-context">
            <span>Research workspace</span>
            <strong>{navItems.find(item => item.id === page)?.label || 'Settings'}</strong>
          </div>
          <button className="help-button" title="How to use StudyLens"><CircleHelp size={19} /> Help</button>
        </header>

        {page === 'dashboard' && (
          <Dashboard documents={documents} sessions={sessions} upload={upload} loading={loading}
            openWorkspace={openWorkspace} setPage={setPage} />
        )}
        {page === 'documents' && (
          <DocumentsPage documents={documents} upload={upload} loading={loading}
            removeDocument={removeDocument} openWorkspace={openWorkspace} />
        )}
        {page === 'workspace' && (
          <Workspace documents={documents} selectedIds={selectedIds} setSelectedIds={setSelectedIds}
            selectedDocument={selectedDocument} setSelectedDocument={setSelectedDocument} notify={notify} />
        )}
        {page === 'summarize' && <Summarize documents={documents} notify={notify} />}
        {page === 'compare' && <Compare documents={documents} notify={notify} />}
        {page === 'history' && <HistoryPage sessions={sessions} refresh={refresh} openWorkspace={openWorkspace} notify={notify} />}
        {page === 'settings' && <SettingsPage notify={notify} refresh={refresh} />}
      </main>

      {toast && <div className={`toast ${toast.type}`}>{toast.message}</div>}
    </div>
  )
}

function Summarize({ documents, notify }) {
  const [documentId, setDocumentId] = useState('')
  const [summaryType, setSummaryType] = useState('Quick Summary')
  const [result, setResult] = useState(null)
  const [loading, setLoading] = useState(false)
  const completed = documents.filter(doc => doc.processing_status === 'Completed')

  const generate = async () => {
    if (!documentId) { notify('Select a processed document', 'error'); return }
    setLoading(true)
    try {
      const response = await fetch(`${API}/api/research/summarize`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ document_id: documentId, summary_type: summaryType }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.detail || 'Could not generate summary')
      setResult(data)
    } catch (error) {
      notify(error.message, 'error')
    } finally {
      setLoading(false)
    }
  }

  const download = () => {
    const blob = new Blob([result.answer], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = 'research-summary.txt'
    anchor.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="page">
      <PageHeading eyebrow="Document tools" title="Summarize" description="Turn long documents into clear, evidence-based notes." />
      <div className="tool-layout">
        <aside className="tool-controls">
          <label>Document<select value={documentId} onChange={e => setDocumentId(e.target.value)}><option value="">Choose a document</option>{completed.map(doc => <option value={doc.document_id} key={doc.document_id}>{doc.document_name}</option>)}</select></label>
          <label>Summary type<div className="summary-types">{['Quick Summary', 'Detailed Summary', 'Key Findings', 'Important Points'].map(type => <button key={type} className={summaryType === type ? 'active' : ''} onClick={() => setSummaryType(type)}>{type}</button>)}</div></label>
          <button className="primary-button full" disabled={loading} onClick={generate}><Sparkles size={17} /> {loading ? 'Generating...' : 'Generate summary'}</button>
        </aside>
        <section className="result-panel">
          {result ? <><div className="result-heading"><span>Generated summary</span><button onClick={download}><Download size={16} /> Download</button></div><article className="summary-content">{result.answer.split('\n').map((line, i) => <p key={i}>{line}</p>)}</article>{result.sources?.length > 0 && <div className="inline-sources">{result.sources.map((source, i) => <span key={i}><FileText size={13} /> {source.document_name} · p. {source.page_number}</span>)}</div>}</> :
            <div className="tool-empty"><div><Sparkles size={26} /></div><h2>Ready to distill the key ideas</h2><p>Select a document and summary type to begin.</p></div>}
        </section>
      </div>
    </div>
  )
}

function Compare({ documents, notify }) {
  const [documentIds, setDocumentIds] = useState([])
  const [result, setResult] = useState(null)
  const [loading, setLoading] = useState(false)
  const completed = documents.filter(doc => doc.processing_status === 'Completed')

  const generate = async () => {
    if (documentIds.length < 2) { notify('Select at least two documents', 'error'); return }
    setLoading(true)
    try {
      const response = await fetch(`${API}/api/research/compare`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ document_ids: documentIds }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.detail || 'Could not compare documents')
      setResult(data)
    } catch (error) {
      notify(error.message, 'error')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="page">
      <PageHeading eyebrow="Document tools" title="Compare Documents" description="Identify shared ideas, differences, and supporting evidence." />
      <div className="compare-layout">
        <aside className="compare-picker"><h3>Select documents</h3>{completed.map(doc => <button key={doc.document_id} className={documentIds.includes(doc.document_id) ? 'selected' : ''} onClick={() => setDocumentIds(ids => ids.includes(doc.document_id) ? ids.filter(id => id !== doc.document_id) : [...ids, doc.document_id])}><span className="source-checkbox">{documentIds.includes(doc.document_id) && '✓'}</span><FileText size={17} /><span><strong>{doc.document_name}</strong><small>{doc.page_count} pages</small></span></button>)}{completed.length < 2 && <p className="small-empty">At least two processed documents are required.</p>}<button className="primary-button full" disabled={loading} onClick={generate}><BarChart3 size={17} /> {loading ? 'Comparing...' : 'Compare documents'}</button></aside>
        <section className="result-panel">
          {result ? <><div className="result-heading"><span>Comparison</span></div><article className="summary-content">{result.answer.split('\n').map((line, i) => <p key={i}>{line}</p>)}</article><div className="inline-sources">{result.sources.map((source, i) => <span key={i}><FileText size={13} /> {source.document_name} · p. {source.page_number}</span>)}</div></> :
            <div className="tool-empty"><div><BarChart3 size={26} /></div><h2>Compare with evidence</h2><p>Choose at least two documents to see a grounded comparison.</p></div>}
        </section>
      </div>
    </div>
  )
}

function HistoryPage({ sessions, refresh, openWorkspace, notify }) {
  const remove = async (sessionId) => {
    if (!window.confirm('Delete this research session?')) return
    const response = await fetch(`${API}/api/research/sessions/${sessionId}`, { method: 'DELETE' })
    if (response.ok) { notify('Research session deleted'); refresh() } else notify('Could not delete session', 'error')
  }

  return (
    <div className="page">
      <PageHeading eyebrow="Your work" title="Research History" description="Reopen previous conversations and revisit supporting sources." />
      {sessions.length ? <div className="history-list">{sessions.map(session => <article className="history-card" key={session.session_id}><div className="history-icon"><History size={20} /></div><div className="history-main"><h3>{session.title}</h3><p>{session.documents.map(doc => doc.document_name).join(', ') || 'No linked documents'}</p><small>{new Date(session.updated_at).toLocaleString()} · {session.messages.length} messages</small></div><div className="history-actions"><button onClick={() => openWorkspace(session.documents.map(doc => doc.document_id))}>Reopen <ChevronRight size={14} /></button><button onClick={() => remove(session.session_id)} title="Delete session"><Trash2 size={16} /></button></div></article>)}</div> :
        <div className="empty-state"><div><History size={28} /></div><h2>No research sessions yet</h2><p>Ask a question in the research workspace to start one.</p></div>}
    </div>
  )
}

function SettingsPage({ notify, refresh }) {
  const [clearing, setClearing] = useState(false)
  const clearHistory = async () => {
    if (!window.confirm('Delete all research sessions?')) return
    setClearing(true)
    try {
      const sessions = await (await fetch(`${API}/api/research/sessions`)).json()
      await Promise.all(sessions.map(session => fetch(`${API}/api/research/sessions/${session.session_id}`, { method: 'DELETE' })))
      notify('Research history cleared')
      refresh()
    } finally {
      setClearing(false)
    }
  }
  return (
    <div className="page settings-page">
      <PageHeading eyebrow="Preferences" title="Settings" description="Configure and review your local StudyLens workspace." />
      <div className="settings-grid">
        <section><h2>AI provider</h2><p>Configure an OpenAI API key in the local <code>.env</code> file.</p><div className="setting-row"><span><strong>OPENAI_API_KEY</strong><small>Stored only in server environment variables</small></span><b className="configured">Not exposed</b></div></section>
        <section><h2>Storage</h2><p>Documents and generated vectors are stored locally in the project <code>data</code> folder.</p><div className="setting-row"><span><strong>Vector database</strong><small>ChromaDB persistent collection</small></span><b>Local</b></div></section>
        <section><h2>Privacy</h2><p>Clear research conversations while keeping your uploaded documents.</p><button className="danger-button" disabled={clearing} onClick={clearHistory}><Trash2 size={16} /> {clearing ? 'Clearing...' : 'Clear research history'}</button></section>
      </div>
    </div>
  )
}

export default App

function PageHeading({ eyebrow, title, description, action }) {
  return (
    <div className="page-heading">
      <div>
        {eyebrow && <span className="eyebrow">{eyebrow}</span>}
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {action}
    </div>
  )
}

function Dashboard({ documents, sessions, upload, loading, openWorkspace, setPage }) {
  const inputRef = useRef(null)
  const completed = documents.filter(doc => doc.processing_status === 'Completed').length
  return (
    <div className="page dashboard-page">
      <PageHeading
        eyebrow="Good morning"
        title="Turn your reading into understanding."
        description="Search, summarize, and compare your research sources in one calm workspace."
        action={<button className="primary-button" onClick={() => inputRef.current?.click()}><Plus size={17} /> Upload PDF</button>}
      />
      <input ref={inputRef} type="file" accept=".pdf" multiple hidden onChange={e => upload(e.target.files)} />

      <div className="stats-grid">
        <StatCard icon={Files} label="Uploaded documents" value={documents.length} note="in your library" />
        <StatCard icon={BookOpen} label="Ready to research" value={completed} note="processed successfully" />
        <StatCard icon={Clock3} label="Research sessions" value={sessions.length} note="saved conversations" />
      </div>

      {documents.length === 0 ? (
        <section className="welcome-panel">
          <div className="welcome-copy">
            <span className="eyebrow">Begin a new study</span>
            <h2>Your documents. Your understanding.</h2>
            <p>Upload a PDF and ask precise questions. StudyLens grounds every answer in the text you provide.</p>
            <button className="primary-button" disabled={loading} onClick={() => inputRef.current?.click()}>
              <UploadCloud size={18} /> {loading ? 'Processing...' : 'Choose PDF document'}
            </button>
          </div>
          <div className="upload-illustration">
            <div className="document-stack"><FileText size={42} /><span>PDF</span></div>
            <div className="upload-arrow"><ArrowUp size={19} /></div>
          </div>
        </section>
      ) : (
        <section className="recent-section">
          <div className="section-heading"><h2>Recent documents</h2><button onClick={() => setPage('documents')}>View all <ChevronRight size={15} /></button></div>
          <DocumentGrid documents={documents.slice(0, 4)} openWorkspace={openWorkspace} />
        </section>
      )}

      {sessions.length > 0 && (
        <section className="recent-research">
          <div className="section-heading"><h2>Recent research sessions</h2><button onClick={() => setPage('history')}>View history <ChevronRight size={15} /></button></div>
          <div className="recent-session-strip">
            {sessions.slice(0, 3).map(session => (
              <button className="recent-session" key={session.session_id} onClick={() => openWorkspace(session.documents.map(doc => doc.document_id))}>
                <strong>{session.title}</strong>
                <small>{session.documents.length} document{session.documents.length === 1 ? '' : 's'} · {new Date(session.updated_at).toLocaleDateString()}</small>
              </button>
            ))}
          </div>
        </section>
      )}

      <section className="quick-actions">
        <div className="section-heading"><h2>Continue with</h2></div>
        <div className="quick-grid">
          <QuickAction icon={MessageSquare} title="Ask AI" text="Explore a document with natural questions." onClick={() => setPage('workspace')} />
          <QuickAction icon={Sparkles} title="Summarize" text="Extract the key ideas and findings." onClick={() => setPage('summarize')} />
          <QuickAction icon={BarChart3} title="Compare" text="Find similarities and differences." onClick={() => setPage('compare')} />
          <QuickAction icon={Files} title="My Documents" text="Manage and organize your sources." onClick={() => setPage('documents')} />
        </div>
      </section>
    </div>
  )
}

function StatCard({ icon: Icon, label, value, note }) {
  return <div className="stat-card"><div className="stat-icon"><Icon size={19} /></div><div><span>{label}</span><strong>{value}</strong><small>{note}</small></div></div>
}

function DocumentGrid({ documents, openWorkspace, removeDocument }) {
  return (
    <div className="document-grid">
      {documents.map(doc => (
        <article className="document-card" key={doc.document_id}>
          <div className="document-preview"><FileText size={28} /><span>PDF</span></div>
          <div className="document-info">
            <div className="document-title-row"><h3 title={doc.document_name}>{doc.document_name}</h3>{removeDocument && <button onClick={() => removeDocument(doc.document_id)} title="Delete"><Trash2 size={16} /></button>}</div>
            <p>{doc.page_count ? `${doc.page_count} pages` : 'PDF document'} · {new Date(doc.upload_date).toLocaleDateString()}</p>
            <div className="status-row"><span className={`status ${doc.processing_status.toLowerCase()}`}>{doc.processing_status}</span>{doc.processing_status === 'Completed' && <button onClick={() => openWorkspace([doc.document_id])}>Open <ChevronRight size={14} /></button>}</div>
          </div>
        </article>
      ))}
    </div>
  )
}

function QuickAction({ icon: Icon, title, text, onClick }) {
  return <button className="quick-card" onClick={onClick}><div><Icon size={20} /></div><span><strong>{title}</strong><small>{text}</small></span><ChevronRight size={17} /></button>
}

function DocumentsPage({ documents, upload, loading, removeDocument, openWorkspace }) {
  const inputRef = useRef(null)
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('All')
  const [dragging, setDragging] = useState(false)
  const filtered = documents.filter(doc =>
    doc.document_name.toLowerCase().includes(query.toLowerCase()) &&
    (filter === 'All' || doc.processing_status === filter)
  )
  return (
    <div className="page">
      <PageHeading eyebrow="Library" title="My Documents" description="Upload, manage, and open your research sources."
        action={<button className="primary-button" disabled={loading} onClick={() => inputRef.current?.click()}><UploadCloud size={17} /> {loading ? 'Processing...' : 'Upload PDF'}</button>} />
      <input ref={inputRef} type="file" accept=".pdf" multiple hidden onChange={e => upload(e.target.files)} />
      <button
        className={`upload-area ${dragging ? 'dragging' : ''}`}
        type="button"
        onClick={() => inputRef.current?.click()}
        onDragEnter={event => { event.preventDefault(); setDragging(true) }}
        onDragOver={event => event.preventDefault()}
        onDragLeave={() => setDragging(false)}
        onDrop={event => {
          event.preventDefault()
          setDragging(false)
          upload(event.dataTransfer.files)
        }}
      >
        <div><UploadCloud size={20} /></div>
        <span>
          <strong>{loading ? 'Processing documents...' : 'Drop PDFs here or browse files'}</strong>
          <small>PDF documents · Multiple files supported · 25 MB maximum</small>
        </span>
      </button>
      <div className="documents-toolbar">
        <label className="search-field"><Search size={17} /><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search documents" /></label>
        <select value={filter} onChange={e => setFilter(e.target.value)}><option>All</option><option>Completed</option><option>Processing</option><option>Failed</option></select>
      </div>
      {filtered.length ? <DocumentGrid documents={filtered} openWorkspace={openWorkspace} removeDocument={removeDocument} /> :
        <div className="empty-state"><div><UploadCloud size={28} /></div><h2>No documents found</h2><p>Upload a PDF to begin your research library.</p><button className="secondary-button" onClick={() => inputRef.current?.click()}>Choose PDF</button></div>}
    </div>
  )
}

function Workspace({ documents, selectedIds, setSelectedIds, selectedDocument, setSelectedDocument, notify }) {
  const [messages, setMessages] = useState([])
  const [question, setQuestion] = useState('')
  const [sessionId, setSessionId] = useState(null)
  const [asking, setAsking] = useState(false)
  const completed = documents.filter(doc => doc.processing_status === 'Completed')
  const bottomRef = useRef(null)

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth' }) }, [messages])

  const toggleDocument = (id) => {
    setSelectedIds(ids => ids.includes(id) ? ids.filter(value => value !== id) : [...ids, id])
    if (!selectedIds.includes(id)) setSelectedDocument(documents.find(doc => doc.document_id === id))
  }

  const ask = async (suggested) => {
    const text = suggested || question.trim()
    if (!text) return
    if (!selectedIds.length) { notify('Select at least one processed document', 'error'); return }
    setAsking(true)
    setMessages(items => [...items, { role: 'user', content: text }])
    setQuestion('')
    try {
      const response = await fetch(`${API}/api/research/ask`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: text, document_ids: selectedIds, session_id: sessionId }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.detail || 'Could not answer the question')
      setSessionId(result.session_id)
      setMessages(items => [...items, { role: 'assistant', content: result.answer, sources: result.sources }])
    } catch (error) {
      setMessages(items => [...items, { role: 'assistant', content: error.message, sources: [] }])
    } finally {
      setAsking(false)
    }
  }

  return (
    <div className="workspace-page">
      <aside className="document-panel">
        <div className="panel-heading"><div><span>Source library</span><strong>{selectedIds.length} selected</strong></div></div>
        <div className="source-list">
          {completed.map(doc => (
            <button key={doc.document_id} className={selectedIds.includes(doc.document_id) ? 'selected' : ''}
              onClick={() => toggleDocument(doc.document_id)}>
              <span className="source-checkbox">{selectedIds.includes(doc.document_id) && '✓'}</span>
              <FileText size={18} /><span><strong>{doc.document_name}</strong><small>{doc.page_count} pages</small></span>
            </button>
          ))}
          {!completed.length && <div className="small-empty">Upload and process a PDF to begin.</div>}
        </div>
        {selectedDocument && selectedDocument.processing_status === 'Completed' && (
          <iframe className="pdf-preview" title="PDF preview" src={`${API}/api/documents/${selectedDocument.document_id}/file#view=FitH`} />
        )}
      </aside>

      <section className="chat-panel">
        <div className="chat-heading">
          <div><span>Research session</span><strong>{selectedDocument?.document_name || 'Select a document'}</strong></div>
          <button onClick={() => { setMessages([]); setSessionId(null) }} title="Clear conversation"><Trash2 size={17} /></button>
        </div>
        <div className="messages">
          {!messages.length ? (
            <div className="chat-empty">
              <div className="ai-orb"><Sparkles size={22} /></div>
              <h2>What would you like to understand?</h2>
              <p>Ask a question and receive a grounded answer with source references.</p>
              <div className="suggestions">
                {['What is this document about?', 'Explain the main findings', 'What are the important conclusions?'].map(text =>
                  <button key={text} onClick={() => ask(text)}>{text}</button>)}
              </div>
            </div>
          ) : messages.map((message, index) => (
            <div key={index} className={`message ${message.role}`}>
              {message.role === 'assistant' && <div className="message-avatar"><Sparkles size={16} /></div>}
              <div className="message-content">
                <p>{message.content}</p>
                {!!message.sources?.length && <div className="sources"><strong>Sources</strong>{message.sources.slice(0, 4).map((source, i) =>
                  <div className="source-citation" key={i}><FileText size={15} /><span><b>{source.document_name}</b><small>Page {source.page_number}</small><em>{source.text.slice(0, 160)}...</em></span></div>)}</div>}
              </div>
            </div>
          ))}
          {asking && <div className="message assistant"><div className="message-avatar"><Sparkles size={16} /></div><div className="typing"><i /><i /><i /></div></div>}
          <div ref={bottomRef} />
        </div>
        <form className="chat-compose" onSubmit={e => { e.preventDefault(); ask() }}>
          <input value={question} onChange={e => setQuestion(e.target.value)} placeholder="Ask about the selected document..." />
          <button type="submit" disabled={asking || !question.trim()} aria-label="Send question"><ArrowUp size={18} /></button>
        </form>
      </section>
    </div>
  )
}
