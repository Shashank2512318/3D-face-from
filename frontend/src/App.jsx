
import { useState } from 'react'
import FaceViewer from './FaceViewer'
import './App.css'

const API_URL = 'http://127.0.0.1:8001'

const VIEW_CONFIG = [
  {
    key: 'front',
    title: 'Front View',
    description: 'Look directly at the camera.',
    icon: '◉',
    field: 'front_image',
  },
  {
    key: 'left',
    title: 'Left Profile',
    description: 'Show the left side of your face.',
    icon: '←',
    field: 'left_image',
  },
  {
    key: 'right',
    title: 'Right Profile',
    description: 'Show the right side of your face.',
    icon: '→',
    field: 'right_image',
  },
]

const EMPTY_FILES = {
  front: null,
  left: null,
  right: null,
}

function App() {
  const [files, setFiles] = useState({ ...EMPTY_FILES })
  const [previews, setPreviews] = useState({ ...EMPTY_FILES })
  const [results, setResults] = useState(null)

  const [activeView, setActiveView] = useState('front')

  const [uploading, setUploading] = useState(false)
  const [uploadStatus, setUploadStatus] = useState('')
  const [uploadError, setUploadError] = useState('')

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

    if (previews[view]) {
      URL.revokeObjectURL(previews[view])
    }

    const previewUrl = URL.createObjectURL(file)

    setFiles(previous => ({
      ...previous,
      [view]: file,
    }))

    setPreviews(previous => ({
      ...previous,
      [view]: previewUrl,
    }))

    setResults(null)
    setUploadError('')
    setUploadStatus('')
    event.target.value = ''
  }

  function removeFile(view) {
    if (uploading) return

    if (previews[view]) {
      URL.revokeObjectURL(previews[view])
    }

    setFiles(previous => ({
      ...previous,
      [view]: null,
    }))

    setPreviews(previous => ({
      ...previous,
      [view]: null,
    }))

    setResults(null)
    setUploadError('')
    setUploadStatus('')
  }

  async function handleReconstruction() {
    if (!files.front || !files.left || !files.right) {
      setUploadError('Please upload all three photographs first.')
      return
    }

    setUploading(true)
    setResults(null)
    setUploadError('')
    setUploadStatus('Preparing your photographs...')

    try {
      const formData = new FormData()

      formData.append('front_image', files.front)
      formData.append('left_image', files.left)
      formData.append('right_image', files.right)

      setUploadStatus(
        'Reconstructing all three facial views. Please wait...'
      )

      const response = await fetch(`${API_URL}/upload-multiview`, {
        method: 'POST',
        body: formData,
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(
          typeof data.detail === 'string'
            ? data.detail
            : JSON.stringify(data.detail || 'Reconstruction failed.')
        )
      }

      if (
        data.status !== 'success' ||
        !data.views?.front ||
        !data.views?.left ||
        !data.views?.right
      ) {
        throw new Error(
          'Backend did not return all three reconstruction results.'
        )
      }

      const formattedResults = {}

      for (const view of VIEW_CONFIG) {
        const item = data.views[view.key]

        if (
          !item.model_url ||
          !item.landmarks_url ||
          !item.image_url
        ) {
          throw new Error(
            `Incomplete reconstruction result for ${view.title}.`
          )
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

      setUploadStatus(
        'All three facial reconstructions completed successfully!'
      )

      console.log('FACEFORM reconstruction:', data)

    } catch (error) {
      console.error('Reconstruction error:', error)

      setUploadError(
        error.message || 'Could not connect to FACEFORM backend.'
      )

      setUploadStatus('')
    } finally {
      setUploading(false)
    }
  }

  function resetProject() {
    if (uploading) return

    Object.values(previews).forEach(preview => {
      if (preview) {
        URL.revokeObjectURL(preview)
      }
    })

    setFiles({ ...EMPTY_FILES })
    setPreviews({ ...EMPTY_FILES })
    setResults(null)
    setActiveView('front')
    setUploadStatus('')
    setUploadError('')
  }

  const completedUploads = Object.values(files).filter(Boolean).length
  const allFilesUploaded = completedUploads === 3

  const currentResult = results?.[activeView]

  return (
    <main className="app">

      {/* Navigation */}
      <nav className="navbar">
        <div className="brand">
          <span className="brand-icon">F</span>
          <span>FACEFORM</span>
        </div>

        <span className="nav-label">
          3D FACIAL SIMULATION STUDIO
        </span>

        <div className="nav-status">
          <span className="status-dot"></span>
          Prototype
        </div>
      </nav>

      {/* Hero */}
      <section className="hero-section">

        <div className="eyebrow">
          PERSONALIZED 3D FACIAL VISUALIZATION
        </div>

        <h1>
          Visualize your face.
          <br />
          <span>Explore possibilities.</span>
        </h1>

        <p className="hero-description">
          Upload three photographs of your face to generate
          multi-view 3D facial reconstructions. Explore your
          chin projection, jawline definition and facial geometry.
        </p>

        {/* Upload progress */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'center',
            margin: '25px 0',
            color: '#b58aff',
            fontSize: '14px',
          }}
        >
          {completedUploads}/3 photographs uploaded
        </div>

        {/* Three upload cards */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
            gap: '18px',
            maxWidth: '1000px',
            margin: '0 auto',
          }}
        >
          {VIEW_CONFIG.map(view => (
            <div
              key={view.key}
              style={{
                background: '#181520',
                border: previews[view.key]
                  ? '1px solid #704bc0'
                  : '1px dashed #704bc0',
                borderRadius: '16px',
                padding: '22px',
                textAlign: 'center',
                minWidth: 0,
              }}
            >
              <div
                style={{
                  fontSize: '28px',
                  color: '#b58aff',
                  marginBottom: '10px',
                }}
              >
                {view.icon}
              </div>

              <h2 style={{ fontSize: '19px', marginBottom: '8px' }}>
                {view.title}
              </h2>

              <p
                style={{
                  color: '#aaa6b5',
                  fontSize: '13px',
                  minHeight: '36px',
                }}
              >
                {view.description}
              </p>

              {previews[view.key] ? (
                <>
                  <img
                    src={previews[view.key]}
                    alt={view.title}
                    style={{
                      width: '100%',
                      height: '230px',
                      objectFit: 'contain',
                      borderRadius: '10px',
                      background: '#111016',
                      marginTop: '12px',
                    }}
                  />

                  <p
                    style={{
                      color: '#83e6a0',
                      fontSize: '12px',
                      marginTop: '12px',
                      overflowWrap: 'anywhere',
                    }}
                  >
                    {files[view.key]?.name}
                  </p>

                  <button
                    className="remove-button"
                    onClick={() => removeFile(view.key)}
                    disabled={uploading}
                    style={{ marginTop: '8px' }}
                  >
                    Replace photograph
                  </button>
                </>
              ) : (
                <label
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    height: '230px',
                    marginTop: '12px',
                    border: '1px dashed #514266',
                    borderRadius: '10px',
                    cursor: uploading ? 'not-allowed' : 'pointer',
                    background: '#111016',
                    color: '#b58aff',
                    padding: '12px',
                  }}
                >
                  <span style={{ fontSize: '35px' }}>+</span>

                  <strong style={{ marginTop: '10px' }}>
                    Choose photograph
                  </strong>

                  <span
                    style={{
                      fontSize: '11px',
                      color: '#9994a6',
                      marginTop: '8px',
                    }}
                  >
                    JPG / PNG / WEBP · 10 MB max
                  </span>

                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    disabled={uploading}
                    onChange={event =>
                      handleFileChange(view.key, event)
                    }
                    hidden
                  />
                </label>
              )}
            </div>
          ))}
        </div>

        {/* Reconstruction controls */}
        <div
          style={{
            maxWidth: '650px',
            margin: '35px auto 0',
            textAlign: 'center',
          }}
        >
          <button
            onClick={handleReconstruction}
            disabled={!allFilesUploaded || uploading}
            style={{
              width: '100%',
              padding: '17px 25px',
              borderRadius: '12px',
              border: 'none',
              background: allFilesUploaded
                ? 'linear-gradient(90deg, #8054d8, #a276ff)'
                : '#393044',
              color: '#fff',
              fontSize: '16px',
              fontWeight: '600',
              cursor:
                allFilesUploaded && !uploading
                  ? 'pointer'
                  : 'not-allowed',
              opacity: uploading ? 0.7 : 1,
            }}
          >
            {uploading
              ? 'Reconstructing your face...'
              : 'Reconstruct My Face'}
          </button>

          {uploadStatus && (
            <p
              style={{
                color: uploading ? '#b58aff' : '#83e6a0',
                marginTop: '20px',
                fontSize: '14px',
              }}
            >
              {uploadStatus}
            </p>
          )}

          {uploadError && (
            <p
              style={{
                color: '#ff8585',
                marginTop: '20px',
                fontSize: '13px',
                whiteSpace: 'pre-wrap',
                overflowWrap: 'anywhere',
              }}
            >
              {uploadError}
            </p>
          )}

          {(completedUploads > 0 || results) && (
            <button
              className="remove-button"
              onClick={resetProject}
              disabled={uploading}
              style={{ marginTop: '15px' }}
            >
              Start over
            </button>
          )}
        </div>

        {/* Actual 3D reconstruction viewers */}
        {results && currentResult && (
          <section
            style={{
              marginTop: '65px',
              width: '100%',
            }}
          >
            <h2 style={{ textAlign: 'center' }}>
              Your 3D Facial Reconstruction
            </h2>

            <p
              style={{
                textAlign: 'center',
                color: '#aaa6b5',
                margin: '12px 0 25px',
              }}
            >
              Explore your reconstructed facial geometry
              from three different perspectives.
            </p>

            {/* View selector */}
            <div
              style={{
                display: 'flex',
                justifyContent: 'center',
                gap: '12px',
                flexWrap: 'wrap',
                marginBottom: '25px',
              }}
            >
              {VIEW_CONFIG.map(view => (
                <button
                  key={view.key}
                  onClick={() => setActiveView(view.key)}
                  style={{
                    padding: '12px 22px',
                    borderRadius: '10px',
                    border:
                      activeView === view.key
                        ? '1px solid #a276ff'
                        : '1px solid #393044',
                    background:
                      activeView === view.key
                        ? '#704bc0'
                        : '#181520',
                    color: '#fff',
                    cursor: 'pointer',
                  }}
                >
                  {view.title}
                </button>
              ))}
            </div>

            {/* Current photograph */}
            <div
              style={{
                display: 'flex',
                justifyContent: 'center',
                marginBottom: '25px',
              }}
            >
              <img
                src={currentResult.imageUrl}
                alt={`${activeView} original photograph`}
                style={{
                  maxWidth: '180px',
                  maxHeight: '190px',
                  objectFit: 'contain',
                  borderRadius: '12px',
                  border: '1px solid #393044',
                }}
              />
            </div>

            {/* Existing FaceViewer with BEFORE / AFTER and sliders */}
            <FaceViewer
              key={currentResult.modelUrl}
              modelUrl={currentResult.modelUrl}
              imageUrl={currentResult.imageUrl}
              landmarksUrl={currentResult.landmarksUrl}
            />

            {/* Reconstruction information */}
            <div
              style={{
                marginTop: '30px',
                padding: '20px',
                border: '1px solid #393044',
                borderRadius: '14px',
                background: '#181520',
                textAlign: 'center',
              }}
            >
              <p style={{ color: '#83e6a0' }}>
                ✓ {VIEW_CONFIG.find(
                  view => view.key === activeView
                )?.title} reconstruction loaded
              </p>

              <p
                style={{
                  color: '#aaa6b5',
                  fontSize: '12px',
                  marginTop: '10px',
                  overflowWrap: 'anywhere',
                }}
              >
                {currentResult.filename}
              </p>
            </div>

          </section>
        )}

        <div className="privacy-note">
          Photographs and generated models are stored locally
          on the development backend.
        </div>

      </section>

      <footer>
        <span>FACEFORM</span>
        <span>Visual simulation prototype · Not for clinical use</span>
      </footer>

    </main>
  )
}

export default App