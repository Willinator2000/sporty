import type { officialTrophies } from './officialTrophies'

export type TrophyShape = 'cup' | 'shield' | 'medal' | 'atp-finals' | 'pan-medal' | (typeof officialTrophies)[number]['shape']

type Point = readonly [number, number, number]
type ProfilePoint = readonly [radius: number, height: number]
type FacePoint = readonly [x: number, y: number]
type Vertex = readonly [point: Point, normal: Point, finish: number]

const turn = Math.PI * 2
const resolutions = 56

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

function bevel(mesh: number[], outline: readonly FacePoint[], centerY: number, front: number, back: number, finish: number) {
  const edgeSize = Math.min((front - back) / 3, .054)
  const layers = [
    { z: back, scale: .88 },
    { z: back + edgeSize, scale: 1 },
    { z: front - edgeSize, scale: 1 },
    { z: front, scale: .88 },
  ].map(({ z, scale }) => outline.map(([x, y]): Point => [x * scale, centerY + (y - centerY) * scale, z]))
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
      writeTriangle(mesh, vertex([0, centerY, z], normal), vertex(face[index], normal), vertex(face[(index + 1) % count], normal))
    }
  }
}

function disk(radius: number, center: number): FacePoint[] {
  return Array.from({ length: resolutions }, (_, index) => {
    const angle = index * turn / resolutions
    return [Math.cos(angle) * radius, center + radius * Math.sin(angle)]
  })
}

const base: ProfilePoint[] = [
  [0, -.99], [.45, -.99], [.49, -.983], [.51, -.964], [.512, -.925],
  [.493, -.904], [.493, -.79], [.475, -.765], [.41, -.75], [0, -.75],
]

const silver = .02
const gold = 2
const marble = 3
const green = 4
const blue = 5
const brushedGold = 6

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
    base: [[0,-.93],[.40,-.93],[.44,-.90],[.43,-.80],[.31,-.76],[.24,-.68],[.21,-.57],[0,-.55]],
    bowl: [[.21,-.58],[.25,-.52],[.39,-.44],[.52,-.30],[.61,-.12],[.67,.17],[.66,.35],[.69,.40],[.70,.47],[.66,.53],[.61,.53],[.59,.48],[.60,.31],[.54,.02],[.45,-.20],[.29,-.39],[0,-.43]],
    handles: [[.58,.35],[1.37,.79],[1.36,-.45],[.49,-.22]],
    secondCurl: [[.61,.44],[1.27,.69],[1.14,-.27],[.56,-.11]], rim: [.42,.685],
  },
  'ao-women': {
    base: [[0,-.99],[.42,-.99],[.45,-.965],[.41,-.80],[.29,-.78],[.27,-.72],[.17,-.66],[.115,-.54],[.14,-.43],[0,-.43]],
    bowl: [[.13,-.45],[.18,-.34],[.24,-.26],[.32,-.13],[.38,.10],[.40,.33],[.43,.48],[.462,.52],[.44,.55],[.40,.54],[.365,.43],[.34,.30],[.27,.04],[.18,-.23],[0,-.33]],
    handles: [[.39,.38],[.94,.76],[.82,-.22],[.30,-.10]], rim: [.52,.45],
    lid: [[.447,.53],[.42,.563],[.35,.61],[.28,.65],[.21,.69],[.14,.72],[.073,.74],[.055,.79],[0,.79]],
  },
  'rg-men': {
    base: [[0,-.88],[.50,-.88],[.53,-.85],[.53,-.59],[.50,-.555],[0,-.555]], baseMaterial: marble,
    bowl: [[0,-.555],[.34,-.555],[.33,-.51],[.23,-.47],[.18,-.39],[.25,-.36],[.36,-.30],[.48,-.18],[.56,-.02],[.62,.12],[.65,.25],[.70,.30],[.706,.34],[.675,.366],[.62,.35],[.59,.21],[.54,.05],[.45,-.10],[.31,-.25],[0,-.38]],
    handles: [[.49,-.13],[1.36,.18],[.94,.62],[.69,.43]],
    secondCurl: [[.71,.42],[.53,.39],[.74,.23],[.81,.32]], rim: [.31,.69],
  },
  'rg-women': {
    base: [[0,-.97],[.48,-.97],[.51,-.945],[.51,-.76],[.48,-.725],[0,-.725]], baseMaterial: marble,
    bowl: [[0,-.725],[.35,-.725],[.34,-.68],[.24,-.643],[.148,-.57],[.134,-.46],[.183,-.39],[.30,-.32],[.41,-.20],[.49,-.05],[.53,.16],[.52,.32],[.57,.44],[.56,.49],[.51,.49],[.48,.37],[.44,.20],[.39,.04],[.30,-.16],[.20,-.26],[0,-.31]],
    handles: [[.40,-.18],[.99,.04],[.94,.48],[.57,.44]], rim: [.44,.56],
    lid: [[.55,.47],[.53,.50],[.46,.54],[.37,.61],[.30,.65],[.19,.67],[.13,.685],[.10,.74],[.065,.76],[0,.77]],
  },
  'wimbledon-men': {
    base: [[0,-.99],[.46,-.99],[.49,-.955],[.49,-.75],[.44,-.71],[0,-.71]], baseMaterial: marble,
    bowl: [[0,-.71],[.34,-.71],[.38,-.675],[.34,-.64],[.25,-.605],[.17,-.545],[.145,-.43],[.175,-.36],[.24,-.28],[.34,-.18],[.40,-.03],[.45,.14],[.46,.31],[.43,.44],[.46,.51],[.46,.55],[.41,.56],[.38,.49],[.39,.31],[.35,.13],[.27,-.02],[0,-.23]],
    handles: [[.44,.43],[.94,.75],[.92,-.51],[.26,-.27]],
    secondCurl: [[.42,.42],[.71,.62],[.75,.26],[.63,.19]], rim: [.51,.45], material: gold,
    lid: [[.455,.543],[.44,.57],[.37,.60],[.30,.64],[.26,.68],[.15,.70],[.08,.72],[.053,.75],[0,.75]],
  },
  'us-men': {
    base: [[0,-.93],[.45,-.93],[.47,-.90],[.44,-.86],[.34,-.825],[.31,-.77],[.27,-.70],[.24,-.68],[.17,-.60],[.16,-.51],[0,-.50]],
    bowl: [[.16,-.53],[.22,-.46],[.32,-.36],[.42,-.24],[.49,-.06],[.52,.17],[.51,.32],[.54,.45],[.56,.48],[.55,.525],[.50,.525],[.46,.43],[.44,.28],[.40,.05],[.30,-.21],[.16,-.38],[0,-.44]],
    handles: [[.51,.42],[1.01,.67],[.97,-.36],[.29,-.35]],
    secondCurl: [[.53,.41],[.76,.49],[.83,.24],[.68,.22]], rim: [.49,.55],
    lid: [[.55,.51],[.53,.55],[.46,.60],[.33,.66],[.20,.69],[.13,.71],[.075,.74],[.06,.79],[0,.80]],
  },
  'us-women': {
    base: [[0,-.88],[.45,-.88],[.47,-.845],[.43,-.80],[.33,-.761],[.31,-.716],[.245,-.66],[.18,-.53],[0,-.53]],
    bowl: [[.18,-.53],[.27,-.45],[.37,-.34],[.46,-.22],[.52,-.04],[.54,.19],[.52,.34],[.55,.45],[.58,.48],[.57,.525],[.52,.525],[.48,.43],[.47,.28],[.42,.05],[.32,-.21],[.16,-.38],[0,-.44]],
    handles: [[.54,.42],[1.10,.68],[1.01,-.36],[.31,-.33]],
    secondCurl: [[.55,.42],[.81,.52],[.87,.24],[.73,.22]], rim: [.49,.57],
    lid: [[.565,.51],[.56,.55],[.45,.60],[.34,.64],[.21,.67],[.12,.70],[.07,.75],[.06,.80],[0,.80]],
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
      ornaments(mesh, .61, .10, 12, [.084,.106,.045], silver)
      ornaments(mesh, .48, -.28, 22, [.029,.076,.027], silver)
      break
    case 'ao-women':
      finial(mesh, .78, .073, .045, silver)
      for (const side of [-1, 1]) {
        handle(mesh, side, [[0,.77],[.035,.85],[.11,.96],[.14,.96]], silver, .012)
        relief(mesh, [side * .123,.928,0], [.05,.065,.016], 0, silver)
      }
      break
    case 'rg-men':
    case 'rg-women':
      ornaments(mesh, cup.rim[1] - .02, cup.rim[0] - .066, 24, [.047,.032,.018], silver)
      ornaments(mesh, cup.rim[1] - .01, cup.rim[0] - .035, 24, [.027,.019,.012], silver)
      if (shape === 'rg-women') finial(mesh, .805, .055, .058, silver)
      break
    case 'wimbledon-men':
      bands(mesh, -.82, .489, .028, silver)
      finial(mesh, .836, .090, .115, gold)
      for (const y of [.786,.824,.860,.895]) ornaments(mesh, .078, y, 10, [.023,.021,.017], gold)
      for (const side of [-1, 1]) {
        handle(mesh, side, [[.025,.88],[.10,.93],[.075,.98],[.047,.995]], gold, .012)
      }
      break
    default:
      finial(mesh, .835, .060, .083, silver)
  }
}

function plate(mesh: number[]) {
  const start = mesh.length
  lathe(mesh, [[0,-.081],[.45,-.081],[.75,-.06],[.94,-.04],[1.04,-.006],[1.08,.028],[1.065,.050],[1.017,.057],[.963,.035],[.86,.008],[.68,-.016],[.52,-.032],[.23,-.019],[.17,.040],[0,.065]], silver)
  for (const ring of [[.98,.039],[.77,-.008],[.49,-.029],[.23,-.02]] as const) bands(mesh, ring[1], ring[0], .014, gold)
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
      relief(mesh, [radius * Math.cos(angle),radius * Math.sin(angle),.036], [size,.071,.016], 0, gold)
    }
  }
  relief(mesh, [0,0,.057], [.118,.17,.025], 0, gold)
}

function worldCup(mesh: number[]) {
  lathe(mesh, [[0,-.96],[.43,-.96],[.45,-.93],[.416,-.75],[.32,-.69],[.265,-.53],[.201,-.32],[.177,-.15],[.19,.03],[.24,.16],[.29,.29],[0,.37]], gold)
  bands(mesh, -.91, .441, .023, green)
  bands(mesh, -.798, .423, .026, green)
  for (const direction of [-1, 1]) {
    handle(mesh, direction, [[.29,.55],[.76,.14],[.16,-.17],[.24,-.68]], gold, .078)
    handle(mesh, direction, [[.34,.52],[.27,.32],[.61,.28],[.31,-.22]], gold, .062)
    relief(mesh, [direction * .31,.24,.05], [.115,.16,.11], direction * .55, gold)
    relief(mesh, [direction * .30,-.10,.024], [.16,.34,.15], direction * .55, gold)
  }
  finial(mesh, .59, .394, .386, gold)
  const landmasses: FacePoint[][] = [
    [[-.89,.71],[-.53,.91],[-.22,.75],[-.30,.55],[-.42,.51],[-.32,.38],[-.41,.29],[-.71,.46]],
    [[-.43,.31],[-.22,.28],[-.04,.10],[-.14,-.12],[-.29,-.40],[-.44,-.16],[-.40,-.01],[-.51,.19]],
    [[.06,.47],[.16,.71],[.38,.67],[.57,.79],[.89,.66],[1.13,.42],[.79,.30],[.66,.08],[.48,.21],[.32,.37],[.15,.34]],
    [[.17,.36],[.35,.30],[.43,.17],[.36,-.09],[.24,-.36],[.12,-.17],[.08,.04],[-.02,.18]],
    [[.83,-.17],[1.04,-.05],[1.19,-.17],[1.21,-.37],[.92,-.39],[.76,-.28]],
    [[-2.7,.62],[-2.38,.70],[-2.15,.45],[-2.32,.22],[-2.60,.31],[-2.85,.49]],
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
  bevel(mesh, [[-.57,.86],[-.30,.86],[.15,.42],[-.13,.37]], .60, .01, -.025, blue)
  bevel(mesh, [[.30,.86],[.57,.86],[.13,.37],[-.10,.42]], .60, .026, .006, blue)
  const medal = disk(.60, -.16)
  bevel(mesh, medal, -.16, .102, -.085, gold)
  bevel(mesh, disk(.52, -.16), -.16, .124, .096, gold)
  bevel(mesh, disk(.42, -.16), -.16, .13, .121, brushedGold)
  for (let step = 0; step < 20; step++) {
    const angle = step * turn / 20
    relief(mesh, [.477 * Math.cos(angle),-.16 + .477 * Math.sin(angle),.119], [.017,.017,.007], 0, gold)
  }
  bevel(mesh, [[-.18,.06],[.17,.06],[.17,-.075],[-.18,-.075]], -.006, .149, .126, gold)
  bevel(mesh, [[-.09,-.106],[.09,-.106],[.09,-.387],[-.09,-.387]], -.246, .149, .128, gold)
}

function atpFinals(mesh: number[]) {
  lathe(mesh, [[0,-.95],[.42,-.95],[.459,-.918],[.453,-.78],[.416,-.746],[0,-.746]], marble)
  for (const side of [-1, 1]) {
    bevel(mesh, [[-.12,-.75],[side * .42,-.49],[side * .58,.75],[side * .45,.92],[side * .21,.68],[.03,-.57]], -.045, .19, -.19, silver)
    bevel(mesh, [[0,-.66],[side * .11,.37],[side * .36,.72],[side * .31,.37],[side * .22,-.57]], 0, .35, -.34, silver)
  }
}

function trophyGeometry(shape: TrophyShape) {
  const mesh: number[] = []
  if (shape !== 'cup' && shape !== 'shield' && shape !== 'medal') {
    if (shape === 'wimbledon-women') plate(mesh)
    else if (shape === 'world-cup') worldCup(mesh)
    else if (shape === 'pan-medal') panMedal(mesh)
    else if (shape === 'atp-finals') atpFinals(mesh)
    else sculptedCup(mesh, shape)
    return new Float32Array(mesh)
  }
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
  float rim = pow(1.0 - max(0.0, dot(normal, eye)), 2.0);
  float chrome = 0.23 + 0.40 * horizontal + 0.20 * ceiling + 0.28 * softbox +
    0.31 * strip + 0.22 * floorBounce + 0.14 * rear + 0.26 * frontal + 0.17 * rim - 0.23 * blackFlag;
  float graphite = 0.055 + 0.10 * horizontal + 0.12 * softbox + 0.13 * rim;
  vec3 tone = mix(clamp(chrome, 0.09, 1.0), graphite, clamp(v_finish, 0.0, 1.0)) * vec3(0.96, 0.98, 1.0);
  if (v_finish > 5.5) tone = vec3(.96,.72,.35) * (.58 + frontal * .18 + softbox * .15);
  else if (v_finish > 4.5) tone = vec3(.16,.33,.57) * (.7 + frontal * .21 + softbox * .18);
  else if (v_finish > 3.5) tone = vec3(.095,.36,.275) * (.62 + frontal * .43 + softbox * .22);
  else if (v_finish > 2.5) {
    float grain = pow(.5 + .5 * sin(v_position.x * 17.0 + v_position.y * 21.0 + sin(v_position.z * 36.0)), 19.0);
    tone = vec3(graphite * .65 + grain * .06);
  } else if (v_finish > 1.5) {
    tone = clamp(chrome * vec3(1.0,.76,.40) + .12 * (softbox + strip), .05, 1.0);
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
  'ao-men': { lines: ['NORMAN BROOKES', 'CHALLENGE CUP'], area: [.60,.286,.19] },
  'ao-women': { lines: ['DAPHNE AKHURST', 'MEMORIAL CUP'], area: [.42,.17,.22] },
  'rg-men': { lines: ['ROLAND-GARROS', 'SIMPLE MESSIEURS'], area: [.55,.145,.16] },
  'rg-women': { lines: ['COUPE', 'SUZANNE LENGLEN'], area: [.49,.14,.23] },
  'wimbledon-men': { lines: ['THE ALL ENGLAND', 'LAWN TENNIS CLUB', 'CHAMPIONSHIP OF THE WORLD'], area: [.55,.20,.27] },
  'us-men': { lines: ['UNITED STATES', 'OPEN TENNIS CHAMPIONSHIPS', 'MEN’S SINGLES'], area: [.57,.145,.33] },
  'us-women': { lines: ['UNITED STATES', 'OPEN TENNIS CHAMPIONSHIPS', 'WOMEN’S SINGLES'], area: [.59,.15,.33] },
  'pan-medal': { lines: ['2026', 'PAN JIU-JITSU', 'CHAMPIONSHIP'], area: [.68,-.16,.47] },
}

function letteringTexture(gl: WebGLRenderingContext, shape: TrophyShape) {
  const design = lettering[shape]
  const texture = gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D, texture)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  const art = document.createElement('canvas')
  art.width = 512
  art.height = 256
  const pen = art.getContext('2d')
  if (design && pen) {
    pen.fillStyle = '#fff'
    pen.textAlign = 'center'
    pen.textBaseline = 'middle'
    pen.font = shape === 'pan-medal' ? 'bold 55px system-ui' : '550 42px Georgia, serif'
    design.lines.forEach((text, index) => pen.fillText(text, 256, 128 + (index - (design.lines.length - 1) / 2) * 63, 489))
  }
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, art)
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

export function createTrophyScene(canvas: HTMLCanvasElement, shape: TrophyShape) {
  const gl = canvas.getContext('webgl', { alpha: true, antialias: true })
  if (!gl) return null
  const vertex = compile(gl, gl.VERTEX_SHADER, vertexShader)
  const fragment = compile(gl, gl.FRAGMENT_SHADER, fragmentShader)
  const program = gl.createProgram()
  const buffer = gl.createBuffer()
  const { texture, area } = letteringTexture(gl, shape)
  const dispose = () => {
    gl.deleteShader(vertex)
    gl.deleteShader(fragment)
    gl.deleteProgram(program)
    gl.deleteBuffer(buffer)
    gl.deleteTexture(texture)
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

  const vertices = trophyGeometry(shape)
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
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2)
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
