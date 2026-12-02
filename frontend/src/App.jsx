import { useEffect, useState } from 'react'
import FaceViewer from './FaceViewer'
import './App.css'

const API_URL = 'http://127.0.0.1:8001'

const VIEW_CONFIG = [
  { key: 'front', title: 'Front View', description: 'Look directly at the camera.', icon: '◉', field: 'front_image' },
  { key: 'left', title: 'Left Profile', description: 'Show the left side of your face.', icon: '←', field: 'left_image' },
  { key: 'right', title: 'Right Profile', description: 'Show the right side of your face.', icon: '→', field: 'right_image' },
]

const EMPTY_FILES = { front: null, left: null, right: null }

export default function App() {
  const [files, setFiles] = useState({ ...EMPTY_FILES })
  const [previews, setPreviews] = useState({ ...EMPTY_FILES })
  const [results, setResults] = useState(null)
  const [activeView, setActiveView] = useState('front')
  const [uploading, setUploading] = useState(false)
  const [uploadStatus, setUploadStatus] = useState('')
  const [uploadError, setUploadError] = useState('')
  const [consentAccepted, setConsentAccepted] = useState(false)

  // Best-effort cleanup when the tab/window is closed or navigated away.
  useEffect(() => {
    const cleanupOnExit = () => {
      try {
        const queued = navigator.sendBeacon(`${API_URL}/cleanup`, new Blob([], { type: 'text/plain' }))
        if (!queued) {
          fetch(`${API_URL}/cleanup`, { method: 'POST', keepalive: true }).catch(() => {})
        }
      } catch {
        // Browser shutdown may prevent network requests; backend cleanup also
        // runs before the next reconstruction starts.
      }
    }

    window.addEventListener('pagehide', cleanupOnExit)
    return () => window.removeEventListener('pagehide', cleanupOnExit)
  }, [])

  function handleFileChange(view, event) {
    const file = event.target.files?.[0]
    if (!file) return

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setUploadError('Please select a JPG, PNG or WEBP image.')
      event.target.value = ''
      return
    }

    if (file.size > 10 * 1024 * 1024) {
      setUploadError(`${view} photograph must be smaller than 10 MB.`)
      event.target.value = ''
      return
    }

    if (previews[view]) URL.revokeObjectURL(previews[view])
    const previewUrl = URL.createObjectURL(file)

    setFiles(previous => ({ ...previous, [view]: file }))
    setPreviews(previous => ({ ...previous, [view]: previewUrl }))
    setResults(null)
    setUploadError('')
    setUploadStatus('')
    event.target.value = ''
  }

  function removeFile(view) {
    if (uploading) return
    if (previews[view]) URL.revokeObjectURL(previews[view])
    setFiles(previous => ({ ...previous, [view]: null }))
    setPreviews(previous => ({ ...previous, [view]: null }))
    setResults(null)
    setUploadError('')
    setUploadStatus('')
  }

  async function handleReconstruction() {
    if (!files.front || !files.left || !files.right) {
      setUploadError('Please upload all three photographs first.')
      return
    }
    if (!consentAccepted) {
      setUploadError('Please review and accept the photo-processing notice.')
      return
    }

    setUploading(true)
    setResults(null)
    setUploadError('')
    setUploadStatus('Reconstructing all three facial views. Please wait...')

    try {
      const formData = new FormData()
      formData.append('front_image', files.front)
      formData.append('left_image', files.left)
      formData.append('right_image', files.right)

      const response = await fetch(`${API_URL}/upload-multiview`, {
        method: 'POST',
        body: formData,
      })
      const data = await response.json()

      if (!response.ok) {
        throw new Error(typeof data.detail === 'string'
          ? data.detail
          : JSON.stringify(data.detail || 'Reconstruction failed.'))
      }

      if (data.status !== 'success' || !data.views?.front || !data.views?.left || !data.views?.right) {
        throw new Error('Backend did not return all three reconstruction results.')
      }

      const formattedResults = {}
      for (const view of VIEW_CONFIG) {
        const item = data.views[view.key]
        if (!item.model_url || !item.landmarks_url || !item.image_url) {
          throw new Error(`Incomplete reconstruction result for ${view.title}.`)
        }
        formattedResults[view.key] = {
          ...item,
          imageUrl: `${API_URL}${item.image_url}`,
          modelUrl: `${API_URL}${item.model_url}`,
          landmarksUrl: `${API_URL}${item.landmarks_url}`,
        }
      }

      setResults(formattedResults)
      setActiveView('front')
      setUploadStatus('All three facial reconstructions completed successfully.')
    } catch (error) {
      console.error('Reconstruction error:', error)
      setUploadError(error.message || 'Could not connect to the FACEFORM backend.')
      setUploadStatus('')
    } finally {
      setUploading(false)
    }
  }

  async function resetProject() {
    if (uploading) return

    // Wait for backend cleanup before allowing a new reconstruction session.
    try {
      const response = await fetch(`${API_URL}/cleanup`, {
        method: 'POST',
        keepalive: true,
      })
      if (!response.ok) throw new Error('Backend cleanup request failed.')
    } catch (error) {
      console.error('Session cleanup error:', error)
      setUploadError('Could not confirm server-side cleanup. Check that FastAPI is running, then try again.')
      return
    }

    Object.values(previews).forEach(url => url && URL.revokeObjectURL(url))
    setFiles({ ...EMPTY_FILES })
    setPreviews({ ...EMPTY_FILES })
    setResults(null)
    setActiveView('front')
    setUploadStatus('Previous session files deleted.')
    setUploadError('')
    setConsentAccepted(false)
  }

  const completedUploads = Object.values(files).filter(Boolean).length
  const currentResult = results?.[activeView]

  return (
    <main className="app-shell">
      <header className="topbar">
        <a className="brand-lockup" href="/" aria-label="FACEFORM home">
          <span className="brand-mark">F</span>
          <span className="brand-name">FACEFORM</span>
          <span className="brand-divider" />
          <span className="brand-product">CHIN & JAWLINE STUDIO</span>
        </a>
        <div className="topbar-actions">
          {results && <button className="quiet-button" onClick={resetProject}>＋ New session</button>}
          <span className="prototype-pill"><i /> Prototype</span>
        </div>
      </header>

      <div className="safety-banner">
        <span className="safety-icon">⚠</span>
        <span>Educational visualization only. Not a surgical guarantee, diagnosis, or substitute for professional medical advice. Outcomes vary by anatomy, technique, and healing.</span>
      </div>

      {!results ? (
        <section className="setup-page">
          <div className="setup-heading">
            <div className="eyebrow">FACIAL GEOMETRY WORKSPACE</div>
            <h1>Build your <span>facial preview.</span></h1>
            <p>Upload three consistent photographs to generate separate front and profile reconstructions.</p>
          </div>

          <div className="setup-progress">
            <div className="progress-track"><span style={{ width: `${(completedUploads / 3) * 100}%` }} /></div>
            <span>{completedUploads} of 3 photographs added</span>
          </div>

          <div className="upload-grid">
            {VIEW_CONFIG.map(view => (
              <article className={`upload-card ${previews[view.key] ? 'has-file' : ''}`} key={view.key}>
                <div className="upload-card-head">
                  <span className="view-symbol">{view.icon}</span>
                  <div><h2>{view.title}</h2><p>{view.description}</p></div>
                  {previews[view.key] && <span className="complete-check">✓</span>}
                </div>

                {previews[view.key] ? (
                  <div className="upload-preview">
                    <img src={previews[view.key]} alt={`${view.title} preview`} />
                    <div className="file-meta">
                      <span>{files[view.key]?.name}</span>
                      <button onClick={() => removeFile(view.key)} disabled={uploading}>Replace</button>
                    </div>
                  </div>
                ) : (
                  <label className="dropzone">
                    <span className="upload-plus">＋</span>
                    <strong>Select photograph</strong>
                    <small>JPG, PNG or WEBP · Up to 10 MB</small>
                    <input type="file" accept="image/png,image/jpeg,image/webp" disabled={uploading} onChange={event => handleFileChange(view.key, event)} />
                  </label>
                )}
              </article>
            ))}
          </div>

          <section className="processing-notice">
            <div className="notice-heading"><span>ⓘ</span><strong>Photo processing and consent</strong></div>
            <p>When you start reconstruction, the three selected photographs are sent to the FACEFORM backend for processing. The current backend stores uploaded photographs and generated files in its runtime directories. This prototype does not process photographs entirely on your device.</p>
            <label className="consent-row">
              <input type="checkbox" checked={consentAccepted} onChange={event => setConsentAccepted(event.target.checked)} />
              <span>I understand that my selected photographs will be sent to the project backend for reconstruction.</span>
            </label>
          </section>

          <div className="setup-actions">
            <button className="primary-button" onClick={handleReconstruction} disabled={completedUploads !== 3 || !consentAccepted || uploading}>
              {uploading ? <><span className="button-spinner" /> Reconstructing views…</> : 'Generate facial preview  →'}
            </button>
            {completedUploads > 0 && <button className="secondary-button" onClick={resetProject} disabled={uploading}>Clear session</button>}
          </div>
          {uploadStatus && <p className={`status-message ${uploading ? 'working' : 'success'}`}>{uploadStatus}</p>}
          {uploadError && <p className="error-message">{uploadError}</p>}
          <div className="setup-footnote">Images are sent to the local development API at <code>127.0.0.1:8001</code>.</div>
        </section>
      ) : currentResult ? (
        <section className="studio-page">
          <div className="studio-toolbar">
            <div>
              <div className="eyebrow">ACTIVE SESSION</div>
              <h1>Chin & jawline <span>simulation</span></h1>
            </div>
            <div className="view-switcher" role="tablist" aria-label="Facial view">
              {VIEW_CONFIG.map(view => (
                <button key={view.key} role="tab" aria-selected={activeView === view.key} className={activeView === view.key ? 'active' : ''} onClick={() => setActiveView(view.key)}>{view.title}</button>
              ))}
            </div>
          </div>

          <div className="studio-layout">
            <aside className="session-sidebar">
              <div className="sidebar-section">
                <div className="section-kicker">RECONSTRUCTION</div>
                <div className="loaded-state"><span className="state-check">✓</span><div><strong>{VIEW_CONFIG.find(view => view.key === activeView)?.title}</strong><small>Reconstruction loaded</small></div></div>
                <img className="source-thumbnail" src={currentResult.imageUrl} alt={`${activeView} source photograph`} />
                <small className="source-filename">{currentResult.filename}</small>
              </div>

              <div className="sidebar-section">
                <div className="section-kicker">SESSION VIEWS</div>
                {VIEW_CONFIG.map(view => (
                  <button className={`sidebar-view ${activeView === view.key ? 'selected' : ''}`} key={view.key} onClick={() => setActiveView(view.key)}>
                    <span>{view.icon}</span>{view.title}<b>{results[view.key] ? '✓' : '–'}</b>
                  </button>
                ))}
              </div>
              <div className="sidebar-bottom"><button className="secondary-button full-width" onClick={resetProject}>Start new session</button></div>
            </aside>

            <div className="workspace">
              <div className="workspace-heading">
                <div><div className="section-kicker">PREVIEW WORKSPACE</div><h2>Explore your facial geometry</h2><p>Adjust the controls and compare the original mesh with the modified preview.</p></div>
                <span className="workspace-status"><i /> Preview loaded</span>
              </div>
              <FaceViewer
                key={currentResult.modelUrl}
                modelUrl={currentResult.modelUrl}
                imageUrl={currentResult.imageUrl}
                landmarksUrl={currentResult.landmarksUrl}
              />
            </div>
          </div>
          {uploadStatus && <p className="status-message success">{uploadStatus}</p>}
        </section>
      ) : null}

      <footer className="app-footer">
        <span>FACEFORM <b>·</b> Chin & jawline simulation</span>
        <span>Educational prototype · Not for clinical use</span>
      </footer>
    </main>
  )
}
