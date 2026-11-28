
import { useEffect, useMemo, useState, Suspense } from 'react'
import { Canvas, useLoader } from '@react-three/fiber'
import { OrbitControls, Grid } from '@react-three/drei'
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
  {
    key: 'chinProjection',
    title: 'Chin Projection',
    description: 'Adjust the forward projection of the chin.',
    min: 0,
    max: 50,
  },
  {
    key: 'jawWidth',
    title: 'Jaw Width',
    description: 'Expand or narrow the lower jaw.',
    min: -50,
    max: 50,
  },
  {
    key: 'jawDefinition',
    title: 'Jawline Definition',
    description: 'Adjust the prominence of the jawline contour.',
    min: -50,
    max: 50,
  },
  {
    key: 'chinHeight',
    title: 'Chin Height',
    description: 'Adjust the vertical length of the chin.',
    min: -50,
    max: 50,
  },
  {
    key: 'jawAngle',
    title: 'Jaw Angle',
    description: 'Adjust the prominence of both mandibular angles.',
    min: -50,
    max: 50,
  },
]

function FaceMesh({ modelUrl, isAfter, params, landmarkData }) {
  const loadedObject = useLoader(OBJLoader, modelUrl)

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
        ? applyFacialDeformations(
            child.geometry,
            landmarkData,
            params
          )
        : child.geometry.clone()

      const positions = geometry.getAttribute('position')

      // Apply identical centering and scaling to both viewers.
      for (let i = 0; i < positions.count; i++) {
        positions.setXYZ(
          i,
          (positions.getX(i) - center.x) * scale,
          (positions.getY(i) - center.y) * scale,
          (positions.getZ(i) - center.z) * scale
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

      if (Array.isArray(materials)) {
        materials.forEach(configureMaterial)
      } else {
        configureMaterial(materials)
      }

      child.material = materials
    })

    return object
  }, [loadedObject, isAfter, params, landmarkData])

  return <primitive object={face} dispose={null} />
}

function FaceScene({ modelUrl, isAfter, params, landmarkData }) {
  return (
    <Canvas
      camera={{ position: [0, 0, 3.5], fov: 42 }}
      gl={{ antialias: true }}
    >
      <color attach="background" args={['#111016']} />

      <ambientLight intensity={1.8} />

      <directionalLight
        position={[3, 4, 5]}
        intensity={2.5}
      />

      <directionalLight
        position={[-3, 1, -3]}
        intensity={1}
      />

      <Suspense fallback={null}>
        <FaceMesh
          modelUrl={modelUrl}
          isAfter={isAfter}
          params={params}
          landmarkData={landmarkData}
        />
      </Suspense>

      <Grid
        position={[0, -1.25, 0]}
        args={[8, 8]}
        cellColor="#393044"
        sectionColor="#7251a5"
        fadeDistance={8}
      />

      <OrbitControls
        enableDamping
        minDistance={1.5}
        maxDistance={8}
      />
    </Canvas>
  )
}

export default function FaceViewer({
  modelUrl,
  imageUrl,
  landmarksUrl,
}) {
  const [params, setParams] = useState(DEFAULT_PARAMS)
  const [landmarkData, setLandmarkData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false

    setLoading(true)
    setError('')
    setLandmarkData(null)
    setParams({ ...DEFAULT_PARAMS })

    fetch(landmarksUrl)
      .then(response => {
        if (!response.ok) {
          throw new Error('Could not load facial landmarks.')
        }

        return response.json()
      })
      .then(data => {
        if (
          !data.landmarks ||
          !data.chin_polygon_order ||
          !data.jawline_polygon_order
        ) {
          throw new Error(
            'Landmark JSON is missing chin or jawline information.'
          )
        }

        for (let i = 0; i < 17; i++) {
          if (!data.landmarks[String(i)]) {
            throw new Error(`Missing jawline landmark ${i}.`)
          }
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

    return () => {
      cancelled = true
    }
  }, [landmarksUrl])

  const updateParam = (key, value) => {
    setParams(previous => ({
      ...previous,
      [key]: value,
    }))
  }

  const resetParam = key => {
    setParams(previous => ({
      ...previous,
      [key]: DEFAULT_PARAMS[key],
    }))
  }

  const resetAll = () => {
    setParams({ ...DEFAULT_PARAMS })
  }

  if (loading) {
    return (
      <p style={{ textAlign: 'center', color: '#b58aff' }}>
        Preparing your facial simulation...
      </p>
    )
  }

  if (error) {
    return (
      <p style={{ textAlign: 'center', color: '#ff8585' }}>
        {error}
      </p>
    )
  }

  return (
    <section style={{ width: '100%', marginTop: '35px' }}>
      <h2 style={{ textAlign: 'center' }}>
        Before & After Simulation
      </h2>

      <p style={{ textAlign: 'center', color: '#aaa6b5' }}>
        Compare your original facial geometry with the simulation.
      </p>

      <div
        style={{
          display: 'flex',
          justifyContent: 'center',
          margin: '25px 0',
        }}
      >
        <img
          src={imageUrl}
          alt="Original uploaded photograph"
          style={{
            maxWidth: '220px',
            maxHeight: '240px',
            objectFit: 'contain',
            borderRadius: '12px',
            border: '1px solid #393044',
          }}
        />
      </div>

      {/* Before and After viewers */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
          gap: '16px',
          marginTop: '25px',
        }}
      >
        <div
          style={{
            border: '1px solid #393044',
            borderRadius: '14px',
            overflow: 'hidden',
            background: '#111016',
          }}
        >
          <h3 style={{ textAlign: 'center', color: '#c9b8e8', padding: '8px' }}>
            BEFORE
          </h3>

          <div style={{ height: '360px' }}>
            <FaceScene
              modelUrl={modelUrl}
              isAfter={false}
              params={DEFAULT_PARAMS}
              landmarkData={landmarkData}
            />
          </div>

          <p style={{ textAlign: 'center', color: '#9994a6' }}>
            Original 3D reconstruction
          </p>
        </div>

        <div
          style={{
            border: '1px solid #704bc0',
            borderRadius: '14px',
            overflow: 'hidden',
            background: '#111016',
          }}
        >
          <h3 style={{ textAlign: 'center', color: '#b58aff', padding: '8px' }}>
            AFTER
          </h3>

          <div style={{ height: '360px' }}>
            <FaceScene
              modelUrl={modelUrl}
              isAfter={true}
              params={params}
              landmarkData={landmarkData}
            />
          </div>

          <p style={{ textAlign: 'center', color: '#b58aff' }}>
            Modified facial geometry
          </p>
        </div>
      </div>

      {/* Facial adjustment controls */}
      <div
        style={{
          marginTop: '30px',
          padding: '25px',
          border: '1px solid #393044',
          borderRadius: '14px',
          background: '#181520',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '12px',
          }}
        >
          <h2 style={{ margin: 0 }}>Facial Geometry Adjustments</h2>

          <button
            className="remove-button"
            onClick={resetAll}
          >
            Reset All
          </button>
        </div>

        {CONTROLS.map(control => (
          <div
            key={control.key}
            style={{
              marginTop: '28px',
              paddingBottom: '20px',
              borderBottom: '1px solid #393044',
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '12px',
              }}
            >
              <h3 style={{ margin: 0 }}>{control.title}</h3>

              <strong style={{ color: '#b58aff' }}>
                {params[control.key]}
              </strong>
            </div>

            <p style={{ color: '#aaa6b5', fontSize: '13px' }}>
              {control.description}
            </p>

            <input
              type="range"
              min={control.min}
              max={control.max}
              step="1"
              value={params[control.key]}
              onChange={event =>
                updateParam(control.key, Number(event.target.value))
              }
              style={{
                width: '100%',
                accentColor: '#a276ff',
              }}
            />

            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <span style={{ color: '#9994a6', fontSize: '12px' }}>
                {control.min}
              </span>

              <button
                className="remove-button"
                onClick={() => resetParam(control.key)}
              >
                Reset
              </button>

              <span style={{ color: '#9994a6', fontSize: '12px' }}>
                {control.max}
              </span>
            </div>
          </div>
        ))}
      </div>

      <p
        style={{
          textAlign: 'center',
          color: '#777181',
          fontSize: '11px',
          marginTop: '15px',
        }}
      >
        Visual geometry simulation · Not a clinical prediction
      </p>
    </section>
  )
}