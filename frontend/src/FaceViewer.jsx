import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useLoader } from '@react-three/fiber'
import { Grid, OrbitControls } from '@react-three/drei'
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js'
import * as THREE from 'three'
import { applyFacialDeformations } from './chinDeformation'

const DEFAULT_PARAMS = {
  chinProjection: 0,
  jawWidth: 0,
  jawDefinition: 0,
  chinHeight: 0,
  jawAngle: 0,
}

const CONTROLS = [
  { key: 'chinProjection', title: 'Chin Projection', description: 'Adjust the forward projection of the chin.', min: 0, max: 50 },
  { key: 'jawWidth', title: 'Jaw Width', description: 'Expand or narrow the lower jaw.', min: -50, max: 50 },
  { key: 'jawDefinition', title: 'Jawline Definition', description: 'Adjust the prominence of the jawline contour.', min: -50, max: 50 },
  { key: 'chinHeight', title: 'Chin Height', description: 'Adjust the vertical length of the chin.', min: -50, max: 50 },
  { key: 'jawAngle', title: 'Jaw Angle', description: 'Adjust the prominence of both mandibular angles.', min: -50, max: 50 },
]

function smoothBrushWeight(distance, radius) {
  const t = THREE.MathUtils.clamp(1 - distance / radius, 0, 1)
  return t * t * (3 - 2 * t)
}

function FaceMesh({ modelUrl, isAfter, params, landmarkData, sculptEnabled, brushRadius, brushStrength, sculptResetKey }) {
  const loadedObject = useLoader(OBJLoader, modelUrl)
  const dragRef = useRef(null)
  const changedMeshesRef = useRef(new Set())

  const face = useMemo(() => {
    const object = loadedObject.clone(true)
    const bounds = new THREE.Box3().setFromObject(loadedObject)
    const center = bounds.getCenter(new THREE.Vector3())
    const size = bounds.getSize(new THREE.Vector3())
    const maxDimension = Math.max(size.x, size.y, size.z) || 1
    const scale = 2.5 / maxDimension

    object.traverse(child => {
      if (!child.isMesh) return

      const geometry = isAfter
        ? applyFacialDeformations(child.geometry, landmarkData, params)
        : child.geometry.clone()
      const positions = geometry.getAttribute('position')

      for (let i = 0; i < positions.count; i++) {
        positions.setXYZ(
          i,
          (positions.getX(i) - center.x) * scale,
          (positions.getY(i) - center.y) * scale,
          (positions.getZ(i) - center.z) * scale,
        )
      }

      positions.needsUpdate = true
      geometry.computeVertexNormals()
      geometry.computeBoundingBox()
      geometry.computeBoundingSphere()
      child.geometry = geometry

      const materials = Array.isArray(child.material)
        ? child.material.map(material => material.clone())
        : child.material.clone()

      const configureMaterial = material => {
        material.side = THREE.DoubleSide
        material.vertexColors = Boolean(geometry.attributes.color)
        material.needsUpdate = true
      }

      if (Array.isArray(materials)) materials.forEach(configureMaterial)
      else configureMaterial(materials)
      child.material = materials
    })

    return object
  }, [loadedObject, isAfter, params, landmarkData, sculptResetKey])

  useEffect(() => {
    dragRef.current = null
    changedMeshesRef.current.clear()
  }, [sculptEnabled, sculptResetKey])

  const handlePointerDown = event => {
    if (!isAfter || !sculptEnabled || event.button !== 0) return
    event.stopPropagation()
    const mesh = event.object
    dragRef.current = {
      mesh,
      previousPoint: mesh.worldToLocal(event.point.clone()),
    }
    changedMeshesRef.current.add(mesh)
    document.body.style.cursor = 'grabbing'
  }

  const handlePointerMove = event => {
    if (!isAfter || !sculptEnabled || !dragRef.current) return
    event.stopPropagation()
    const { mesh, previousPoint } = dragRef.current
    if (event.object !== mesh) return

    const currentPoint = mesh.worldToLocal(event.point.clone())
    const delta = currentPoint.clone().sub(previousPoint)
    const maxStep = 0.035
    if (delta.length() > maxStep) delta.setLength(maxStep)
    if (delta.lengthSq() < 1e-10) return

    const positions = mesh.geometry.getAttribute('position')
    const radius = Math.max(0.015, brushRadius)
    const movement = delta.multiplyScalar(brushStrength)
    const start = Math.max(0, 0)

    for (let i = start; i < positions.count; i++) {
      const vertex = new THREE.Vector3(positions.getX(i), positions.getY(i), positions.getZ(i))
      const distance = vertex.distanceTo(currentPoint)
      if (distance >= radius) continue
      const weight = smoothBrushWeight(distance, radius)
      vertex.addScaledVector(movement, weight)
      positions.setXYZ(i, vertex.x, vertex.y, vertex.z)
    }

    positions.needsUpdate = true
    mesh.geometry.computeBoundingSphere()
    dragRef.current.previousPoint = currentPoint
  }

  const finishSculpt = event => {
    if (!dragRef.current) return
    event?.stopPropagation?.()
    changedMeshesRef.current.forEach(mesh => {
      mesh.geometry.computeVertexNormals()
      mesh.geometry.computeBoundingBox()
      mesh.geometry.computeBoundingSphere()
    })
    dragRef.current = null
    document.body.style.cursor = ''
  }

  return (
    <primitive
      object={face}
      dispose={null}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finishSculpt}
      onPointerCancel={finishSculpt}
      onPointerOut={finishSculpt}
      onPointerOver={event => {
        if (isAfter && sculptEnabled) event.stopPropagation()
      }}
    />
  )
}

function FaceScene({ modelUrl, isAfter, params, landmarkData, sculptEnabled, brushRadius, brushStrength, sculptResetKey }) {
  return (
    <Canvas camera={{ position: [0, 0, 3.5], fov: 42 }} gl={{ antialias: true }}>
      <color attach="background" args={['#151a20']} />
      <ambientLight intensity={1.8} />
      <directionalLight position={[3, 4, 5]} intensity={2.5} />
      <directionalLight position={[-3, 1, -3]} intensity={1} />
      <Suspense fallback={null}>
        <FaceMesh
          modelUrl={modelUrl}
          isAfter={isAfter}
          params={params}
          landmarkData={landmarkData}
          sculptEnabled={sculptEnabled}
          brushRadius={brushRadius}
          brushStrength={brushStrength}
          sculptResetKey={sculptResetKey}
        />
      </Suspense>
      <Grid position={[0, -1.25, 0]} args={[8, 8]} cellColor="#27343a" sectionColor="#34534e" fadeDistance={8} />
      <OrbitControls enableDamping minDistance={1.5} maxDistance={8} enabled={!sculptEnabled || !isAfter} />
    </Canvas>
  )
}

export default function FaceViewer({ modelUrl, imageUrl, landmarksUrl }) {
  const [params, setParams] = useState(DEFAULT_PARAMS)
  const [landmarkData, setLandmarkData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [sculptEnabled, setSculptEnabled] = useState(false)
  const [brushRadius, setBrushRadius] = useState(0.22)
  const [brushStrength, setBrushStrength] = useState(0.65)
  const [sculptResetKey, setSculptResetKey] = useState(0)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError('')
    setLandmarkData(null)
    setParams({ ...DEFAULT_PARAMS })
    setSculptEnabled(false)
    setSculptResetKey(value => value + 1)

    fetch(landmarksUrl)
      .then(response => {
        if (!response.ok) throw new Error('Could not load facial landmarks.')
        return response.json()
      })
      .then(data => {
        if (!data.landmarks || !data.chin_polygon_order || !data.jawline_polygon_order) {
          throw new Error('Landmark JSON is missing chin or jawline information.')
        }
        for (let i = 0; i < 17; i++) {
          if (!data.landmarks[String(i)]) throw new Error(`Missing jawline landmark ${i}.`)
        }
        if (cancelled) return
        setLandmarkData(data)
        setLoading(false)
      })
      .catch(err => {
        if (cancelled) return
        setError(err.message)
        setLoading(false)
      })

    return () => { cancelled = true }
  }, [landmarksUrl])

  const updateParam = (key, value) => {
    setParams(previous => ({ ...previous, [key]: value }))
    setSculptResetKey(current => current + 1)
  }

  const resetParam = key => {
    setParams(previous => ({ ...previous, [key]: DEFAULT_PARAMS[key] }))
    setSculptResetKey(current => current + 1)
  }

  const resetAll = () => {
    setParams({ ...DEFAULT_PARAMS })
    setSculptResetKey(current => current + 1)
  }

  const resetSculpt = () => setSculptResetKey(current => current + 1)

  if (loading) return <div className="viewer-message">Preparing the facial preview…</div>
  if (error) return <div className="viewer-message viewer-error">{error}</div>

  return (
    <section className="face-workbench">
      <aside className="parameter-panel">
        <div className="parameter-panel-heading">
          <div>
            <div className="section-kicker">ADJUSTMENTS</div>
            <h3>Facial parameters</h3>
          </div>
          <button className="text-button" onClick={resetAll}>Reset all</button>
        </div>

        <div className="parameter-list">
          {CONTROLS.map(control => (
            <div className="parameter-control" key={control.key}>
              <div className="parameter-title-row">
                <label htmlFor={`control-${control.key}`}>{control.title}</label>
                <output>{params[control.key] > 0 ? `+${params[control.key]}` : params[control.key]}</output>
              </div>
              <p>{control.description}</p>
              <input
                id={`control-${control.key}`}
                type="range"
                min={control.min}
                max={control.max}
                step="1"
                value={params[control.key]}
                onChange={event => updateParam(control.key, Number(event.target.value))}
              />
              <div className="range-labels">
                <span>{control.min}</span>
                <button className="text-button" onClick={() => resetParam(control.key)}>Reset</button>
                <span>+{control.max}</span>
              </div>
            </div>
          ))}
        </div>

        <div className="sculpt-panel">
          <div className="sculpt-panel-heading">
            <div>
              <div className="section-kicker">MANUAL EDITING</div>
              <h3>Brush sculpting</h3>
            </div>
            <span className={`sculpt-status ${sculptEnabled ? 'active' : ''}`}>{sculptEnabled ? 'ON' : 'OFF'}</span>
          </div>
          <p className="sculpt-help">Enable sculpt mode, then click and drag directly on the adjusted 3D face to move a local area.</p>
          <button className={`sculpt-toggle ${sculptEnabled ? 'active' : ''}`} onClick={() => setSculptEnabled(value => !value)}>
            {sculptEnabled ? 'Exit sculpt mode' : 'Enable sculpt mode'}
          </button>
          <label className="sculpt-range-label" htmlFor="brush-radius">Brush radius <output>{brushRadius.toFixed(2)}</output></label>
          <input id="brush-radius" type="range" min="0.06" max="0.55" step="0.01" value={brushRadius} onChange={event => setBrushRadius(Number(event.target.value))} />
          <label className="sculpt-range-label" htmlFor="brush-strength">Brush strength <output>{Math.round(brushStrength * 100)}%</output></label>
          <input id="brush-strength" type="range" min="0.1" max="1.5" step="0.05" value={brushStrength} onChange={event => setBrushStrength(Number(event.target.value))} />
          <button className="sculpt-reset" onClick={resetSculpt}>Reset manual sculpt</button>
          <small className="sculpt-note">Current tool: Grab. Slider changes or switching views reset manual sculpt edits. Undo/redo and additional brushes will be added next.</small>
        </div>

        <div className="parameter-footnote">Changes are a visual geometry simulation, not a clinical prediction.</div>
      </aside>

      <div className="comparison-area">
        <div className="comparison-heading">
          <div>
            <div className="section-kicker">MESH COMPARISON</div>
            <h3>Original and adjusted preview</h3>
          </div>
          <span className="comparison-hint">{sculptEnabled ? 'Sculpt mode: drag on the simulation mesh' : 'Drag to rotate · Scroll to zoom'}</span>
        </div>

        <div className="comparison-grid">
          <article className="comparison-card">
            <div className="comparison-card-heading"><span>ORIGINAL</span><small>Before adjustments</small></div>
            <div className="mesh-canvas">
              <FaceScene modelUrl={modelUrl} isAfter={false} params={DEFAULT_PARAMS} landmarkData={landmarkData} sculptEnabled={false} brushRadius={brushRadius} brushStrength={brushStrength} sculptResetKey={0} />
            </div>
          </article>
          <article className="comparison-card adjusted">
            <div className="comparison-card-heading"><span>SIMULATION</span><small>{sculptEnabled ? 'Grab brush active' : 'Current parameters'}</small></div>
            <div className={`mesh-canvas ${sculptEnabled ? 'sculpt-canvas' : ''}`}>
              <FaceScene modelUrl={modelUrl} isAfter params={params} landmarkData={landmarkData} sculptEnabled={sculptEnabled} brushRadius={brushRadius} brushStrength={brushStrength} sculptResetKey={sculptResetKey} />
            </div>
          </article>
        </div>

        <div className="source-photo-row">
          <img src={imageUrl} alt="Source photograph for this view" />
          <div><strong>Source photograph</strong><span>Used to generate this view's reconstruction.</span></div>
        </div>
      </div>
    </section>
  )
}
