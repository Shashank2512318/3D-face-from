// Shared influence calculations in the [width, vertical] plane.
export function isInsidePolygon(x, y, polygon) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, yi] = polygon[i], [xj, yj] = polygon[j];
    if ((yi > y) !== (yj > y) &&
        x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export function distanceToSegment(px, py, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const len2 = dx * dx + dy * dy;
  if (!len2) return Math.hypot(px - a[0], py - a[1]);
  const t = Math.max(0, Math.min(1,
    ((px - a[0]) * dx + (py - a[1]) * dy) / len2));
  return Math.hypot(px - (a[0] + t * dx), py - (a[1] + t * dy));
}

export function smoothstep(v) {
  const t = Math.max(0, Math.min(1, v));
  return t * t * (3 - 2 * t);
}

export function gaussian(d, r) {
  return r > 0 ? Math.exp(-0.5 * (d / r) ** 2) : 0;
}

export function getPolygonCentroid(poly) {
  if (!Array.isArray(poly) || poly.length < 3) {
    throw new Error("A polygon needs at least three points.");
  }
  let area = 0, cx = 0, cy = 0;
  for (let i = 0; i < poly.length; i++) {
    const [x1, y1] = poly[i];
    const [x2, y2] = poly[(i + 1) % poly.length];
    const cross = x1 * y2 - x2 * y1;
    area += cross;
    cx += (x1 + x2) * cross;
    cy += (y1 + y2) * cross;
  }
  if (Math.abs(area) < 1e-8) {
    return [
      poly.reduce((sum, p) => sum + p[0], 0) / poly.length,
      poly.reduce((sum, p) => sum + p[1], 0) / poly.length,
    ];
  }
  return [cx / (3 * area), cy / (3 * area)];
}

function bounds(poly) {
  const xs = poly.map(p => p[0]);
  const ys = poly.map(p => p[1]);
  return {
    minX: Math.min(...xs), maxX: Math.max(...xs),
    minY: Math.min(...ys), maxY: Math.max(...ys),
  };
}

function edgeDistance(x, y, poly) {
  let minimum = Infinity;
  for (let i = 0; i < poly.length; i++) {
    minimum = Math.min(minimum,
      distanceToSegment(x, y, poly[i], poly[(i + 1) % poly.length]));
  }
  return minimum;
}

export function getChinWeight(width, vertical, c) {
  const { chinPolygon: polygon, chinCentroid: center, chinBounds: b } = c;
  if (!isInsidePolygon(width, vertical, polygon)) return 0;
  const edge = edgeDistance(width, vertical, polygon);
  const rw = Math.max((b.maxX - b.minX) * 0.38, 1);
  const rh = Math.max((b.maxY - b.minY) * 0.42, 1);
  const dw = (width - center[0]) / rw;
  const dh = (vertical - center[1]) / rh;
  return smoothstep(edge / 55) * Math.exp(-1.5 * (dw * dw + dh * dh));
}

export function getJawlineDistance(width, vertical, jawline) {
  let minimum = Infinity;
  for (let i = 0; i < jawline.length - 1; i++) {
    minimum = Math.min(minimum,
      distanceToSegment(width, vertical, jawline[i], jawline[i + 1]));
  }
  return minimum;
}

// A tighter influence band dedicated to width changes. The previous 95-unit
// Gaussian was shared with jawline prominence and spread width movement too
// far into the cheeks and upper face.
export function getJawWidthWeight(width, vertical, c) {
  const distance = getJawlineDistance(width, vertical, c.jawline);
  const contourWeight = gaussian(distance, c.jawWidthRadius ?? 38);
  const { minY, maxY } = c.jawlineBounds;
  const lowerFade = smoothstep((vertical - (minY - 30)) / 35);
  const upperFade = smoothstep(((maxY + 35) - vertical) / 35);
  return contourWeight * lowerFade * upperFade;
}

export function getAngleWeight(width, vertical, point, radius = 85) {
  return gaussian(Math.hypot(width - point[0], vertical - point[1]), radius);
}

export function createDeformationContext(data) {
  const landmarks = data?.landmarks;
  if (!landmarks || !Array.isArray(data.chin_polygon_order)) {
    throw new Error("Invalid facial landmark data.");
  }
  const idx = axis => ({ x: 0, y: 1, z: 2 })[axis];
  const forwardAxis = data.forward_axis ?? "z";
  const widthAxis = data.width_axis ?? (forwardAxis === "z" ? "x" : "z");
  const verticalAxis = data.vertical_axis ?? "y";
  if (![forwardAxis, widthAxis, verticalAxis].every(a => ["x", "y", "z"].includes(a)) ||
      new Set([forwardAxis, widthAxis, verticalAxis]).size !== 3) {
    throw new Error("Invalid forward/width/vertical axes.");
  }
  const fi = idx(forwardAxis), wi = idx(widthAxis), vi = idx(verticalAxis);
  const point3 = (id, label) => {
    const point = landmarks[String(id)];
    if (!Array.isArray(point) || point.length < 3 ||
        !point.slice(0, 3).every(value => Number.isFinite(Number(value)))) {
      throw new Error(`Missing or invalid ${label} landmark ${id}.`);
    }
    return point.slice(0, 3).map(Number);
  };
  const chin3 = data.chin_polygon_order.map(id => point3(id, "chin"));
  const jawIds = data.jawline_polygon_order ?? Array.from({ length: 17 }, (_, i) => i);
  const jaw3 = jawIds.map(id => point3(id, "jawline"));
  if (chin3.length < 3 || jaw3.length < 3) {
    throw new Error("Insufficient chin or jawline landmarks.");
  }
  const left3 = point3(4, "mandibular angle");
  const right3 = point3(12, "mandibular angle");
  const start3 = point3(0, "jawline endpoint");
  const end3 = point3(16, "jawline endpoint");
  const plane = point => [point[wi], point[vi]];
  const chinPolygon = chin3.map(plane);
  const jawline = jaw3.map(plane);
  const forwardSign = Number(data.forward_sign ?? 1);
  if (![1, -1].includes(forwardSign)) {
    throw new Error("forward_sign must be 1 or -1.");
  }
  return {
    chinPolygon,
    chinCentroid: getPolygonCentroid(chinPolygon),
    chinBounds: bounds(chinPolygon),
    jawline,
    jawlineBounds: bounds(jawline),
    jawWidthRadius: 38,
    leftAngle: plane(left3),
    rightAngle: plane(right3),
    leftAngle3: left3,
    rightAngle3: right3,
    centerWidth: (start3[wi] + end3[wi]) / 2,
    forwardAxis,
    forwardIndex: fi,
    forwardSign,
    widthAxis,
    widthIndex: wi,
    verticalAxis,
    verticalIndex: vi,
  };
}
