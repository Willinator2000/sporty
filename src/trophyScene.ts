import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'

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

export interface TrophySceneHandle {
  draw: (yaw: number, pitch: number) => void
  dispose: () => void
}

type MaterialKey =
  | 'chrome'
  | 'silver'
  | 'gold'
  | 'brushedGold'
  | 'platinum'
  | 'roseGold'
  | 'bronze'
  | 'obsidian'
  | 'malachite'
  | 'ribbonBlue'
  | 'ribbonBurgundy'
  | 'parchment'
  | 'seamDark'

type ProfilePoint = readonly [radius: number, y: number]

function resolveFinishKeys(finish?: TrophyFinish): { primary: MaterialKey; accent: MaterialKey; trim: MaterialKey } {
  switch (finish) {
    case 'gold':
      return { primary: 'gold', accent: 'brushedGold', trim: 'gold' }
    case 'bronze':
      return { primary: 'bronze', accent: 'brushedGold', trim: 'bronze' }
    case 'platinum':
      return { primary: 'platinum', accent: 'chrome', trim: 'platinum' }
    case 'rose-gold':
      return { primary: 'roseGold', accent: 'brushedGold', trim: 'roseGold' }
    case 'chrome-gold':
      return { primary: 'chrome', accent: 'gold', trim: 'brushedGold' }
    case 'silver':
      return { primary: 'silver', accent: 'platinum', trim: 'silver' }
    case 'chrome':
    default:
      return { primary: 'chrome', accent: 'platinum', trim: 'chrome' }
  }
}

function createMaterialLibrary(): Record<MaterialKey, THREE.MeshPhysicalMaterial> {
  return {
    chrome: new THREE.MeshPhysicalMaterial({
      color: 0xf4f7fc,
      metalness: 1.0,
      roughness: 0.075,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      envMapIntensity: 1.9,
    }),
    silver: new THREE.MeshPhysicalMaterial({
      color: 0xeaf0f7,
      metalness: 0.98,
      roughness: 0.12,
      clearcoat: 0.85,
      clearcoatRoughness: 0.08,
      envMapIntensity: 1.75,
    }),
    gold: new THREE.MeshPhysicalMaterial({
      color: 0xf5c84c,
      metalness: 1.0,
      roughness: 0.11,
      clearcoat: 0.95,
      clearcoatRoughness: 0.06,
      envMapIntensity: 1.85,
    }),
    brushedGold: new THREE.MeshPhysicalMaterial({
      color: 0xe3b444,
      metalness: 0.94,
      roughness: 0.24,
      clearcoat: 0.45,
      clearcoatRoughness: 0.2,
      envMapIntensity: 1.5,
    }),
    platinum: new THREE.MeshPhysicalMaterial({
      color: 0xdce4f0,
      metalness: 0.96,
      roughness: 0.16,
      clearcoat: 0.72,
      clearcoatRoughness: 0.1,
      envMapIntensity: 1.7,
    }),
    roseGold: new THREE.MeshPhysicalMaterial({
      color: 0xe8a590,
      metalness: 0.98,
      roughness: 0.14,
      clearcoat: 0.82,
      clearcoatRoughness: 0.09,
      envMapIntensity: 1.7,
    }),
    bronze: new THREE.MeshPhysicalMaterial({
      color: 0xc97b42,
      metalness: 0.92,
      roughness: 0.24,
      clearcoat: 0.48,
      clearcoatRoughness: 0.22,
      envMapIntensity: 1.48,
    }),
    obsidian: new THREE.MeshPhysicalMaterial({
      color: 0x171920,
      metalness: 0.14,
      roughness: 0.15,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      envMapIntensity: 1.2,
    }),
    malachite: new THREE.MeshPhysicalMaterial({
      color: 0x0f6b4a,
      metalness: 0.18,
      roughness: 0.2,
      clearcoat: 0.92,
      clearcoatRoughness: 0.08,
      envMapIntensity: 1.25,
    }),
    ribbonBlue: new THREE.MeshPhysicalMaterial({
      color: 0x1e407a,
      metalness: 0.08,
      roughness: 0.62,
      sheen: 0.65,
      sheenRoughness: 0.55,
      sheenColor: new THREE.Color(0x6d99e8),
      envMapIntensity: 0.7,
    }),
    ribbonBurgundy: new THREE.MeshPhysicalMaterial({
      color: 0x8e2420,
      metalness: 0.08,
      roughness: 0.62,
      sheen: 0.65,
      sheenRoughness: 0.55,
      sheenColor: new THREE.Color(0xe67a73),
      envMapIntensity: 0.7,
    }),
    parchment: new THREE.MeshPhysicalMaterial({
      color: 0xf4eee0,
      metalness: 0.05,
      roughness: 0.46,
      clearcoat: 0.15,
      envMapIntensity: 0.55,
    }),
    seamDark: new THREE.MeshPhysicalMaterial({
      color: 0x201a16,
      metalness: 0.25,
      roughness: 0.45,
      envMapIntensity: 0.7,
    }),
  }
}

/**
 * Generates a high-contrast photographic studio HDRI cubemap (PMREM) with
 * overhead softboxes, cool fill strips, warm key reflectors, and dark studio
 * flags so chrome, silver, gold, and platinum materials catch realistic moving
 * reflections as the user rotates the trophy.
 */
function buildStudioEnvironment(renderer: THREE.WebGLRenderer): THREE.WebGLRenderTarget {
  const envScene = new THREE.Scene()
  envScene.background = new THREE.Color(0x20242e)

  const addPanel = (
    color: number,
    intensity: number,
    width: number,
    height: number,
    pos: readonly [number, number, number],
    lookAt: readonly [number, number, number] = [0, 0, 0],
  ) => {
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(color).multiplyScalar(intensity),
      side: THREE.DoubleSide,
    })
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), mat)
    mesh.position.set(pos[0], pos[1], pos[2])
    mesh.lookAt(lookAt[0], lookAt[1], lookAt[2])
    envScene.add(mesh)
  }

  // Overhead bright studio softbox canopy
  addPanel(0xffffff, 5.0, 10, 5.2, [0, 7.2, 2.0])
  // Primary warm-white key light strip (upper right-front)
  addPanel(0xfff7ea, 5.6, 4.4, 8.0, [5.8, 3.0, 5.4])
  // Crisp cool fill light strip (left-front)
  addPanel(0xe6f0ff, 4.5, 4.0, 7.6, [-6.2, 2.0, 4.8])
  // Soft frontal studio reflector so polished silver/chrome gleams cleanly
  addPanel(0xdbe2ee, 2.2, 6.5, 5.5, [0.4, 1.2, 7.4])
  // High-contrast razor rim strips behind for gleaming metal edges
  addPanel(0xffffff, 6.0, 1.8, 9.0, [-4.8, 2.4, -6.0])
  addPanel(0xfff0d4, 5.0, 2.0, 8.6, [5.0, 1.8, -5.6])
  // Horizon bounce strip so downward-facing curves glow instead of going black
  addPanel(0xc8d2e2, 2.2, 15, 2.4, [0, -2.2, 6.0])
  addPanel(0x5c6373, 1.25, 13, 13, [0, -6.5, 0])
  // Narrow dark studio flags for crisp metallic contrast bands
  addPanel(0x07080b, 1.0, 1.25, 8.0, [2.7, 1.0, 6.4])
  addPanel(0x080a0e, 1.0, 1.15, 8.0, [-3.1, 0.5, 6.2])

  const pmrem = new THREE.PMREMGenerator(renderer)
  pmrem.compileEquirectangularShader()
  const target = pmrem.fromScene(envScene, 0.032)

  envScene.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry.dispose()
      if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose())
      else obj.material.dispose()
    }
  })
  pmrem.dispose()
  return target
}

function addLathe(
  parent: THREE.Group,
  profile: readonly ProfilePoint[],
  material: THREE.Material,
  segments = 64,
): THREE.Mesh {
  const pts = profile.map(([r, y]) => new THREE.Vector2(Math.max(0, r), y))
  const geo = new THREE.LatheGeometry(pts, segments)
  geo.computeVertexNormals()
  const mesh = new THREE.Mesh(geo, material)
  parent.add(mesh)
  return mesh
}

function addBezierHandle(
  parent: THREE.Group,
  side: 1 | -1,
  knobs: readonly [
    readonly [number, number],
    readonly [number, number],
    readonly [number, number],
    readonly [number, number],
  ],
  radius: number,
  material: THREE.Material,
) {
  const curve = new THREE.CubicBezierCurve3(
    new THREE.Vector3(side * knobs[0][0], knobs[0][1], 0),
    new THREE.Vector3(side * knobs[1][0], knobs[1][1], 0),
    new THREE.Vector3(side * knobs[2][0], knobs[2][1], 0),
    new THREE.Vector3(side * knobs[3][0], knobs[3][1], 0),
  )
  const geo = new THREE.TubeGeometry(curve, 36, radius, 16, false)
  const mesh = new THREE.Mesh(geo, material)
  parent.add(mesh)
  return mesh
}

function addSteppedPlinth(
  parent: THREE.Group,
  baseMat: THREE.Material,
  collarMat: THREE.Material,
  bottomY = -0.96,
  topY = -0.58,
  radius = 0.44,
) {
  const midY = bottomY + (topY - bottomY) * 0.56
  addLathe(parent, [
    [0, bottomY],
    [radius * 1.08, bottomY],
    [radius * 1.05, bottomY + 0.08],
    [radius * 0.96, midY],
    [radius * 0.92, topY - 0.04],
    [radius * 0.84, topY],
    [0, topY],
  ], baseMat, 64)
  const collar = new THREE.Mesh(
    new THREE.TorusGeometry(radius * 0.96, 0.022, 16, 64),
    collarMat,
  )
  collar.rotation.x = Math.PI / 2
  collar.position.y = midY
  parent.add(collar)
}

function addMedalAssembly(
  parent: THREE.Group,
  discMat: THREE.Material,
  rimMat: THREE.Material,
  ribbonMat: THREE.Material,
  radius = 0.54,
  thickness = 0.095,
  centerY = -0.14,
) {
  // Beveled metallic disc
  const medalGroup = new THREE.Group()
  medalGroup.position.y = centerY
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, thickness, 64), discMat)
  disc.rotation.x = Math.PI / 2
  medalGroup.add(disc)

  // Raised sculpted outer bezel ring (front & back)
  for (const zSign of [1, -1]) {
    const outerRim = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.94, 0.036, 18, 64), rimMat)
    outerRim.position.z = zSign * (thickness * 0.46)
    medalGroup.add(outerRim)

    const innerRing = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.74, 0.016, 14, 64), rimMat)
    innerRing.position.z = zSign * (thickness * 0.5)
    medalGroup.add(innerRing)
  }

  // Jump ring / bail at top
  const bail = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.026, 16, 36), rimMat)
  bail.position.set(0, radius + 0.06, 0)
  medalGroup.add(bail)

  parent.add(medalGroup)

  // Draped V-ribbon
  const ribbonWidth = 0.24
  const ribbonDepth = 0.028
  for (const side of [-1, 1] as const) {
    const strap = new THREE.Mesh(new THREE.BoxGeometry(ribbonWidth, 0.92, ribbonDepth), ribbonMat)
    strap.position.set(side * 0.25, centerY + radius + 0.48, -0.015)
    strap.rotation.z = -side * 0.28
    parent.add(strap)
  }
}

type PlaqueSpec = {
  lines: readonly string[]
  pos: readonly [number, number, number]
  size: readonly [number, number]
  curvedRadius?: number
  modern?: boolean
  darkText?: boolean
}

const DEFAULT_PLAQUES: Partial<Record<TrophyShape, PlaqueSpec>> = {
  'ao-men': { lines: ['NORMAN BROOKES', 'CHALLENGE CUP'], pos: [0, 0.26, 0.43], size: [0.54, 0.17], curvedRadius: 0.46 },
  'ao-women': { lines: ['DAPHNE AKHURST', 'MEMORIAL CUP'], pos: [0, 0.16, 0.34], size: [0.42, 0.16], curvedRadius: 0.36 },
  'rg-men': { lines: ['ROLAND-GARROS', 'SIMPLE MESSIEURS'], pos: [0, -0.74, 0.44], size: [0.48, 0.15], curvedRadius: 0.44 },
  'rg-women': { lines: ['COUPE', 'SUZANNE LENGLEN'], pos: [0, -0.74, 0.41], size: [0.44, 0.15], curvedRadius: 0.42 },
  'wimbledon-men': { lines: ['ALL ENGLAND CLUB', 'WIMBLEDON'], pos: [0, -0.76, 0.44], size: [0.48, 0.15], curvedRadius: 0.44 },
  'wimbledon-women': { lines: ['VENUS ROSEWATER', 'WIMBLEDON'], pos: [0, 0.0, 0.12], size: [0.58, 0.20] },
  'us-men': { lines: ['US OPEN', 'MEN’S SINGLES'], pos: [0, 0.14, 0.37], size: [0.44, 0.16], curvedRadius: 0.38 },
  'us-women': { lines: ['US OPEN', 'WOMEN’S SINGLES'], pos: [0, 0.14, 0.39], size: [0.46, 0.16], curvedRadius: 0.40 },
  'world-cup': { lines: ['FIFA', 'WORLD CUP'], pos: [0, -0.77, 0.39], size: [0.42, 0.14], curvedRadius: 0.40 },
  'ucl': { lines: ['UEFA', 'CHAMPIONS LEAGUE'], pos: [0, 0.02, 0.37], size: [0.48, 0.16], curvedRadius: 0.38 },
  'meisterschale': { lines: ['DEUTSCHER', 'FUSSBALLMEISTER'], pos: [0, 0.0, 0.12], size: [0.62, 0.22] },
  'larry-obrien': { lines: ['NBA CHAMPIONS', 'LARRY O’BRIEN'], pos: [0, -0.82, 0.41], size: [0.46, 0.14], curvedRadius: 0.42 },
  'ibjjf-medal': { lines: ['IBJJF WORLDS', 'BLACK BELT'], pos: [0, -0.14, 0.06], size: [0.56, 0.26], modern: true },
  'marathon-medal': { lines: ['BMW BERLIN', 'MARATHON'], pos: [0, -0.14, 0.06], size: [0.56, 0.26], modern: true },
  'pan-medal': { lines: ['PAN JIU-JITSU', 'CHAMPIONSHIP'], pos: [0, -0.14, 0.06], size: [0.56, 0.26], modern: true },
  'gamification-medal': { lines: ['SPORTY', 'AUSZEICHNUNG'], pos: [0, -0.14, 0.06], size: [0.56, 0.26], modern: true },
  'host-trophy': { lines: ['SPORTY', 'GASTGEBER'], pos: [0, -0.78, 0.43], size: [0.48, 0.15], modern: true },
  'certificate': { lines: ['SPORTY ZERTIFIKAT', 'AUSZEICHNUNG'], pos: [0, 0.08, 0.055], size: [1.14, 0.46], modern: true, darkText: true },
}

function createPlaqueMesh(
  shape: TrophyShape,
  plaqueLines?: readonly string[],
): { mesh: THREE.Mesh; texture: THREE.CanvasTexture } | null {
  if (typeof document === 'undefined') return null
  const spec = DEFAULT_PLAQUES[shape]
  if (!spec) return null
  const lines = plaqueLines && plaqueLines.length > 0 ? plaqueLines.slice(0, 4) : spec.lines
  if (!lines.length) return null

  const art = document.createElement('canvas')
  art.width = 512
  art.height = 256
  const ctx = art.getContext('2d')
  if (!ctx) return null

  ctx.clearRect(0, 0, art.width, art.height)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const lineCount = lines.length
  const fontSize = lineCount >= 4 ? 30 : spec.modern ? 42 : 38
  const lineStep = lineCount >= 4 ? 46 : 58
  ctx.font = spec.modern
    ? `700 ${fontSize}px system-ui, -apple-system, sans-serif`
    : `600 ${fontSize}px Georgia, serif`

  ctx.fillStyle = spec.darkText ? 'rgba(26, 24, 21, 0.9)' : 'rgba(255, 252, 242, 0.92)'
  ctx.shadowColor = spec.darkText ? 'rgba(255, 255, 255, 0.45)' : 'rgba(0, 0, 0, 0.65)'
  ctx.shadowBlur = 4
  ctx.shadowOffsetY = 2
  lines.forEach((text, i) => {
    ctx.fillText(text, 256, 128 + (i - (lineCount - 1) / 2) * lineStep, 470)
  })

  const texture = new THREE.CanvasTexture(art)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4

  const mat = new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  })

  let geo: THREE.BufferGeometry
  if (spec.curvedRadius) {
    const thetaLength = Math.min(Math.PI * 0.72, spec.size[0] / spec.curvedRadius)
    geo = new THREE.CylinderGeometry(
      spec.curvedRadius + 0.012,
      spec.curvedRadius + 0.012,
      spec.size[1],
      32,
      1,
      true,
      -thetaLength / 2,
      thetaLength,
    )
    const mesh = new THREE.Mesh(geo, mat)
    mesh.position.set(0, spec.pos[1], 0)
    return { mesh, texture }
  }

  geo = new THREE.PlaneGeometry(spec.size[0], spec.size[1])
  const mesh = new THREE.Mesh(geo, mat)
  mesh.position.set(spec.pos[0], spec.pos[1], spec.pos[2])
  return { mesh, texture }
}

function buildTrophyGroup(
  shape: TrophyShape,
  finish: TrophyFinish | undefined,
  mats: Record<MaterialKey, THREE.MeshPhysicalMaterial>,
): THREE.Group {
  const root = new THREE.Group()
  const chosen = resolveFinishKeys(finish)
  const mainMat = mats[chosen.primary]
  const accentMat = mats[chosen.accent]
  const trimMat = mats[chosen.trim]

  switch (shape) {
    case 'ao-men': {
      const m = finish ? mainMat : mats.chrome
      addLathe(root, [
        [0, -0.96], [0.46, -0.96], [0.46, -0.84], [0.36, -0.78], [0.34, -0.60],
        [0.16, -0.44], [0.13, -0.22], [0.22, -0.06], [0.48, 0.14], [0.54, 0.44],
        [0.57, 0.58], [0.50, 0.60], [0.45, 0.24], [0, 0.12],
      ], m)
      for (const side of [-1, 1] as const) {
        addBezierHandle(root, side, [[0.52, 0.46], [0.96, 0.66], [0.92, 0.10], [0.34, -0.04]], 0.044, m)
      }
      // Fluted waist band
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.49, 0.024, 16, 64), mats.platinum)
      band.rotation.x = Math.PI / 2
      band.position.y = 0.28
      root.add(band)
      break
    }

    case 'ao-women': {
      const m = finish ? mainMat : mats.silver
      addLathe(root, [
        [0, -0.96], [0.40, -0.96], [0.38, -0.82], [0.28, -0.66], [0.12, -0.44],
        [0.11, -0.18], [0.34, 0.02], [0.38, 0.36], [0.36, 0.52], [0.24, 0.66],
        [0.09, 0.76], [0.06, 0.88], [0.09, 0.95], [0, 0.99],
      ], m)
      for (const side of [-1, 1] as const) {
        addBezierHandle(root, side, [[0.36, 0.42], [0.68, 0.52], [0.64, 0.04], [0.26, -0.04]], 0.035, m)
      }
      break
    }

    case 'rg-men': {
      const m = finish ? mainMat : mats.chrome
      addSteppedPlinth(root, mats.obsidian, m, -0.96, -0.54, 0.44)
      addLathe(root, [
        [0, -0.54], [0.24, -0.54], [0.15, -0.34], [0.18, -0.14], [0.56, 0.06],
        [0.64, 0.32], [0.66, 0.44], [0.58, 0.46], [0.50, 0.16], [0, 0.05],
      ], m)
      for (const side of [-1, 1] as const) {
        addBezierHandle(root, side, [[0.60, 0.36], [0.98, 0.44], [0.92, -0.06], [0.38, -0.10]], 0.042, m)
      }
      break
    }

    case 'rg-women': {
      const m = finish ? mainMat : mats.silver
      addSteppedPlinth(root, mats.obsidian, m, -0.96, -0.58, 0.42)
      addLathe(root, [
        [0, -0.58], [0.22, -0.58], [0.13, -0.36], [0.14, -0.12], [0.40, 0.06],
        [0.44, 0.42], [0.36, 0.60], [0.14, 0.72], [0.07, 0.84], [0.09, 0.94], [0, 0.98],
      ], m)
      for (const side of [-1, 1] as const) {
        addBezierHandle(root, side, [[0.42, 0.40], [0.76, 0.34], [0.72, -0.06], [0.28, -0.08]], 0.036, m)
      }
      break
    }

    case 'wimbledon-men': {
      const m = finish ? mainMat : mats.gold
      addSteppedPlinth(root, mats.obsidian, mats.silver, -0.96, -0.58, 0.44)
      addLathe(root, [
        [0, -0.58], [0.24, -0.58], [0.12, -0.40], [0.17, -0.26], [0.11, -0.10],
        [0.37, 0.08], [0.42, 0.44], [0.38, 0.56], [0.22, 0.68], [0.08, 0.74], [0, 0.75],
      ], m)
      // Iconic faceted pineapple finial + crown leaves
      const pineapple = new THREE.Mesh(new THREE.IcosahedronGeometry(0.115, 1), m)
      pineapple.scale.set(0.84, 1.18, 0.84)
      pineapple.position.y = 0.88
      root.add(pineapple)
      for (let i = 0; i < 6; i++) {
        const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.12, 5), mats.brushedGold)
        const a = (i / 6) * Math.PI * 2
        leaf.position.set(Math.cos(a) * 0.04, 1.02, Math.sin(a) * 0.04)
        leaf.rotation.z = -Math.cos(a) * 0.38
        leaf.rotation.x = Math.sin(a) * 0.38
        root.add(leaf)
      }
      for (const side of [-1, 1] as const) {
        addBezierHandle(root, side, [[0.40, 0.44], [0.74, 0.62], [0.74, 0.06], [0.22, -0.12]], 0.035, m)
      }
      break
    }

    case 'wimbledon-women': {
      const dishMat = finish ? mainMat : mats.silver
      const goldTrim = mats.gold
      const dish = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.80, 0.08, 72), dishMat)
      dish.rotation.x = Math.PI / 2
      root.add(dish)
      for (const [r, tube, mat] of [
        [0.82, 0.044, goldTrim],
        [0.64, 0.022, dishMat],
        [0.44, 0.018, goldTrim],
        [0.24, 0.015, dishMat],
      ] as const) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(r, tube, 16, 72), mat)
        ring.position.z = 0.042
        root.add(ring)
      }
      break
    }

    case 'us-men':
    case 'us-women': {
      const wide = shape === 'us-women' ? 1.07 : 1.0
      const m = finish ? mainMat : mats.chrome
      addLathe(root, [
        [0, -0.96], [0.42 * wide, -0.96], [0.40 * wide, -0.82], [0.28, -0.66],
        [0.12, -0.42], [0.13, -0.16], [0.39 * wide, 0.04], [0.43 * wide, 0.42],
        [0.32 * wide, 0.60], [0.10, 0.72], [0.06, 0.86], [0.09, 0.94], [0, 0.98],
      ], m)
      for (const side of [-1, 1] as const) {
        addBezierHandle(root, side, [[0.41 * wide, 0.40], [0.80 * wide, 0.56], [0.76 * wide, 0.04], [0.28 * wide, -0.06]], 0.036, m)
      }
      break
    }

    case 'world-cup': {
      const m = finish ? mainMat : mats.gold
      // Malachite-banded dark base
      addLathe(root, [
        [0, -0.98], [0.42, -0.98], [0.40, -0.84], [0.38, -0.68], [0.34, -0.58], [0, -0.58],
      ], m)
      for (const y of [-0.88, -0.71]) {
        const malRing = new THREE.Mesh(new THREE.CylinderGeometry(0.415, 0.42, 0.065, 64), mats.malachite)
        malRing.position.y = y
        root.add(malRing)
      }
      // Sculpted swirling twin-figures stem rising toward the globe
      addLathe(root, [
        [0, -0.58], [0.32, -0.58], [0.22, -0.34], [0.19, -0.08], [0.29, 0.24], [0.36, 0.46], [0.26, 0.52], [0, 0.48],
      ], m)
      for (const side of [-1, 1] as const) {
        const twist = new THREE.CubicBezierCurve3(
          new THREE.Vector3(side * 0.24, -0.54, side * 0.08),
          new THREE.Vector3(side * 0.14, -0.18, -side * 0.18),
          new THREE.Vector3(side * 0.32, 0.18, side * 0.18),
          new THREE.Vector3(side * 0.26, 0.48, 0),
        )
        root.add(new THREE.Mesh(new THREE.TubeGeometry(twist, 36, 0.068, 16, false), mats.brushedGold))
      }
      // Textured golden globe
      const globe = new THREE.Mesh(new THREE.SphereGeometry(0.32, 48, 36), m)
      globe.position.y = 0.66
      root.add(globe)
      const meridian = new THREE.Mesh(new THREE.TorusGeometry(0.322, 0.012, 12, 48), mats.brushedGold)
      meridian.position.y = 0.66
      meridian.rotation.y = 0.5
      root.add(meridian)
      break
    }

    case 'ucl': {
      const m = finish ? mainMat : mats.chrome
      addSteppedPlinth(root, mats.obsidian, m, -0.98, -0.64, 0.44)
      addLathe(root, [
        [0, -0.64], [0.26, -0.64], [0.16, -0.44], [0.22, -0.22], [0.36, 0.08],
        [0.41, 0.44], [0.47, 0.68], [0.43, 0.70], [0.34, 0.34], [0, 0.24],
      ], m)
      // Iconic oversized "Big Ears" sweeping handles
      for (const side of [-1, 1] as const) {
        addBezierHandle(root, side, [[0.38, 0.52], [0.96, 1.02], [1.08, 0.12], [0.28, -0.34]], 0.056, m)
      }
      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.022, 16, 64), mats.platinum)
      collar.rotation.x = Math.PI / 2
      collar.position.y = 0.22
      root.add(collar)
      break
    }

    case 'meisterschale': {
      const m = finish ? mainMat : mats.chrome
      const dish = new THREE.Mesh(new THREE.CylinderGeometry(0.86, 0.82, 0.09, 72), m)
      dish.rotation.x = Math.PI / 2
      root.add(dish)
      for (const [r, tube, mat] of [
        [0.84, 0.042, m],
        [0.64, 0.024, mats.gold],
        [0.42, 0.02, m],
        [0.24, 0.018, mats.gold],
      ] as const) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(r, tube, 16, 72), mat)
        ring.position.z = 0.048
        root.add(ring)
      }
      // Iconic 5 tourmaline/gold cabochon relief stones
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 + Math.PI / 10
        const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.016, 14, 28), mats.gold)
        bezel.position.set(Math.cos(a) * 0.53, Math.sin(a) * 0.53, 0.056)
        root.add(bezel)
        const gem = new THREE.Mesh(new THREE.SphereGeometry(0.058, 24, 18), mats.malachite)
        gem.scale.set(1, 1, 0.45)
        gem.position.set(Math.cos(a) * 0.53, Math.sin(a) * 0.53, 0.056)
        root.add(gem)
      }
      break
    }

    case 'larry-obrien': {
      const m = finish ? mainMat : mats.gold
      addSteppedPlinth(root, mats.obsidian, m, -0.98, -0.66, 0.46)
      // Tapered leaning hoop column
      const column = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.14, 1.05, 48), mats.brushedGold)
      column.position.set(0.02, -0.14, 0)
      column.rotation.z = -0.12
      root.add(column)
      // Flared hoop rim
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.026, 18, 56), m)
      rim.rotation.x = Math.PI / 2 - 0.16
      rim.position.set(0.08, 0.36, 0.02)
      root.add(rim)
      // Regulation gold basketball perched on rim with recessed dark seams
      const ball = new THREE.Group()
      ball.position.set(0.14, 0.66, 0.03)
      ball.add(new THREE.Mesh(new THREE.SphereGeometry(0.30, 48, 36), m))
      for (const rot of [
        [0, 0, 0],
        [Math.PI / 2, 0, 0],
        [0, Math.PI / 4, Math.PI / 3],
        [0, -Math.PI / 4, -Math.PI / 3],
      ] as const) {
        const seam = new THREE.Mesh(new THREE.TorusGeometry(0.301, 0.009, 10, 48), mats.seamDark)
        seam.rotation.set(rot[0], rot[1], rot[2])
        ball.add(seam)
      }
      root.add(ball)
      break
    }

    case 'ibjjf-medal': {
      const discMat = finish ? mainMat : mats.gold
      addMedalAssembly(root, discMat, mats.brushedGold, mats.ribbonBlue, 0.54, 0.095, -0.14)
      break
    }

    case 'marathon-medal': {
      const discMat = finish ? mainMat : mats.platinum
      addMedalAssembly(root, discMat, mats.chrome, mats.ribbonBurgundy, 0.55, 0.095, -0.14)
      break
    }

    case 'pan-medal': {
      const discMat = finish ? mainMat : mats.gold
      addMedalAssembly(root, discMat, mats.brushedGold, mats.ribbonBlue, 0.52, 0.09, -0.14)
      break
    }

    case 'gamification-medal': {
      const discMat = finish ? mainMat : mats.gold
      addMedalAssembly(root, discMat, trimMat, mats.ribbonBurgundy, 0.54, 0.095, -0.14)
      // Raised star emblem on upper face
      const starRing = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.018, 14, 48), accentMat)
      starRing.position.set(0, -0.14, 0.055)
      root.add(starRing)
      break
    }

    case 'host-trophy': {
      const bodyMat = finish ? mainMat : mats.chrome
      const goldMat = finish ? accentMat : mats.gold
      addSteppedPlinth(root, mats.obsidian, goldMat, -0.96, -0.60, 0.46)
      // Sculpted architectural chrome column + gold ring crown
      addLathe(root, [
        [0, -0.60], [0.28, -0.60], [0.22, -0.36], [0.18, 0.05], [0.34, 0.44], [0.38, 0.62], [0.26, 0.66], [0, 0.56],
      ], bodyMat)
      const halo = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.038, 20, 64), goldMat)
      halo.position.y = 0.52
      halo.rotation.x = 0.25
      root.add(halo)
      const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 1), goldMat)
      core.position.y = 0.72
      root.add(core)
      break
    }

    case 'certificate': {
      const frameMat = finish ? mainMat : mats.chrome
      const sealMat = finish ? accentMat : mats.gold
      // Beveled metallic outer frame
      const outer = new THREE.Mesh(new THREE.BoxGeometry(1.48, 1.04, 0.08), frameMat)
      outer.position.y = 0.04
      root.add(outer)
      const face = new THREE.Mesh(new THREE.BoxGeometry(1.30, 0.86, 0.09), mats.parchment)
      face.position.y = 0.04
      root.add(face)
      // Embossed wax/foil seal at bottom right
      const seal = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.032, 36), sealMat)
      seal.rotation.x = Math.PI / 2
      seal.position.set(0.42, -0.22, 0.055)
      root.add(seal)
      const sealRim = new THREE.Mesh(new THREE.TorusGeometry(0.125, 0.016, 14, 36), mats.brushedGold)
      sealRim.position.set(0.42, -0.22, 0.068)
      root.add(sealRim)
      break
    }

    case 'atp-finals': {
      const m = finish ? mainMat : mats.chrome
      addSteppedPlinth(root, mats.obsidian, m, -0.96, -0.62, 0.44)
      addLathe(root, [
        [0, -0.62], [0.22, -0.62], [0.16, -0.24], [0.36, 0.26], [0.46, 0.64], [0.40, 0.66], [0.28, 0.22], [0, 0.14],
      ], m)
      for (let i = 0; i < 4; i++) {
        const rib = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.018, 14, 48), mats.platinum)
        rib.rotation.y = (i / 4) * Math.PI
        rib.position.y = 0.22
        root.add(rib)
      }
      break
    }

    case 'shield': {
      const m = finish ? mainMat : mats.chrome
      const shield = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.72, 0.1, 6), m)
      shield.rotation.x = Math.PI / 2
      root.add(shield)
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.028, 16, 6), accentMat)
      ring.position.z = 0.052
      root.add(ring)
      break
    }

    case 'medal': {
      addMedalAssembly(root, mainMat, accentMat, mats.ribbonBlue, 0.52, 0.09, -0.14)
      break
    }

    case 'cup':
    default: {
      addSteppedPlinth(root, mats.obsidian, mainMat, -0.96, -0.62, 0.42)
      addLathe(root, [
        [0, -0.62], [0.22, -0.62], [0.12, -0.34], [0.14, -0.12], [0.44, 0.12],
        [0.50, 0.52], [0.44, 0.54], [0.36, 0.18], [0, 0.08],
      ], mainMat)
      for (const side of [-1, 1] as const) {
        addBezierHandle(root, side, [[0.46, 0.44], [0.84, 0.56], [0.80, 0.04], [0.28, -0.06]], 0.038, mainMat)
      }
      break
    }
  }

  return root
}

function fitGroupToStage(group: THREE.Object3D, targetExtent = 1.92) {
  const box = new THREE.Box3().setFromObject(group)
  const size = new THREE.Vector3()
  const center = new THREE.Vector3()
  box.getSize(size)
  box.getCenter(center)
  const maxDim = Math.max(size.x, size.y, size.z)
  if (maxDim > 0.0001) {
    const scale = targetExtent / maxDim
    group.scale.multiplyScalar(scale)
    group.position.sub(center.multiplyScalar(scale))
  }
}

function disposeObjectTree(root: THREE.Object3D) {
  root.traverse((node) => {
    if (node instanceof THREE.Mesh) {
      node.geometry.dispose()
      const materials = Array.isArray(node.material) ? node.material : [node.material]
      for (const mat of materials) {
        if ('map' in mat && mat.map instanceof THREE.Texture) mat.map.dispose()
        mat.dispose()
      }
    }
  })
}

export function inspectTrophyModel(shape: TrophyShape, finish?: TrophyFinish): {
  meshCount: number
  vertexCount: number
  hasMetallicMaterial: boolean
  bounds: { width: number; height: number; depth: number }
} {
  const mats = createMaterialLibrary()
  const group = buildTrophyGroup(shape, finish, mats)
  let meshCount = 0
  let vertexCount = 0
  let hasMetallicMaterial = false
  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      meshCount += 1
      const pos = obj.geometry.getAttribute('position')
      if (pos) {
        vertexCount += pos.count
        for (let i = 0; i < pos.count; i++) {
          if (!Number.isFinite(pos.getX(i)) || !Number.isFinite(pos.getY(i)) || !Number.isFinite(pos.getZ(i))) {
            throw new Error(`Non-finite vertex detected in trophy shape "${shape}"`)
          }
        }
      }
      const materials = Array.isArray(obj.material) ? obj.material : [obj.material]
      for (const m of materials) {
        if (m instanceof THREE.MeshPhysicalMaterial && m.metalness >= 0.9 && m.envMapIntensity >= 1.4) {
          hasMetallicMaterial = true
        }
      }
    }
  })
  const box = new THREE.Box3().setFromObject(group)
  const size = new THREE.Vector3()
  box.getSize(size)
  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh) obj.geometry.dispose()
  })
  for (const m of Object.values(mats)) m.dispose()
  return {
    meshCount,
    vertexCount,
    hasMetallicMaterial,
    bounds: { width: size.x, height: size.y, depth: size.z },
  }
}

function acquireWebGLContext(canvas: HTMLCanvasElement): WebGLRenderingContext | WebGL2RenderingContext | null {
  if (!canvas || typeof canvas.getContext !== 'function') return null
  try {
    const gl2 = canvas.getContext('webgl2', { alpha: true, antialias: true, powerPreference: 'high-performance' })
    if (gl2) return gl2 as WebGL2RenderingContext
    const gl = canvas.getContext('webgl', { alpha: true, antialias: true, powerPreference: 'high-performance' })
    return (gl as WebGLRenderingContext | null) ?? null
  } catch {
    return null
  }
}

export function createTrophyScene(
  canvas: HTMLCanvasElement,
  shape: TrophyShape,
  finish?: TrophyFinish,
  plaqueLines?: readonly string[],
  modelUrl?: string,
): TrophySceneHandle | null {
  const context = acquireWebGLContext(canvas)
  if (!context || typeof window === 'undefined' || typeof document === 'undefined') return null

  let renderer: THREE.WebGLRenderer
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      context,
      alpha: true,
      antialias: true,
      powerPreference: 'high-performance',
    })
  } catch {
    return null
  }

  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.22
  renderer.setClearColor(0x000000, 0)

  const scene = new THREE.Scene()
  const envTarget = buildStudioEnvironment(renderer)
  scene.environment = envTarget.texture

  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 25)
  camera.position.set(0, 0.12, 4.35)
  camera.lookAt(0, 0, 0)

  // Subtle physical studio key + rim lights complementing the HDRI cubemap
  const keyLight = new THREE.DirectionalLight(0xfff6e8, 1.35)
  keyLight.position.set(3.2, 4.5, 4.2)
  scene.add(keyLight)

  const rimLight = new THREE.DirectionalLight(0xd9e8ff, 0.95)
  rimLight.position.set(-4.0, 2.2, -3.5)
  scene.add(rimLight)

  const fillLight = new THREE.HemisphereLight(0xf6f8ff, 0x1a1c24, 0.55)
  scene.add(fillLight)

  const pivot = new THREE.Group()
  scene.add(pivot)

  const mats = createMaterialLibrary()
  let activeModel: THREE.Object3D = buildTrophyGroup(shape, finish, mats)
  const plaque = createPlaqueMesh(shape, plaqueLines)
  if (plaque) activeModel.add(plaque.mesh)
  pivot.add(activeModel)

  let lastYaw = -0.36
  let lastPitch = 0.14
  let disposed = false
  let loadedGltf: THREE.Object3D | null = null

  function renderFrame(yaw: number, pitch: number) {
    if (disposed) return
    const gl = renderer.getContext()
    if (gl.isContextLost()) return
    lastYaw = yaw
    lastPitch = pitch
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2)
    const cssWidth = Math.max(1, canvas.clientWidth || 300)
    const cssHeight = Math.max(1, canvas.clientHeight || 300)
    renderer.setPixelRatio(pixelRatio)
    renderer.setSize(cssWidth, cssHeight, false)
    camera.aspect = cssWidth / cssHeight
    camera.updateProjectionMatrix()
    pivot.rotation.set(pitch, yaw, 0, 'YXZ')
    renderer.render(scene, camera)
  }

  // Optional .glb model loader (e.g. Meshy / Blender / CC0 GLB trophies)
  if (modelUrl) {
    const loader = new GLTFLoader()
    loader.load(
      modelUrl,
      (gltf) => {
        if (disposed) {
          disposeObjectTree(gltf.scene)
          return
        }
        const model = gltf.scene
        model.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            const materials = Array.isArray(obj.material) ? obj.material : [obj.material]
            for (const mat of materials) {
              if (mat instanceof THREE.MeshStandardMaterial || mat instanceof THREE.MeshPhysicalMaterial) {
                mat.envMapIntensity = Math.max(mat.envMapIntensity ?? 1, 1.65)
                mat.needsUpdate = true
              }
            }
          }
        })
        fitGroupToStage(model, 1.92)
        pivot.remove(activeModel)
        loadedGltf = model
        activeModel = model
        pivot.add(model)
        renderFrame(lastYaw, lastPitch)
      },
      undefined,
      () => {
        // Keep procedural Three.js PBR trophy smoothly on load failure
      },
    )
  }

  function dispose() {
    if (disposed) return
    disposed = true
    if (loadedGltf) disposeObjectTree(loadedGltf)
    pivot.traverse((obj) => {
      if (obj instanceof THREE.Mesh) obj.geometry.dispose()
    })
    if (plaque) {
      plaque.texture.dispose()
      if (plaque.mesh.material instanceof THREE.Material) plaque.mesh.material.dispose()
    }
    for (const mat of Object.values(mats)) mat.dispose()
    envTarget.dispose()
    renderer.dispose()
  }

  return { draw: renderFrame, dispose }
}
