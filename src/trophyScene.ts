export type TrophyShape = 'cup' | 'shield' | 'medal'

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

function lathe(mesh: number[], profile: readonly ProfilePoint[], finish: number) {
  const rings = profile.map(([radius, height], index) => {
    const previous = profile[Math.max(0, index - 1)]
    const next = profile[Math.min(profile.length - 1, index + 1)]
    const run = next[0] - previous[0]
    const rise = next[1] - previous[1]
    return Array.from({ length: resolutions + 1 }, (_, step): Vertex => {
      const azimuth = step * turn / resolutions
      const x = Math.cos(azimuth)
      const z = Math.sin(azimuth)
      return [[radius * x, height, radius * z], normalized(x * rise, -run, z * rise), finish]
    })
  })

  for (let row = 1; row < rings.length; row++) {
    for (let column = 0; column < resolutions; column++) {
      quad(mesh, rings[row - 1][column], rings[row][column], rings[row][column + 1], rings[row - 1][column + 1])
    }
  }
}

function handle(mesh: number[], direction: number) {
  const knobs: FacePoint[] = [[.57, .68], [1.01, .87], [.98, .30], [.32, .20]]
  const length = 32
  const sides = 16
  const radius = .043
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
      return [[x + radius * normal[0], y + radius * normal[1], radius * normal[2]], normal, .02]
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

function trophyGeometry(shape: TrophyShape) {
  const mesh: number[] = []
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
  v_finish = a_finish;
  float depth = 4.5 - v_position.z;
  gl_Position = vec4(v_position.x * 3.42 / u_aspect, v_position.y * 3.42, depth * 1.22222 - 2.22222, depth);
}`

const fragmentShader = `
precision mediump float;
varying vec3 v_position;
varying vec3 v_normal;
varying float v_finish;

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
  float tone = mix(clamp(chrome, 0.09, 1.0), graphite, v_finish);
  gl_FragColor = vec4(tone * vec3(0.96, 0.98, 1.0), 1.0);
}`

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
  const dispose = () => {
    gl.deleteShader(vertex)
    gl.deleteShader(fragment)
    gl.deleteProgram(program)
    gl.deleteBuffer(buffer)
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
