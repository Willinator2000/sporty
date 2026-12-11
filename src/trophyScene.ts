export const TROPHY_SHAPES = [
  'cup',
  'shield',
  'medal',
  'atp-finals',
  'pan-medal',
  'ao-men',
  'ao-women',
  'rg-men',
  'rg-women',
  'wimbledon-men',
  'wimbledon-women',
  'us-men',
  'us-women',
  'world-cup',
  'ucl',
  'meisterschale',
  'larry-obrien',
  'ibjjf-medal',
  'marathon-medal',
  'gamification-medal',
  'host-trophy',
  'certificate',
] as const

export type TrophyShape = (typeof TROPHY_SHAPES)[number]

export type TrophyFinish =
  | 'chrome'
  | 'gold'
  | 'silver'
  | 'bronze'
  | 'platinum'
  | 'rose-gold'
  | 'chrome-gold'

type Point = readonly [number, number, number]
type ProfilePoint = readonly [radius: number, height: number]
type FacePoint = readonly [x: number, y: number]
type Vertex = readonly [point: Point, normal: Point, finish: number]

const turn = Math.PI * 2
const resolutions = 56

// Material codes (non-overlapping with legacy [0.0, 1.0] chrome-to-graphite range)
const silver = .02
const gold = 2
const marble = 3
const green = 4
const blue = 5
const brushedGold = 6
const roseGold = 7
const bronze = 8
const burgundy = 9
const platinum = 10

function resolveFinishMaterials(finish?: TrophyFinish): { primary: number; accent: number; trim: number } {
  switch (finish) {
    case 'gold':
      return { primary: gold, accent: brushedGold, trim: gold }
    case 'bronze':
      return { primary: bronze, accent: brushedGold, trim: bronze }
    case 'platinum':
      return { primary: platinum, accent: silver, trim: platinum }
    case 'rose-gold':
      return { primary: roseGold, accent: brushedGold, trim: roseGold }
    case 'chrome-gold':
      return { primary: silver, accent: gold, trim: brushedGold }
    case 'silver':
      return { primary: silver, accent: platinum, trim: silver }
    case 'chrome':
    default:
      return { primary: silver, accent: platinum, trim: silver }
  }
}

function normalized(x: number, y: number, z: number): Point {
  const length = Math.hypot(x, y, z) || 1
  return [x / length, y / length, z / length]
}

function writeTriangle(mesh: number[], a: Vertex, b: Vertex, c: Vertex) {
  for (const [point, normal, finish] of [a, b, c]) mesh.push(...point, ...normal, finish)
}

function quad(mesh: number[], a: Vertex, b: Vertex, c: Vertex, d: Vertex) {
  writeTriangle(mesh, a, b, c)
  writeTriangle(mesh, a, c, d)
}

function lathe(mesh: number[], profile: readonly ProfilePoint[], finish: number, segments = resolutions) {
  const rings = profile.map(([radius, height], index) => {
    const previous = profile[Math.max(0, index - 1)]
    const next = profile[Math.min(profile.length - 1, index + 1)]
    const run = next[0] - previous[0]
    const rise = next[1] - previous[1]
    return Array.from({ length: segments + 1 }, (_, step): Vertex => {
      const azimuth = step * turn / segments
      const x = Math.cos(azimuth)
      const z = Math.sin(azimuth)
      return [[radius * x, height, radius * z], normalized(x * rise, -run, z * rise), finish]
    })
  })

  for (let row = 1; row < rings.length; row++) {
    for (let column = 0; column < segments; column++) {
      quad(mesh, rings[row - 1][column], rings[row][column], rings[row][column + 1], rings[row - 1][column + 1])
    }
  }
}

function handle(mesh: number[], direction: number, knobs: readonly FacePoint[] = [[.57, .68], [1.01, .87], [.98, .30], [.32, .20]], finish = .02, radius = .043) {
  const length = 32
  const sides = 16
  const rings = Array.from({ length: length + 1 }, (_, step) => {
    const t = step / length
    const c = 1 - t
    const coordinate = (axis: 0 | 1) =>
      c ** 3 * knobs[0][axis] + 3 * c * c * t * knobs[1][axis] + 3 * c * t * t * knobs[2][axis] + t ** 3 * knobs[3][axis]
    const tangent = (axis: 0 | 1) =>
      3 * (c * c * (knobs[1][axis] - knobs[0][axis]) + 2 * t * c * (knobs[2][axis] - knobs[1][axis]) + t * t * (knobs[3][axis] - knobs[2][axis]))
    const x = direction * coordinate(0)
    const y = coordinate(1)
    const [normalX, normalY] = normalized(tangent(1), -direction * tangent(0), 0)
    return Array.from({ length: sides + 1 }, (_, segment): Vertex => {
      const angle = segment * turn / sides
      const normal: Point = [normalX * Math.cos(angle), normalY * Math.cos(angle), Math.sin(angle)]
      return [[x + radius * normal[0], y + radius * normal[1], radius * normal[2]], normal, finish]
    })
  })

  for (let row = 1; row < rings.length; row++) {
    for (let column = 0; column < sides; column++) {
      quad(mesh, rings[row - 1][column], rings[row][column], rings[row][column + 1], rings[row - 1][column + 1])
    }
  }
}

function strut(mesh: number[], a: Point, b: Point, radius: number, finish: number, sides = 12) {
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  const dz = b[2] - a[2]
  const axis = normalized(dx, dy, dz)
  const ref: Point = Math.abs(axis[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]
  const u = normalized(
    axis[1] * ref[2] - axis[2] * ref[1],
    axis[2] * ref[0] - axis[0] * ref[2],
    axis[0] * ref[1] - axis[1] * ref[0],
  )
  const v: Point = [
    axis[1] * u[2] - axis[2] * u[1],
    axis[2] * u[0] - axis[0] * u[2],
    axis[0] * u[1] - axis[1] * u[0],
  ]
  const ring = (center: Point) =>
    Array.from({ length: sides + 1 }, (_, step): Vertex => {
      const angle = step * turn / sides
      const cos = Math.cos(angle)
      const sin = Math.sin(angle)
      const normal: Point = [u[0] * cos + v[0] * sin, u[1] * cos + v[1] * sin, u[2] * cos + v[2] * sin]
      return [[center[0] + radius * normal[0], center[1] + radius * normal[1], center[2] + radius * normal[2]], normal, finish]
    })
  const ringA = ring(a)
  const ringB = ring(b)
  for (let i = 0; i < sides; i++) {
    quad(mesh, ringA[i], ringB[i], ringB[i + 1], ringA[i + 1])
  }
}

function bevel(
  mesh: number[],
  outline: readonly FacePoint[],
  centerY: number,
  front: number,
  back: number,
  finish: number,
  centerX?: number,
) {
  const cx = centerX ?? outline.reduce((sum, [x]) => sum + x, 0) / outline.length
  const edgeSize = Math.min((front - back) / 3, .054)
  const layers = [
    { z: back, scale: .88 },
    { z: back + edgeSize, scale: 1 },
    { z: front - edgeSize, scale: 1 },
    { z: front, scale: .88 },
  ].map(({ z, scale }) =>
    outline.map(([x, y]): Point => [cx + (x - cx) * scale, centerY + (y - centerY) * scale, z]),
  )
  const count = outline.length
  const vertex = (point: Point, normal: Point): Vertex => [point, normal, finish]
  for (let row = 1; row < layers.length; row++) {
    for (let side = 0; side < count; side++) {
      const next = (side + 1) % count
      const a = layers[row - 1][side]
      const b = layers[row - 1][next]
      const c = layers[row][next]
      const d = layers[row][side]
      const x = b[0] - a[0]
      const y = b[1] - a[1]
      const dx = d[0] - a[0]
      const dy = d[1] - a[1]
      const dz = d[2] - a[2]
      const normal = normalized(y * dz, -x * dz, x * dy - y * dx)
      quad(mesh, vertex(a, normal), vertex(b, normal), vertex(c, normal), vertex(d, normal))
    }
  }
  for (const [face, z, direction] of [[layers[0], back, -1], [layers[3], front, 1]] as const) {
    const normal: Point = [0, 0, direction]
    for (let index = 0; index < count; index++) {
      writeTriangle(mesh, vertex([cx, centerY, z], normal), vertex(face[index], normal), vertex(face[(index + 1) % count], normal))
    }
  }
}

function disk(radius: number, centerY: number, segments = resolutions, centerX = 0): FacePoint[] {
  return Array.from({ length: segments }, (_, index) => {
    const angle = index * turn / segments
    return [centerX + Math.cos(angle) * radius, centerY + radius * Math.sin(angle)]
  })
}

function starPolygon(cx: number, cy: number, outerR: number, innerR: number, points = 5): FacePoint[] {
  return Array.from({ length: points * 2 }, (_, index) => {
    const angle = Math.PI / 2 + index * Math.PI / points
    const radius = index % 2 === 0 ? outerR : innerR
    return [cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius]
  })
}

const base: ProfilePoint[] = [
  [0, -.99], [.45, -.99], [.49, -.983], [.51, -.964], [.512, -.925],
  [.493, -.904], [.493, -.79], [.475, -.765], [.41, -.75], [0, -.75],
]

function bands(mesh: number[], y: number, radius: number, size: number, finish: number) {
  lathe(mesh, [[radius - size, y - size], [radius, y - size], [radius + size, y], [radius, y + size], [radius - size, y + size]], finish)
}

function finial(mesh: number[], center: number, wide: number, tall: number, finish: number, segments = 36) {
  const rows = segments === 12 ? 8 : 18
  lathe(mesh, Array.from({ length: rows + 1 }, (_, step): ProfilePoint => {
    const theta = Math.PI * step / rows
    return [Math.sin(theta) * wide, center - Math.cos(theta) * tall]
  }), finish, segments)
}

function relief(mesh: number[], center: Point, scale: Point, angle: number, finish: number) {
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)]
  const start = mesh.length
  finial(mesh, 0, 1, 1, finish, 12)
  for (let i = start; i < mesh.length; i += 7) {
    const [x, y, z] = [mesh[i] * scale[0], mesh[i + 1] * scale[1], mesh[i + 2] * scale[2]]
    const [nx, ny, nz] = [mesh[i + 3] / scale[0], mesh[i + 4] / scale[1], mesh[i + 5] / scale[2]]
    const normal = normalized(nx * cos + nz * sin, ny, -nx * sin + nz * cos)
    mesh[i] = center[0] + x * cos + z * sin
    mesh[i + 1] = center[1] + y
    mesh[i + 2] = center[2] - x * sin + z * cos
    mesh[i + 3] = normal[0]
    mesh[i + 4] = normal[1]
    mesh[i + 5] = normal[2]
  }
}

function ornaments(mesh: number[], radius: number, y: number, count: number, size: Point, finish: number) {
  for (let i = 0; i < count; i++) {
    const angle = turn * i / count
    relief(mesh, [Math.sin(angle) * radius, y, Math.cos(angle) * radius], size, angle, finish)
  }
}

type CupDesign = {
  base: readonly ProfilePoint[]
  bowl: readonly ProfilePoint[]
  handles: readonly FacePoint[]
  secondCurl?: readonly FacePoint[]
  material?: number
  baseMaterial?: number
  rim: readonly [number, number]
  lid?: readonly ProfilePoint[]
}

const cups = {
  'ao-men': {
    base: [[0, -.93], [.40, -.93], [.44, -.90], [.43, -.80], [.31, -.76], [.24, -.68], [.21, -.57], [0, -.55]],
    bowl: [[.21, -.58], [.25, -.52], [.39, -.44], [.52, -.30], [.61, -.12], [.67, .17], [.66, .35], [.69, .40], [.70, .47], [.66, .53], [.61, .53], [.59, .48], [.60, .31], [.54, .02], [.45, -.20], [.29, -.39], [0, -.43]],
    handles: [[.58, .35], [1.37, .79], [1.36, -.45], [.49, -.22]],
    secondCurl: [[.61, .44], [1.27, .69], [1.14, -.27], [.56, -.11]],
    rim: [.42, .685],
  },
  'ao-women': {
    base: [[0, -.99], [.42, -.99], [.45, -.965], [.41, -.80], [.29, -.78], [.27, -.72], [.17, -.66], [.115, -.54], [.14, -.43], [0, -.43]],
    bowl: [[.13, -.45], [.18, -.34], [.24, -.26], [.32, -.13], [.38, .10], [.40, .33], [.43, .48], [.462, .52], [.44, .55], [.40, .54], [.365, .43], [.34, .30], [.27, .04], [.18, -.23], [0, -.33]],
    handles: [[.39, .38], [.94, .76], [.82, -.22], [.30, -.10]],
    rim: [.52, .45],
    lid: [[.447, .53], [.42, .563], [.35, .61], [.28, .65], [.21, .69], [.14, .72], [.073, .74], [.055, .79], [0, .79]],
  },
  'rg-men': {
    base: [[0, -.88], [.50, -.88], [.53, -.85], [.53, -.59], [.50, -.555], [0, -.555]],
    baseMaterial: marble,
    bowl: [[0, -.555], [.34, -.555], [.33, -.51], [.23, -.47], [.18, -.39], [.25, -.36], [.36, -.30], [.48, -.18], [.56, -.02], [.62, .12], [.65, .25], [.70, .30], [.706, .34], [.675, .366], [.62, .35], [.59, .21], [.54, .05], [.45, -.10], [.31, -.25], [0, -.38]],
    handles: [[.49, -.13], [1.36, .18], [.94, .62], [.69, .43]],
    secondCurl: [[.71, .42], [.53, .39], [.74, .23], [.81, .32]],
    rim: [.31, .69],
  },
  'rg-women': {
    base: [[0, -.97], [.48, -.97], [.51, -.945], [.51, -.76], [.48, -.725], [0, -.725]],
    baseMaterial: marble,
    bowl: [[0, -.725], [.35, -.725], [.34, -.68], [.24, -.643], [.148, -.57], [.134, -.46], [.183, -.39], [.30, -.32], [.41, -.20], [.49, -.05], [.53, .16], [.52, .32], [.57, .44], [.56, .49], [.51, .49], [.48, .37], [.44, .20], [.39, .04], [.30, -.16], [.20, -.26], [0, -.31]],
    handles: [[.40, -.18], [.99, .04], [.94, .48], [.57, .44]],
    rim: [.44, .56],
    lid: [[.55, .47], [.53, .50], [.46, .54], [.37, .61], [.30, .65], [.19, .67], [.13, .685], [.10, .74], [.065, .76], [0, .77]],
  },
  'wimbledon-men': {
    base: [[0, -.99], [.46, -.99], [.49, -.955], [.49, -.75], [.44, -.71], [0, -.71]],
    baseMaterial: marble,
    bowl: [[0, -.71], [.34, -.71], [.38, -.675], [.34, -.64], [.25, -.605], [.17, -.545], [.145, -.43], [.175, -.36], [.24, -.28], [.34, -.18], [.40, -.03], [.45, .14], [.46, .31], [.43, .44], [.46, .51], [.46, .55], [.41, .56], [.38, .49], [.39, .31], [.35, .13], [.27, -.02], [0, -.23]],
    handles: [[.44, .43], [.94, .75], [.92, -.51], [.26, -.27]],
    secondCurl: [[.42, .42], [.71, .62], [.75, .26], [.63, .19]],
    rim: [.51, .45],
    material: gold,
    lid: [[.455, .543], [.44, .57], [.37, .60], [.30, .64], [.26, .68], [.15, .70], [.08, .72], [.053, .75], [0, .75]],
  },
  'us-men': {
    base: [[0, -.93], [.45, -.93], [.47, -.90], [.44, -.86], [.34, -.825], [.31, -.77], [.27, -.70], [.24, -.68], [.17, -.60], [.16, -.51], [0, -.50]],
    bowl: [[.16, -.53], [.22, -.46], [.32, -.36], [.42, -.24], [.49, -.06], [.52, .17], [.51, .32], [.54, .45], [.56, .48], [.55, .525], [.50, .525], [.46, .43], [.44, .28], [.40, .05], [.30, -.21], [.16, -.38], [0, -.44]],
    handles: [[.51, .42], [1.01, .67], [.97, -.36], [.29, -.35]],
    secondCurl: [[.53, .41], [.76, .49], [.83, .24], [.68, .22]],
    rim: [.49, .55],
    lid: [[.55, .51], [.53, .55], [.46, .60], [.33, .66], [.20, .69], [.13, .71], [.075, .74], [.06, .79], [0, .80]],
  },
  'us-women': {
    base: [[0, -.88], [.45, -.88], [.47, -.845], [.43, -.80], [.33, -.761], [.31, -.716], [.245, -.66], [.18, -.53], [0, -.53]],
    bowl: [[.18, -.53], [.27, -.45], [.37, -.34], [.46, -.22], [.52, -.04], [.54, .19], [.52, .34], [.55, .45], [.58, .48], [.57, .525], [.52, .525], [.48, .43], [.47, .28], [.42, .05], [.32, -.21], [.16, -.38], [0, -.44]],
    handles: [[.54, .42], [1.10, .68], [1.01, -.36], [.31, -.33]],
    secondCurl: [[.55, .42], [.81, .52], [.87, .24], [.73, .22]],
    rim: [.49, .57],
    lid: [[.565, .51], [.56, .55], [.45, .60], [.34, .64], [.21, .67], [.12, .70], [.07, .75], [.06, .80], [0, .80]],
  },
} as const satisfies Record<string, CupDesign>

function sculptedCup(mesh: number[], shape: keyof typeof cups) {
  const cup: CupDesign = cups[shape]
  const finish = cup.material ?? silver
  lathe(mesh, cup.base, cup.baseMaterial ?? finish)
  lathe(mesh, cup.bowl, finish)
  bands(mesh, ...cup.rim, .014, finish)
  for (const side of [-1, 1]) {
    handle(mesh, side, cup.handles, finish)
    if (cup.secondCurl) handle(mesh, side, cup.secondCurl, finish, .026)
  }
  if (cup.lid) lathe(mesh, cup.lid, finish)
  switch (shape) {
    case 'ao-men':
      ornaments(mesh, .61, .10, 12, [.084, .106, .045], silver)
      ornaments(mesh, .48, -.28, 22, [.029, .076, .027], silver)
      bands(mesh, -.77, .38, .016, platinum)
      break
    case 'ao-women':
      finial(mesh, .78, .073, .045, silver)
      for (const side of [-1, 1]) {
        handle(mesh, side, [[0, .77], [.035, .85], [.11, .96], [.14, .96]], silver, .012)
        relief(mesh, [side * .123, .928, 0], [.05, .065, .016], 0, silver)
      }
      break
    case 'rg-men':
    case 'rg-women':
      bands(mesh, shape === 'rg-men' ? -.60 : -.76, shape === 'rg-men' ? .528 : .508, .018, silver)
      ornaments(mesh, cup.rim[1] - .02, cup.rim[0] - .066, 24, [.047, .032, .018], silver)
      ornaments(mesh, cup.rim[1] - .01, cup.rim[0] - .035, 24, [.027, .019, .012], silver)
      if (shape === 'rg-women') finial(mesh, .805, .055, .058, silver)
      break
    case 'wimbledon-men':
      bands(mesh, -.82, .489, .028, silver)
      bands(mesh, -.545, .178, .018, brushedGold)
      finial(mesh, .836, .090, .115, gold)
      for (const y of [.786, .824, .860, .895]) ornaments(mesh, .078, y, 10, [.023, .021, .017], gold)
      // Pineapple crown leaves
      for (let i = 0; i < 6; i++) {
        const angle = turn * i / 6
        relief(mesh, [Math.sin(angle) * .042, .965, Math.cos(angle) * .042], [.018, .042, .012], angle, gold)
      }
      for (const side of [-1, 1]) {
        handle(mesh, side, [[.025, .88], [.10, .93], [.075, .98], [.047, .995]], gold, .012)
      }
      break
    default:
      finial(mesh, .835, .060, .083, silver)
  }
}

function plate(mesh: number[]) {
  const start = mesh.length
  lathe(mesh, [[0, -.081], [.45, -.081], [.75, -.06], [.94, -.04], [1.04, -.006], [1.08, .028], [1.065, .050], [1.017, .057], [.963, .035], [.86, .008], [.68, -.016], [.52, -.032], [.23, -.019], [.17, .040], [0, .065]], silver)
  for (const ring of [[.98, .039], [.77, -.008], [.49, -.029], [.23, -.02]] as const) bands(mesh, ring[1], ring[0], .014, gold)
  for (let i = start; i < mesh.length; i += 7) {
    const y = mesh[i + 1]
    const normalY = mesh[i + 4]
    mesh[i + 1] = -mesh[i + 2]
    mesh[i + 2] = y
    mesh[i + 4] = -mesh[i + 5]
    mesh[i + 5] = normalY
  }
  for (const [radius, count, size] of [[.86, 8, .112], [.40, 4, .086]] as const) {
    for (let i = 0; i < count; i++) {
      const angle = turn * i / count
      relief(mesh, [radius * Math.cos(angle), radius * Math.sin(angle), .036], [size, .071, .016], 0, gold)
    }
  }
  relief(mesh, [0, 0, .057], [.118, .17, .025], 0, gold)
}

function meisterschale(mesh: number[]) {
  const start = mesh.length
  // Large stepped sterling-silver / mirror-chrome championship salver
  lathe(mesh, [
    [0, -.072], [.40, -.072], [.68, -.054], [.88, -.032], [.98, -.004],
    [1.03, .026], [1.015, .052], [.94, .058], [.86, .036], [.70, .014],
    [.54, -.012], [.34, -.010], [.20, .022], [.14, .048], [0, .062],
  ], silver)
  bands(mesh, .048, .96, .016, platinum)
  bands(mesh, .018, .76, .015, gold)
  bands(mesh, -.008, .50, .014, platinum)
  bands(mesh, .025, .24, .016, gold)
  for (let i = start; i < mesh.length; i += 7) {
    const y = mesh[i + 1]
    const normalY = mesh[i + 4]
    mesh[i + 1] = -mesh[i + 2]
    mesh[i + 2] = y
    mesh[i + 4] = -mesh[i + 5]
    mesh[i + 5] = normalY
  }
  // Radial engraved championship plaques on outer and inner stepped rings
  for (let i = 0; i < 12; i++) {
    const angle = turn * i / 12
    relief(mesh, [Math.cos(angle) * .85, Math.sin(angle) * .85, .040], [.095, .055, .015], 0, platinum)
  }
  for (let i = 0; i < 8; i++) {
    const angle = turn * i / 8
    relief(mesh, [Math.cos(angle) * .60, Math.sin(angle) * .60, .018], [.076, .048, .014], 0, silver)
  }
  // Central green tourmaline / malachite cabochon sunburst framed in 18k gold studs
  relief(mesh, [0, 0, .070], [.145, .145, .036], 0, green)
  for (let i = 0; i < 12; i++) {
    const angle = turn * i / 12
    relief(mesh, [Math.cos(angle) * .185, Math.sin(angle) * .185, .058], [.026, .026, .018], 0, gold)
  }
  for (let i = 0; i < 6; i++) {
    const angle = turn * i / 6 + Math.PI / 6
    relief(mesh, [Math.cos(angle) * .33, Math.sin(angle) * .33, .026], [.042, .026, .014], 0, brushedGold)
  }
}

function ucl(mesh: number[]) {
  // Stepped dark obsidian & silver plinth
  lathe(mesh, [
    [0, -.98], [.48, -.98], [.51, -.95], [.51, -.81], [.48, -.78],
    [.43, -.77], [.43, -.72], [.38, -.70], [0, -.70],
  ], marble)
  bands(mesh, -.88, .506, .018, silver)
  bands(mesh, -.75, .426, .016, platinum)
  // Tall mirror-chrome amphora stem, bowl & wide flared mouth with curled rim
  lathe(mesh, [
    [0, -.70], [.31, -.70], [.32, -.66], [.23, -.61], [.165, -.52],
    [.15, -.38], [.21, -.26], [.34, -.12], [.43, .08], [.47, .32],
    [.51, .49], [.575, .58], [.595, .625], [.56, .655], [.505, .635],
    [.46, .52], [.40, .26], [.32, -.02], [.18, -.23], [0, -.32],
  ], silver)
  bands(mesh, -.40, .178, .022, platinum)
  bands(mesh, .54, .545, .018, silver)
  // Iconic oversized upward-sweeping "big ears" twin handles
  for (const side of [-1, 1]) {
    handle(mesh, side, [[.42, .49], [.96, .88], [1.02, .16], [.25, -.34]], silver, .044)
    handle(mesh, side, [[.45, .54], [.86, .80], [.88, .22], [.28, -.26]], platinum, .022)
  }
  // Star-crest relief around collar & front/back medallion
  ornaments(mesh, .43, .14, 8, [.054, .054, .018], platinum)
  bevel(mesh, starPolygon(0, .18, .12, .052, 5), .18, .455, .41, platinum)
  bevel(mesh, starPolygon(0, .18, .12, .052, 5), .18, -.41, -.455, platinum)
}

function larryObrien(mesh: number[]) {
  // Stepped dark obsidian & gold-trimmed plinth
  lathe(mesh, [
    [0, -.98], [.50, -.98], [.53, -.95], [.52, -.81], [.47, -.78],
    [.44, -.73], [.40, -.70], [0, -.70],
  ], marble)
  bands(mesh, -.89, .524, .018, gold)
  bands(mesh, -.755, .445, .016, brushedGold)
  // Angled / tapered polished 18k gold hoop & net column
  const columnStart = mesh.length
  lathe(mesh, [
    [0, -.70], [.30, -.70], [.32, -.66], [.26, -.54], [.21, -.34],
    [.22, -.12], [.27, .08], [.34, .21], [.365, .245], [.33, .265],
    [.285, .22], [.21, .02], [.16, -.28], [0, -.48],
  ], gold)
  // Rim ring at top of net
  bands(mesh, .245, .362, .020, brushedGold)
  // Criss-cross net struts along upper column
  for (let i = 0; i < 8; i++) {
    const a1 = turn * i / 8
    const a2 = turn * (i + 1) / 8
    const pBottom: Point = [Math.cos(a1) * .21, -.18, Math.sin(a1) * .21]
    const pTopA: Point = [Math.cos(a2) * .345, .23, Math.sin(a2) * .345]
    const pTopB: Point = [Math.cos(a1 - turn / 8) * .345, .23, Math.sin(a1 - turn / 8) * .345]
    strut(mesh, pBottom, pTopA, .013, gold, 8)
    strut(mesh, pBottom, pTopB, .013, gold, 8)
  }
  // Slight signature lean of the column towards the basketball
  for (let i = columnStart; i < mesh.length; i += 7) {
    const y = mesh[i + 1]
    const shift = Math.max(0, (y + .70) / .96) * .055
    mesh[i] += shift
  }
  // Regulation 18k gold basketball perched atop the hoop
  const ballCenterY = .565
  const ballCenterX = .045
  const ballR = .345
  const ballStart = mesh.length
  finial(mesh, 0, ballR, ballR, gold, 44)
  // Grooved / recessed brushed-gold basketball seam ribs (equator, meridian, and side arcs)
  const seamRadius = ballR + .002
  const seamSteps = 28
  const pushSeamRing = (pointAt: (t: number) => Point) => {
    for (let i = 0; i < seamSteps; i++) {
      const a = pointAt((i * turn) / seamSteps)
      const b = pointAt(((i + 1) * turn) / seamSteps)
      strut(mesh, a, b, .009, brushedGold, 6)
    }
  }
  pushSeamRing(t => [Math.cos(t) * seamRadius, 0, Math.sin(t) * seamRadius])
  pushSeamRing(t => [0, Math.sin(t) * seamRadius, Math.cos(t) * seamRadius])
  for (const sign of [-1, 1]) {
    pushSeamRing(t => {
      const arcY = Math.sin(t) * seamRadius * .74
      const arcR = Math.sqrt(Math.max(.01, seamRadius * seamRadius - arcY * arcY))
      const ang = sign * (Math.PI / 2 - .38 * Math.cos(t))
      return [Math.sin(ang) * arcR + sign * .022 * Math.cos(t), arcY, Math.cos(ang) * arcR]
    })
  }
  for (let i = ballStart; i < mesh.length; i += 7) {
    mesh[i] += ballCenterX
    mesh[i + 1] += ballCenterY
  }
}

function worldCup(mesh: number[]) {
  lathe(mesh, [[0, -.96], [.43, -.96], [.45, -.93], [.416, -.75], [.32, -.69], [.265, -.53], [.201, -.32], [.177, -.15], [.19, .03], [.24, .16], [.29, .29], [0, .37]], gold)
  bands(mesh, -.91, .441, .023, green)
  bands(mesh, -.798, .423, .026, green)
  for (const direction of [-1, 1]) {
    handle(mesh, direction, [[.29, .55], [.76, .14], [.16, -.17], [.24, -.68]], gold, .078)
    handle(mesh, direction, [[.34, .52], [.27, .32], [.61, .28], [.31, -.22]], gold, .062)
    relief(mesh, [direction * .31, .24, .05], [.115, .16, .11], direction * .55, gold)
    relief(mesh, [direction * .30, -.10, .024], [.16, .34, .15], direction * .55, gold)
  }
  finial(mesh, .59, .394, .386, gold)
  const landmasses: FacePoint[][] = [
    [[-.89, .71], [-.53, .91], [-.22, .75], [-.30, .55], [-.42, .51], [-.32, .38], [-.41, .29], [-.71, .46]],
    [[-.43, .31], [-.22, .28], [-.04, .10], [-.14, -.12], [-.29, -.40], [-.44, -.16], [-.40, -.01], [-.51, .19]],
    [[.06, .47], [.16, .71], [.38, .67], [.57, .79], [.89, .66], [1.13, .42], [.79, .30], [.66, .08], [.48, .21], [.32, .37], [.15, .34]],
    [[.17, .36], [.35, .30], [.43, .17], [.36, -.09], [.24, -.36], [.12, -.17], [.08, .04], [-.02, .18]],
    [[.83, -.17], [1.04, -.05], [1.19, -.17], [1.21, -.37], [.92, -.39], [.76, -.28]],
    [[-2.7, .62], [-2.38, .70], [-2.15, .45], [-2.32, .22], [-2.60, .31], [-2.85, .49]],
  ]
  const onGlobe = ([longitude, latitude]: FacePoint): Vertex => {
    const normal: Point = [Math.cos(latitude) * Math.sin(longitude), Math.sin(latitude), Math.cos(latitude) * Math.cos(longitude)]
    return [[normal[0] * .405, .59 + normal[1] * .397, normal[2] * .405], normal, brushedGold]
  }
  for (const outline of landmasses) {
    const center: FacePoint = [
      outline.reduce((sum, point) => sum + point[0], 0) / outline.length,
      outline.reduce((sum, point) => sum + point[1], 0) / outline.length,
    ]
    for (let index = 0; index < outline.length; index++) {
      const a = outline[index]
      const b = outline[(index + 1) % outline.length]
      const mix = (point: FacePoint, amount: number): FacePoint => [center[0] + (point[0] - center[0]) * amount, center[1] + (point[1] - center[1]) * amount]
      writeTriangle(mesh, onGlobe(center), onGlobe(mix(a, .33)), onGlobe(mix(b, .33)))
      for (let row = 1; row < 3; row++) {
        quad(mesh, onGlobe(mix(a, row / 3)), onGlobe(mix(a, (row + 1) / 3)), onGlobe(mix(b, (row + 1) / 3)), onGlobe(mix(b, row / 3)))
      }
    }
  }
}

function panMedal(mesh: number[]) {
  bevel(mesh, [[-.57, .86], [-.30, .86], [.15, .42], [-.13, .37]], .60, .01, -.025, blue)
  bevel(mesh, [[.30, .86], [.57, .86], [.13, .37], [-.10, .42]], .60, .026, .006, blue)
  const medal = disk(.60, -.16)
  bevel(mesh, medal, -.16, .102, -.085, gold)
  bevel(mesh, disk(.52, -.16), -.16, .124, .096, gold)
  bevel(mesh, disk(.42, -.16), -.16, .13, .121, brushedGold)
  for (let step = 0; step < 20; step++) {
    const angle = step * turn / 20
    relief(mesh, [.477 * Math.cos(angle), -.16 + .477 * Math.sin(angle), .119], [.017, .017, .007], 0, gold)
  }
  bevel(mesh, [[-.18, .06], [.17, .06], [.17, -.075], [-.18, -.075]], -.006, .149, .126, gold)
  bevel(mesh, [[-.09, -.106], [.09, -.106], [.09, -.387], [-.09, -.387]], -.246, .149, .128, gold)
}

function ibjjfMedal(mesh: number[], finish?: TrophyFinish) {
  const mat = resolveFinishMaterials(finish ?? 'gold')
  // Royal-blue V-draped woven enamel ribbon + black-belt bar detail
  bevel(mesh, [[-.60, .88], [-.31, .88], [.14, .44], [-.14, .39]], .62, .012, -.024, blue)
  bevel(mesh, [[.31, .88], [.60, .88], [.14, .39], [-.14, .44]], .62, .028, .006, blue)
  // Black-belt bar weave across ribbon junction
  bevel(mesh, [[-.22, .50], [.22, .50], [.20, .40], [-.20, .40]], .45, .042, -.018, marble)
  // Metallic bale clasp
  bevel(mesh, [[-.11, .45], [.11, .45], [.08, .33], [-.08, .33]], .39, .065, -.055, mat.primary)
  // Thick beveled medallion with beaded outer laurel rim and recessed brushed face
  bevel(mesh, disk(.59, -.18), -.18, .098, -.092, mat.primary)
  bevel(mesh, disk(.51, -.18), -.18, .122, .090, mat.primary)
  bevel(mesh, disk(.41, -.18), -.18, .130, .118, mat.accent)
  for (let step = 0; step < 24; step++) {
    const angle = step * turn / 24
    relief(mesh, [.472 * Math.cos(angle), -.18 + .472 * Math.sin(angle), .122], [.019, .019, .009], 0, mat.primary)
  }
  // Central championship shield/belt crest
  bevel(mesh, [[0, -.01], [.16, -.08], [.14, -.26], [0, -.37], [-.14, -.26], [-.16, -.08]], -.19, .152, .126, mat.primary)
  bevel(mesh, [[-.12, -.16], [.12, -.16], [.12, -.22], [-.12, -.22]], -.19, .160, .148, marble)
}

function marathonMedal(mesh: number[], finish?: TrophyFinish) {
  const mat = resolveFinishMaterials(finish ?? 'platinum')
  // Wide slate-blue & burgundy-trimmed V-ribbon
  bevel(mesh, [[-.64, .89], [-.33, .89], [.16, .45], [-.16, .40]], .64, .012, -.024, blue)
  bevel(mesh, [[.33, .89], [.64, .89], [.16, .40], [-.16, .45]], .64, .028, .006, blue)
  bevel(mesh, [[-.66, .89], [-.56, .89], [-.09, .43], [-.19, .42]], .65, .032, -.020, burgundy)
  bevel(mesh, [[.56, .89], [.66, .89], [.19, .42], [.09, .43]], .65, .034, -.016, burgundy)
  // Bale clasp
  bevel(mesh, [[-.14, .47], [.14, .47], [.10, .35], [-.10, .35]], .41, .062, -.052, mat.primary)
  // Thick chamfered medallion + concentric track rings
  bevel(mesh, disk(.60, -.18), -.18, .096, -.092, mat.primary)
  bevel(mesh, disk(.54, -.18), -.18, .118, .092, mat.accent)
  bevel(mesh, disk(.45, -.18), -.18, .128, .114, mat.primary)
  for (let i = 0; i < 36; i++) {
    const a = i * turn / 36
    relief(mesh, [Math.cos(a) * .495, -.18 + Math.sin(a) * .495, .120], [.011, .011, .006], 0, mat.trim)
  }
  // Sculpted Brandenburg Gate relief on front face
  bevel(mesh, [[-.28, -.31], [.28, -.31], [.28, -.36], [-.28, -.36]], -.335, .148, .122, mat.accent)
  for (const x of [-.22, -.132, -.044, .044, .132, .22]) {
    bevel(mesh, [[x - .022, -.11], [x + .022, -.11], [x + .022, -.31], [x - .022, -.31]], -.21, .154, .124, mat.primary)
  }
  // Entablature & attic
  bevel(mesh, [[-.26, -.05], [.26, -.05], [.26, -.11], [-.26, -.11]], -.08, .156, .124, mat.primary)
  bevel(mesh, [[-.15, .02], [.15, .02], [.15, -.05], [-.15, -.05]], -.015, .158, .124, mat.accent)
  // Quadriga sculpture crown
  bevel(mesh, [[-.09, .10], [.09, .10], [.11, .02], [-.11, .02]], .06, .162, .126, mat.primary)
}

function gamificationMedal(mesh: number[], finish?: TrophyFinish) {
  const mat = resolveFinishMaterials(finish ?? 'gold')
  // Deep Sporty slate/blue & burgundy V-ribbon
  bevel(mesh, [[-.58, .88], [-.30, .88], [.14, .44], [-.14, .39]], .62, .012, -.024, burgundy)
  bevel(mesh, [[.30, .88], [.58, .88], [.14, .39], [-.14, .44]], .62, .028, .006, blue)
  // Suspension ring / clasp
  bevel(mesh, [[-.10, .46], [.10, .46], [.07, .34], [-.07, .34]], .40, .062, -.052, mat.trim)
  // Double-beveled championship medal
  bevel(mesh, disk(.60, -.18), -.18, .102, -.092, mat.primary)
  bevel(mesh, disk(.52, -.18), -.18, .124, .096, mat.trim)
  bevel(mesh, disk(.42, -.18), -.18, .132, .120, mat.accent)
  // Outer laurel wreath studs
  for (let i = 0; i < 20; i++) {
    const a = i * turn / 20
    relief(mesh, [Math.cos(a) * .472, -.18 + Math.sin(a) * .472, .124], [.018, .028, .009], a, mat.primary)
  }
  // Central star / emblem relief
  bevel(mesh, starPolygon(0, -.17, .23, .095, 5), -.17, .158, .128, mat.primary)
  relief(mesh, [0, -.17, .158], [.06, .06, .016], 0, mat.trim)
}

function hostTrophy(mesh: number[], finish?: TrophyFinish) {
  const mat = resolveFinishMaterials(finish ?? 'chrome-gold')
  // Dark obsidian stepped plinth with brushed metallic front nameplate
  lathe(mesh, [
    [0, -.98], [.48, -.98], [.51, -.95], [.51, -.73], [.47, -.69],
    [.38, -.67], [0, -.67],
  ], marble)
  bands(mesh, -.91, .512, .016, mat.trim)
  // Front metallic nameplate (z > 0.45 for u_lettering projection)
  bevel(mesh, [[-.32, -.75], [.32, -.75], [.32, -.88], [-.32, -.88]], -.815, .53, .45, mat.accent)
  // Sleek modern tapered cup body
  lathe(mesh, [
    [0, -.67], [.26, -.67], [.24, -.61], [.16, -.51], [.14, -.36],
    [.21, -.18], [.34, .06], [.43, .36], [.46, .56], [.43, .62],
    [.38, .61], [.35, .44], [.28, .16], [.18, -.08], [0, -.20],
  ], mat.primary)
  bands(mesh, .54, .465, .018, mat.trim)
  bands(mesh, -.44, .155, .018, mat.trim)
  // Open geometric side wing handles flanking the cup
  for (const side of [-1, 1]) {
    const p0: Point = [side * .18, -.30, 0]
    const p1: Point = [side * .72, .10, 0]
    const p2: Point = [side * .84, .68, 0]
    const p3: Point = [side * .42, .48, 0]
    strut(mesh, p0, p1, .034, mat.trim, 12)
    strut(mesh, p1, p2, .034, mat.trim, 12)
    strut(mesh, p2, p3, .030, mat.trim, 12)
    relief(mesh, p1, [.036, .036, .036], 0, mat.trim)
    relief(mesh, p2, [.036, .036, .036], 0, mat.trim)
  }
  // Front emblem crest on cup
  bevel(mesh, starPolygon(0, .18, .12, .055, 5), .18, .41, .34, mat.accent)
}

function certificatePlaque(mesh: number[], finish?: TrophyFinish) {
  const mat = resolveFinishMaterials(finish ?? 'chrome-gold')
  // Rectangular bevelled obsidian backing frame
  bevel(mesh, [[-.90, .62], [.90, .62], [.90, -.62], [-.90, -.62]], 0, .065, -.065, marble)
  // Raised inner metallic plate (z front = 0.115 > 0.06 for crisp u_lettering!)
  bevel(mesh, [[-.79, .52], [.79, .52], [.79, -.52], [-.79, -.52]], 0, .115, .055, mat.primary)
  // Inner decorative trim border bars
  bevel(mesh, [[-.72, .45], [.72, .45], [.72, .42], [-.72, .42]], .435, .130, .110, mat.trim)
  bevel(mesh, [[-.72, -.42], [.72, -.42], [.72, -.45], [-.72, -.45]], -.435, .130, .110, mat.trim)
  bevel(mesh, [[-.72, .45], [-.69, .45], [-.69, -.45], [-.72, -.45]], 0, .130, .110, mat.trim)
  bevel(mesh, [[.69, .45], [.72, .45], [.72, -.45], [.69, -.45]], 0, .130, .110, mat.trim)
  // Four corner rosettes / rivets
  for (const [cx, cy] of [[-.705, .435], [.705, .435], [-.705, -.435], [.705, -.435]] as const) {
    relief(mesh, [cx, cy, .128], [.032, .032, .016], 0, mat.accent)
  }
  // Engraved horizontal divider rule
  bevel(mesh, [[-.44, .18], [.44, .18], [.44, .155], [-.44, .155]], .167, .128, .112, mat.trim)
  // Embossed circular foil/wax seal medallion in lower right + twin ribbon tails
  bevel(mesh, [[.43, -.26], [.50, -.26], [.47, -.43], [.40, -.41]], -.345, .132, .112, burgundy)
  bevel(mesh, [[.50, -.26], [.57, -.26], [.60, -.41], [.53, -.43]], -.345, .132, .112, burgundy)
  bevel(mesh, disk(.145, -.25, 32, .50), -.25, .148, .114, mat.accent, .50)
  bevel(mesh, starPolygon(.50, -.25, .085, .040, 5), -.25, .162, .144, mat.trim, .50)
}

function atpFinals(mesh: number[]) {
  lathe(mesh, [[0, -.95], [.42, -.95], [.459, -.918], [.453, -.78], [.416, -.746], [0, -.746]], marble)
  for (const side of [-1, 1]) {
    bevel(mesh, [[-.12, -.75], [side * .42, -.49], [side * .58, .75], [side * .45, .92], [side * .21, .68], [.03, -.57]], -.045, .19, -.19, silver)
    bevel(mesh, [[0, -.66], [side * .11, .37], [side * .36, .72], [side * .31, .37], [side * .22, -.57]], 0, .35, -.34, silver)
  }
}

function trophyGeometry(shape: TrophyShape, finish?: TrophyFinish) {
  const mesh: number[] = []
  switch (shape) {
    case 'wimbledon-women':
      plate(mesh)
      return new Float32Array(mesh)
    case 'meisterschale':
      meisterschale(mesh)
      return new Float32Array(mesh)
    case 'ucl':
      ucl(mesh)
      return new Float32Array(mesh)
    case 'larry-obrien':
      larryObrien(mesh)
      return new Float32Array(mesh)
    case 'world-cup':
      worldCup(mesh)
      return new Float32Array(mesh)
    case 'pan-medal':
      panMedal(mesh)
      return new Float32Array(mesh)
    case 'ibjjf-medal':
      ibjjfMedal(mesh, finish)
      return new Float32Array(mesh)
    case 'marathon-medal':
      marathonMedal(mesh, finish)
      return new Float32Array(mesh)
    case 'gamification-medal':
      gamificationMedal(mesh, finish)
      return new Float32Array(mesh)
    case 'host-trophy':
      hostTrophy(mesh, finish)
      return new Float32Array(mesh)
    case 'certificate':
      certificatePlaque(mesh, finish)
      return new Float32Array(mesh)
    case 'atp-finals':
      atpFinals(mesh)
      return new Float32Array(mesh)
    case 'ao-men':
    case 'ao-women':
    case 'rg-men':
    case 'rg-women':
    case 'wimbledon-men':
    case 'us-men':
    case 'us-women':
      sculptedCup(mesh, shape)
      return new Float32Array(mesh)
    default: {
      if (shape === 'medal' && finish) {
        gamificationMedal(mesh, finish)
        return new Float32Array(mesh)
      }
      // Legacy generic cup / shield / medal (preserved exclusively in [0.0, 1.0] range)
      lathe(mesh, base, .94)
      lathe(mesh, [
        [0, -.94], [.496, -.94], [.509, -.936], [.511, -.92], [.501, -.909], [0, -.909],
      ], .12)

      if (shape === 'cup') {
        lathe(mesh, [
          [0, -.75], [.331, -.75], [.347, -.725], [.328, -.689], [.223, -.666], [.174, -.616], [.135, -.555],
          [.115, -.477], [.108, -.330], [.13, -.245], [.190, -.180], [.227, -.12], [.267, -.07], [.320, -.026],
          [.374, .055], [.423, .158], [.477, .28], [.518, .426], [.551, .57], [.58, .69], [.616, .79], [.638, .821],
          [.641, .847], [.624, .875], [.597, .88], [.576, .862], [.569, .832], [.553, .777],
          [.52, .654], [.474, .49], [.415, .332], [.351, .213], [.256, .116], [.16, .075], [0, .057],
        ], .01)
        handle(mesh, -1)
        handle(mesh, 1)
      } else {
        lathe(mesh, [
          [0, -.75], [.245, -.75], [.26, -.726], [.229, -.691], [.18, -.654], [.119, -.57], [.088, -.471], [.08, -.34], [0, -.28],
        ], .17)
        if (shape === 'shield') {
          const shield: FacePoint[] = [
            [0, -.47], [.37, -.241], [.54, .093], [.57, .525], [.561, .675], [.43, .753], [0, .886],
            [-.43, .753], [-.561, .675], [-.57, .525], [-.54, .093], [-.37, -.241],
          ]
          const inset: FacePoint[] = shield.map(([x, y]) => [x * .80, .20 + (y - .20) * .81])
          bevel(mesh, shield, .20, .195, -.16, .02)
          bevel(mesh, inset, .20, .226, .18, .56)
          bevel(mesh, [[-.14, -.04], [-.057, -.09], [.29, .465], [.238, .56]], .23, .257, .216, .00)
          bevel(mesh, [[-.30, .423], [-.018, .155], [.051, .247], [-.232, .52]], .32, .259, .216, .02)
          bevel(mesh, [[-.21, -.11], [.21, -.11], [.21, -.057], [-.21, -.057]], -.083, .259, .219, .06)
        } else {
          bevel(mesh, disk(.64, .18), .18, .202, -.173, .06)
          bevel(mesh, disk(.54, .18), .18, .238, .187, .51)
          bevel(mesh, disk(.48, .18), .18, .243, .236, .12)
          bevel(mesh, [[-.223, .196], [-.149, .108], [.186, .381], [.126, .472]], .25, .275, .24, .69)
          bevel(mesh, [[-.117, .026], [-.04, -.055], [.266, .182], [.198, .27]], .12, .275, .24, .69)
        }
      }

      return new Float32Array(mesh)
    }
  }
}

const vertexShader = `
attribute vec3 a_position;
attribute vec3 a_normal;
attribute float a_finish;
uniform vec2 u_angle;
uniform float u_aspect;
varying vec3 v_position;
varying vec3 v_normal;
varying vec3 v_object;
varying float v_finish;

vec3 rotate(vec3 point) {
  float yawCos = cos(u_angle.x);
  float yawSin = sin(u_angle.x);
  float pitchCos = cos(u_angle.y);
  float pitchSin = sin(u_angle.y);
  vec3 yaw = vec3(yawCos*point.x + yawSin*point.z, point.y, -yawSin*point.x + yawCos*point.z);
  return vec3(yaw.x, pitchCos*yaw.y - pitchSin*yaw.z, pitchSin*yaw.y + pitchCos*yaw.z);
}

void main() {
  v_position = rotate(a_position);
  v_normal = rotate(a_normal);
  v_object = a_position;
  v_finish = a_finish;
  float depth = 4.5 - v_position.z;
  gl_Position = vec4(v_position.x * 3.42 / u_aspect, v_position.y * 3.42, depth * 1.22222 - 2.22222, depth);
}`

const fragmentShader = `
precision mediump float;
varying vec3 v_position;
varying vec3 v_normal;
varying vec3 v_object;
varying float v_finish;
uniform sampler2D u_lettering;
uniform vec3 u_letteringArea;

void main() {
  vec3 normal = normalize(v_normal);
  vec3 eye = normalize(vec3(0.0, 0.0, 4.5) - v_position);
  vec3 reflected = reflect(-eye, normal);
  float horizontal = smoothstep(-0.15, 0.03, reflected.y);
  float floorBounce = 1.0 - smoothstep(-0.75, -0.15, reflected.y);
  float ceiling = smoothstep(0.46, 0.62, reflected.y);
  float softbox = smoothstep(0.77, 0.86, dot(reflected, normalize(vec3(-0.78, 0.42, 0.46))));
  float strip = smoothstep(0.85, 0.92, dot(reflected, normalize(vec3(0.85, 0.10, 0.48))));
  float blackFlag = smoothstep(0.51, 0.72, abs(reflected.x)) * (1.0 - ceiling);
  float rear = smoothstep(0.41, 0.87, -reflected.z);
  float frontal = smoothstep(0.17, 0.76, reflected.z);
  float rim = pow(1.0 - max(0.0, dot(normal, eye)), 2.2);
  float chrome = 0.23 + 0.40 * horizontal + 0.20 * ceiling + 0.28 * softbox +
    0.31 * strip + 0.22 * floorBounce + 0.14 * rear + 0.26 * frontal + 0.18 * rim - 0.23 * blackFlag;
  float graphite = 0.055 + 0.10 * horizontal + 0.12 * softbox + 0.14 * rim;
  vec3 tone = mix(clamp(chrome, 0.09, 1.0), graphite, clamp(v_finish, 0.0, 1.0)) * vec3(0.96, 0.98, 1.0);

  if (v_finish > 9.5) {
    // 10.0: Brushed Platinum / Titanium (anisotropic horizontal micro-brush grain, cool neutral-blue sheen)
    float microBrush = 0.87 + 0.13 * sin(v_object.y * 195.0 + sin(v_object.x * 26.0) * 1.6);
    float platSpec = clamp(0.28 + 0.35 * horizontal + 0.22 * ceiling + 0.28 * softbox + 0.27 * strip + 0.22 * frontal + 0.22 * rim - 0.18 * blackFlag, 0.14, 1.0);
    tone = vec3(0.89, 0.93, 0.98) * platSpec * microBrush + vec3(0.08, 0.10, 0.14) * rim;
  } else if (v_finish > 8.5) {
    // 9.0: Enamel Burgundy / Sporty Red
    float weave = 0.92 + 0.08 * sin((v_object.x + v_object.y) * 95.0);
    tone = vec3(0.68, 0.22, 0.18) * (0.64 + frontal * 0.24 + softbox * 0.20 + rim * 0.15) * weave;
  } else if (v_finish > 7.5) {
    // 8.0: Burnished Bronze
    float sheen = 0.90 + 0.10 * sin(v_object.y * 130.0);
    float bronzeSpec = clamp(0.30 + 0.34 * horizontal + 0.26 * softbox + 0.24 * strip + 0.22 * frontal + 0.20 * rim - 0.16 * blackFlag, 0.14, 1.0);
    tone = clamp(vec3(0.86, 0.52, 0.27) * bronzeSpec * sheen + vec3(0.11, 0.06, 0.02) * (softbox + strip), 0.06, 1.0);
  } else if (v_finish > 6.5) {
    // 7.0: Rose Gold
    float roseSpec = clamp(chrome, 0.12, 1.0);
    tone = clamp(vec3(1.0, 0.72, 0.58) * roseSpec + vec3(0.14, 0.09, 0.07) * (softbox + strip) + vec3(0.12, 0.07, 0.05) * rim, 0.06, 1.0);
  } else if (v_finish > 5.5) {
    // 6.0: Brushed Gold
    float satin = 0.89 + 0.11 * sin(v_object.y * 165.0);
    tone = vec3(0.96, 0.73, 0.34) * (0.58 + frontal * 0.20 + softbox * 0.18 + rim * 0.14) * satin;
  } else if (v_finish > 4.5) {
    // 5.0: Enamel Royal Blue
    float weave = 0.92 + 0.08 * sin((v_object.x - v_object.y) * 95.0);
    tone = vec3(0.16, 0.33, 0.59) * (0.70 + frontal * 0.22 + softbox * 0.18 + rim * 0.14) * weave;
  } else if (v_finish > 3.5) {
    // 4.0: Malachite Green
    float malachiteBand = 0.82 + 0.18 * sin(v_object.y * 55.0 + sin(v_object.x * 16.0) * 2.2);
    tone = vec3(0.09, 0.39, 0.28) * (0.64 + frontal * 0.40 + softbox * 0.24 + rim * 0.14) * malachiteBand;
  } else if (v_finish > 2.5) {
    // 3.0: Obsidian / Dark Marble
    float grain = pow(0.5 + 0.5 * sin(v_position.x * 17.0 + v_position.y * 21.0 + sin(v_position.z * 36.0)), 19.0);
    float edgeHighlight = pow(max(0.0, frontal), 2.5) * 0.14 + rim * 0.12;
    tone = vec3(graphite * 0.65 + grain * 0.06 + edgeHighlight);
  } else if (v_finish > 1.5) {
    // 2.0: Polished 18k Gold
    tone = clamp(chrome * vec3(1.0, 0.78, 0.36) + vec3(0.15, 0.11, 0.04) * (softbox + strip) + vec3(0.12, 0.09, 0.03) * rim, 0.05, 1.0);
  }

  vec2 lettering = vec2(v_object.x / u_letteringArea.x, (u_letteringArea.y - v_object.y) / u_letteringArea.z) + 0.5;
  if (v_object.z > .06 && all(greaterThan(lettering, vec2(0.0))) && all(lessThan(lettering, vec2(1.0)))) {
    float mark = texture2D(u_lettering, lettering).a;
    tone = mix(tone, .34 * tone + vec3(.022), mark * .66);
  }
  gl_FragColor = vec4(tone, 1.0);
}`

type Lettering = { lines: readonly string[]; area: Point }
const lettering: Partial<Record<TrophyShape, Lettering>> = {
  'ao-men': { lines: ['NORMAN BROOKES', 'CHALLENGE CUP'], area: [.60, .286, .19] },
  'ao-women': { lines: ['DAPHNE AKHURST', 'MEMORIAL CUP'], area: [.42, .17, .22] },
  'rg-men': { lines: ['ROLAND-GARROS', 'SIMPLE MESSIEURS'], area: [.55, .145, .16] },
  'rg-women': { lines: ['COUPE', 'SUZANNE LENGLEN'], area: [.49, .14, .23] },
  'wimbledon-men': { lines: ['THE ALL ENGLAND', 'LAWN TENNIS CLUB', 'CHAMPIONSHIP OF THE WORLD'], area: [.55, .20, .27] },
  'wimbledon-women': { lines: ['ALL ENGLAND CLUB', 'VENUS ROSEWATER'], area: [.64, .18, .22] },
  'us-men': { lines: ['UNITED STATES', 'OPEN TENNIS CHAMPIONSHIPS', 'MEN’S SINGLES'], area: [.57, .145, .33] },
  'us-women': { lines: ['UNITED STATES', 'OPEN TENNIS CHAMPIONSHIPS', 'WOMEN’S SINGLES'], area: [.59, .15, .33] },
  'world-cup': { lines: ['FIFA', 'WORLD CUP'], area: [.40, -.52, .16] },
  'ucl': { lines: ['UEFA', 'CHAMPIONS LEAGUE'], area: [.52, -.02, .20] },
  'meisterschale': { lines: ['DEUTSCHER', 'FUSSBALLMEISTER'], area: [.72, .48, .20] },
  'larry-obrien': { lines: ['NBA CHAMPIONS', 'LARRY O’BRIEN'], area: [.48, -.82, .16] },
  'ibjjf-medal': { lines: ['IBJJF WORLDS', 'BLACK BELT', 'ABSOLUTE'], area: [.64, -.16, .42] },
  'marathon-medal': { lines: ['BMW BERLIN', 'MARATHON', 'FINISHER'], area: [.68, .12, .28] },
  'pan-medal': { lines: ['2026', 'PAN JIU-JITSU', 'CHAMPIONSHIP'], area: [.68, -.16, .47] },
  'gamification-medal': { lines: ['SPORTY', 'AUSZEICHNUNG'], area: [.62, .05, .26] },
  'host-trophy': { lines: ['SPORTY', 'GASTGEBER'], area: [.56, -.815, .11] },
  'certificate': { lines: ['SPORTY ZERTIFIKAT', 'AUSZEICHNUNG'], area: [1.26, .08, .54] },
}

function letteringTexture(gl: WebGLRenderingContext, shape: TrophyShape, plaqueLines?: readonly string[]) {
  const design = lettering[shape]
  const lines = plaqueLines && plaqueLines.length > 0 ? plaqueLines.slice(0, 4) : design?.lines
  const texture = gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D, texture)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  if (typeof document !== 'undefined') {
    const art = document.createElement('canvas')
    art.width = 512
    art.height = 256
    const pen = art.getContext('2d')
    if (lines && lines.length > 0 && pen) {
      pen.fillStyle = '#fff'
      pen.textAlign = 'center'
      pen.textBaseline = 'middle'
      const isModern = shape === 'pan-medal' || shape === 'ibjjf-medal' || shape === 'marathon-medal' || shape === 'gamification-medal' || shape === 'host-trophy' || shape === 'certificate'
      const lineCount = lines.length
      const fontSize = lineCount >= 4 ? 32 : isModern ? 44 : 40
      const lineStep = lineCount >= 4 ? 48 : 60
      pen.font = isModern ? `700 ${fontSize}px system-ui, -apple-system, sans-serif` : `550 ${fontSize}px Georgia, serif`
      lines.forEach((text, index) => pen.fillText(text, 256, 128 + (index - (lineCount - 1) / 2) * lineStep, 480))
    }
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, art)
  } else {
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 0]))
  }
  return { texture, area: design?.area ?? [1, 100, 1] }
}

function compile(gl: WebGLRenderingContext, type: number, source: string) {
  const shader = gl.createShader(type)
  if (!shader) return null
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return shader
  gl.deleteShader(shader)
  return null
}

export function createTrophyScene(
  canvas: HTMLCanvasElement,
  shape: TrophyShape,
  finish?: TrophyFinish,
  plaqueLines?: readonly string[],
): { draw: (yaw: number, pitch: number) => void; dispose: () => void } | null {
  let gl: WebGLRenderingContext | null = null
  try {
    gl = canvas?.getContext?.('webgl', { alpha: true, antialias: true }) ?? null
  } catch {
    return null
  }
  if (!gl) return null

  const vertex = compile(gl, gl.VERTEX_SHADER, vertexShader)
  const fragment = compile(gl, gl.FRAGMENT_SHADER, fragmentShader)
  const program = gl.createProgram()
  const buffer = gl.createBuffer()
  const { texture, area } = letteringTexture(gl, shape, plaqueLines)
  const dispose = () => {
    gl?.deleteShader(vertex)
    gl?.deleteShader(fragment)
    gl?.deleteProgram(program)
    gl?.deleteBuffer(buffer)
    gl?.deleteTexture(texture)
  }
  if (!vertex || !fragment || !program || !buffer) {
    dispose()
    return null
  }

  gl.attachShader(program, vertex)
  gl.attachShader(program, fragment)
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    dispose()
    return null
  }

  const vertices = trophyGeometry(shape, finish)
  const angle = gl.getUniformLocation(program, 'u_angle')
  const aspect = gl.getUniformLocation(program, 'u_aspect')
  const stride = 7 * Float32Array.BYTES_PER_ELEMENT
  gl.useProgram(program)
  gl.uniform3f(gl.getUniformLocation(program, 'u_letteringArea'), area[0], area[1], area[2])
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
  gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW)
  for (const [name, size, offset] of [['a_position', 3, 0], ['a_normal', 3, 3], ['a_finish', 1, 6]] as const) {
    const location = gl.getAttribLocation(program, name)
    gl.enableVertexAttribArray(location)
    gl.vertexAttribPointer(location, size, gl.FLOAT, false, stride, offset * Float32Array.BYTES_PER_ELEMENT)
  }
  gl.enable(gl.DEPTH_TEST)
  gl.clearColor(0, 0, 0, 0)

  function draw(yaw: number, pitch: number) {
    if (!gl || gl.isContextLost()) return
    const pixelRatio = Math.min(typeof window !== 'undefined' ? (window.devicePixelRatio || 1) : 1, 2)
    const width = Math.max(1, Math.floor(canvas.clientWidth * pixelRatio))
    const height = Math.max(1, Math.floor(canvas.clientHeight * pixelRatio))
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width
      canvas.height = height
    }
    gl.viewport(0, 0, width, height)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    gl.uniform2f(angle, yaw, pitch)
    gl.uniform1f(aspect, width / height)
    gl.drawArrays(gl.TRIANGLES, 0, vertices.length / 7)
  }

  return { draw, dispose }
}
