
function isInsidePolygon(x, y, polygon) {
  let inside = false

  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, yi] = polygon[i]
    const [xj, yj] = polygon[j]

    const intersects =
      (yi > y) !== (yj > y) &&
      x < ((xj - xi) * (y - yi)) / (yj - yi) + xi

    if (intersects) inside = !inside
  }

  return inside
}

function distanceToSegment(px, py, a, b) {
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  const lengthSquared = dx * dx + dy * dy

  if (lengthSquared === 0) {
    return Math.hypot(px - a[0], py - a[1])
  }

  const t = Math.max(
    0,
    Math.min(
      1,
      ((px - a[0]) * dx + (py - a[1]) * dy) / lengthSquared
    )
  )

  return Math.hypot(
    px - (a[0] + t * dx),
    py - (a[1] + t * dy)
  )
}

function smoothstep(value) {
  const t = Math.max(0, Math.min(1, value))
  return t * t * (3 - 2 * t)
}

function gaussian(distance, radius) {
  return Math.exp(-0.5 * (distance / radius) ** 2)
}

function getPolygonCentroid(polygon) {
  let area = 0
  let cx = 0
  let cy = 0

  for (let i = 0; i < polygon.length; i++) {
    const [x1, y1] = polygon[i]
    const [x2, y2] = polygon[(i + 1) % polygon.length]

    const cross = x1 * y2 - x2 * y1

    area += cross
    cx += (x1 + x2) * cross
    cy += (y1 + y2) * cross
  }

  if (Math.abs(area) < 1e-8) {
    return [
      polygon.reduce((sum, p) => sum + p[0], 0) / polygon.length,
      polygon.reduce((sum, p) => sum + p[1], 0) / polygon.length,
    ]
  }

  return [cx / (3 * area), cy / (3 * area)]
}

function getChinWeight(x, y, polygon) {
  if (!isInsidePolygon(x, y, polygon)) return 0

  let edgeDistance = Infinity

  for (let i = 0; i < polygon.length; i++) {
    edgeDistance = Math.min(
      edgeDistance,
      distanceToSegment(
        x,
        y,
        polygon[i],
        polygon[(i + 1) % polygon.length]
      )
    )
  }

  const [centerX, centerY] = getPolygonCentroid(polygon)

  const minX = Math.min(...polygon.map(p => p[0]))
  const maxX = Math.max(...polygon.map(p => p[0]))
  const minY = Math.min(...polygon.map(p => p[1]))
  const maxY = Math.max(...polygon.map(p => p[1]))

  const radiusX = Math.max((maxX - minX) * 0.38, 1)
  const radiusY = Math.max((maxY - minY) * 0.42, 1)

  const dx = (x - centerX) / radiusX
  const dy = (y - centerY) / radiusY

  const edgeWeight = smoothstep(edgeDistance / 55)
  const gaussianWeight = Math.exp(-1.5 * (dx * dx + dy * dy))

  return edgeWeight * gaussianWeight
}

function getJawlineDistance(x, y, jawline) {
  let minDistance = Infinity

  for (let i = 0; i < jawline.length - 1; i++) {
    minDistance = Math.min(
      minDistance,
      distanceToSegment(x, y, jawline[i], jawline[i + 1])
    )
  }

  return minDistance
}

function getAngleWeight(x, y, landmark, radius = 90) {
  const distance = Math.hypot(
    x - landmark[0],
    y - landmark[1]
  )

  return gaussian(distance, radius)
}

export function applyFacialDeformations(
  originalGeometry,
  landmarkData,
  params
) {
  const geometry = originalGeometry.clone()
  const position = geometry.getAttribute('position')

  if (!position) {
    throw new Error('Mesh has no position attribute.')
  }

  const landmarks = landmarkData.landmarks

  if (!landmarks || !landmarkData.chin_polygon_order) {
    throw new Error('Invalid facial landmark data.')
  }

  // Chin polygon
  const chinPolygon = landmarkData.chin_polygon_order.map(id => {
    const point = landmarks[String(id)]

    if (!point) {
      throw new Error(`Missing chin landmark ${id}`)
    }

    return [point[0], point[1]]
  })

  // Complete jawline contour
  const jawlineIds =
    landmarkData.jawline_polygon_order ??
    Array.from({ length: 17 }, (_, i) => i)

  const jawline = jawlineIds.map(id => {
    const point = landmarks[String(id)]

    if (!point) {
      throw new Error(`Missing jawline landmark ${id}`)
    }

    return [point[0], point[1]]
  })

  if (jawline.length < 3) {
    throw new Error('Insufficient jawline landmarks.')
  }

  // Bilateral mandibular angle reference points
  const leftAngle = landmarks['4']
  const rightAngle = landmarks['12']

  if (!leftAngle || !rightAngle) {
    throw new Error('Missing mandibular angle landmarks.')
  }

  const leftEndpoint = landmarks['0']
  const rightEndpoint = landmarks['16']

  const centerX =
    (leftEndpoint[0] + rightEndpoint[0]) / 2

  const forwardSign = landmarkData.forward_sign ?? 1

  const {
    chinProjection = 0,
    jawWidth = 0,
    jawDefinition = 0,
    chinHeight = 0,
    jawAngle = 0,
  } = params

  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i)
    const y = position.getY(i)
    const z = position.getZ(i)

    // Calculate all weights from ORIGINAL coordinates.
    const chinWeight = getChinWeight(x, y, chinPolygon)

    const jawDistance = getJawlineDistance(x, y, jawline)
    const jawWeight = gaussian(jawDistance, 95)

    const leftWeight = getAngleWeight(x, y, leftAngle, 85)
    const rightWeight = getAngleWeight(x, y, rightAngle, 85)

    let dx = 0
    let dy = 0
    let dz = 0

    // 1. Chin projection: forward/backward.
    dz += chinProjection * chinWeight

    // 2. Jaw width: bilateral horizontal expansion.
    const widthStrength = (jawWidth / 50) * 0.12

    dx += (x - centerX) * widthStrength * jawWeight

    // 3. Jawline definition: localized contour prominence.
    dz +=
      forwardSign *
      (jawDefinition / 50) *
      20 *
      jawWeight

    // 4. Chin height: positive value lengthens downward.
    dy -= chinHeight * 0.7 * chinWeight

    // 5. Jaw angle: bilateral localized expansion and prominence.
    const angleStrength = jawAngle / 50

    dx +=
      (leftAngle[0] < centerX ? -1 : 1) *
      angleStrength *
      15 *
      leftWeight

    dx +=
      (rightAngle[0] < centerX ? -1 : 1) *
      angleStrength *
      15 *
      rightWeight

    dz +=
      forwardSign *
      angleStrength *
      12 *
      (leftWeight + rightWeight)

    position.setXYZ(
      i,
      x + dx,
      y + dy,
      z + dz
    )
  }

  position.needsUpdate = true

  geometry.computeVertexNormals()
  geometry.computeBoundingBox()
  geometry.computeBoundingSphere()

  return geometry
}