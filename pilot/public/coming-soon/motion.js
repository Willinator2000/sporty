const installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone
const appFragment = ['#meine-runden', '#sportstaetten'].includes(location.hash)
if (location.pathname === '/' && (installed || appFragment)) {
  location.replace('/app' + location.search + location.hash)
} else {
  startRibbons()
}

function startRibbons() {
  const landing = document.querySelector('.landing')
  const intro = document.querySelector('.intro')
  const svg = document.querySelector('.ribbons')
  const control = document.querySelector('.motion-control')
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
  const palette = ['#ff8b67', '#5ea2ff', '#58e0b5', '#ffc765', '#67d8eb']
  const sportMarks = [
    'M3 11a9 9 0 1 0 18 2 9 9 0 1 0-18-2m3-5c4 1 5 5 5 7m7 5c-1-4-4-6-7-5',
    'M4 20l5-5m1 1-3-3m2 1c-2-2-1-6 2-9s7-4 9-2 1 6-2 9-7 4-9 2m3-7 5 5m-4-7 6 6m-2-7-7 7M3 6h.01',
    'M5 8l5-4 4 0 5 4 2 7-5 2-1-4-1 7h-4l-1-7-1 4-5-2zm5-4 4 8m-4 0 4-8m-5 10h6',
    'M4 17h3m-5 3c3 0 3-2 5-2s3 2 5 2 3-2 5-2 3 2 5 2M8 16l4-4 3 2 4 0m-9-3-3-2 5-2 4 2m2-3h.01',
    'M2 17a4 4 0 1 0 8 0 4 4 0 1 0-8 0m12 0a4 4 0 1 0 8 0 4 4 0 1 0-8 0M6 17l4-7 4 7m-2-7 3-3 3 10m-9-8h4m2-2h3',
    'M4 8v8m3-10v12m10-12v12m3-10v8M7 12h10M2 12h2m16 0h2',
    'M8 5a2 2 0 1 0 .01 0M5 20l3-4 4-2-2-3-3 2H4m8 1 3 2 2 5m-7-10 4 0 2 2h3',
    'M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0m.5-2 7.5 2 9-3m-9 12c2-7 2-12-.5-18m5.5 1c-4 2-7 5-8 9l-3 3',
    'M5 10c6-1 11-2 15-6-1 5-1 10-7 15-3 3-7 2-9 0-2-2-2-6 1-9zm1 8 11-11m-7 2 5 5m-8-2 5 5',
    'm3 20 7-11 3 4 3-8 5 15H3zm11-10 2 3 2-2M6 16l3 1 1-3',
    'M7 3C4 7 4 16 7 21m0-18c7 3 11 8 0 18m0-18v18m-4-9h17l-3-3m3 3-3 3',
    'm6 22 3-9m-4 1 7-9 8-2-2 8-9 7m1-8 5 5m-2-8 4 4',
    'M2 18h16c2 0 3-1 4-3M5 20h15M10 6l2 5 4 1m-4-1-4 2-2 4m6-6 3 6m-1-13h.01',
    'M3 16c3 2 9 2 13-1s6-5 6-7l-4 1-4 4-8 2-3 1zm1 4h.01m12-1h.01',
    'M3 15c2 4 6 6 10 5 4-1 7-5 8-9H3zm5-4 6-7m0 7 4-4M7 23h10',
    'M4 19l11-8m-8 6c-3-4-2-8 1-11 4-4 8-3 11 0s3 7 0 10c-3 3-7 4-10 2m4-11h.01',
    'M6 9h12l-2 9H8zm-1-1 2-3h10l2 3M5 9h14m-9 5h4',
    'm4 20 2-8 5-3 4 2 4-4m-8 2 1-5m3 7 1 6 5 2M6 12 3 9m15-4h.01',
    'm3 19 18-14M7 16l4 4m-6-1 2 2m8-13 3 3m-1-5 2 2',
    'M2 18c4-5 7 3 12-1 3-2 6-3 8-2M3 21c4-5 7 3 12-1l6-3m-12-5 2-5 5 2 2-1m-7-1 4 7',
    'M5 21h14M11 21V4l8 3-8 3m-6 6h.01',
    'M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0m9-4 4 3-2 5h-4l-2-5 4-3zm-4 3L4 9m12 2 4-2m-6 7 3 3m-7-3-3 3m5-11V3',
    'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM3 12h18M12 3v18M6 5c5 4 5 10 0 14M18 5c-5 4-5 10 0 14', // Basketball
    'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9 0c-3-3-3-6-2-9m2 9c4 0 7 2 8 4m-8-4c-2 4-5 5-8 5m10-6c2-2 4-2 6-2M9 15c1 3 3 5 5 6', // Volleyball
    'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM6 5c6 4 6 10 0 14m12-14c-6 4-6 10 0 14M8 9l3-1m-2 5h3m-4 3 3 1m5-7-3-1m2 5-3 1', // Baseball
    'M6 21a2 2 0 1 0 0-4 2 2 0 0 0 0 4Zm6-3h9m-5 0V3l6 3-6 3M5 10l5 4-2 2-4-4Z', // Golf
    'M5 8c0-2 1-4 2-4s2 2 2 4l-1 3c0 2 3 3 3 7l-1 3H4l-1-3c0-4 3-5 3-7Zm1 3h2m14 6a5 5 0 1 0-10 0 5 5 0 0 0 10 0Zm-6-1h.01m3 0h.01m-2-2h.01', // Bowling
    'm4 8 4-4 3 3a3 3 0 0 1-4 4L4 8Zm6 1 8 4 3 7-7 1-5-10m4 0 5 9m-7-7 9 5', // Badminton
    'M6 3l7 14 6 1a2 2 0 0 1 0 4h-7L3 4m0 15h4v2H3z', // Ice hockey
    'm5 21 5-5m-2-2 8-10 4 4-10 8zm10-11 3 3M4 10V4m3 6V4M3 4h5M19 19a2 2 0 1 0 0 .01', // Cricket
    'm4 21 9-9m-2-5 4-4 6 6-4 4-4-1zm2-1 6 5m-3-7 1 8m-4-3 6-2', // Lacrosse
    'M3 9c2 4 4 5 7 5h5c3 0 5-1 6-4M7 18a2 2 0 1 0 4 0 2 2 0 0 0-4 0Zm9 0a2 2 0 1 0 4 0 2 2 0 0 0-4 0Z', // Skateboarding
    'm4 21 5-6m0 0c-2-2-1-6 2-9s7-4 9-2 1 6-2 9-7 4-9 2Zm1-3 4 4M5 6a2 2 0 1 0 0 .01', // Table tennis
    'M4 20h15l-1-4-4-1-1-4 4 2 3-2-5-5-1-3-2 3C8 6 6 10 6 15Zm10-11h.01', // Equestrian
    'M5 22V3m0 1h14l-2 5 2 5H5m5-10v10m5-10v10M5 9h12', // Motor racing
    'M2 14h20l-4 3H6Zm8-3 5-5m-7 6 3-4m-8 11c3 0 3-2 6-2s3 2 6 2 3-2 6-2m-9-13h.01', // Rowing
    'm4 20 4-4m-3-3 6 6m-3-3L20 4m-5 3 5-3-3 5', // Fencing
    'M3 6h7l3 3 4 2m-6-4 4-3m-7 3-4 4m15 2h.01M2 18c3 0 3-2 5-2s3 2 5 2 3-2 5-2 3 2 5 2m-20 4c3 0 3-2 5-2s3 2 5 2 3-2 5-2 3 2 5 2', // Diving
    'M5 3c10 2 10 16 0 18V3Zm1 9h15m-4-3 4 3-4 3', // Archery
    'm4 21 5-5m0 0-1-5 7-8 6 6-8 7Zm4-8h.01m3-2h.01m-1 5h.01m3-2h.01M4 6a2 2 0 1 0 0 .01', // Pickleball
  ]

  let tracks = []
  let animation
  let lastTime
  let travel = 0
  let paused = false

  function element(tag, attributes = {}) {
    const node = document.createElementNS('http://www.w3.org/2000/svg', tag)
    for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value)
    return node
  }

  function buildTrack(d, width, height, index) {
    const laneWidth = width < 550 ? 62 : 76
    const maskId = 'icon-lane-' + index
    const outline = { d, fill: 'none' }
    const mask = element('mask', {
      id: maskId, maskUnits: 'userSpaceOnUse', x: -120, y: 0, width: width + 240, height,
    })
    mask.append(element('path', { ...outline, stroke: '#fff', 'stroke-width': laneWidth }))
    svg.append(mask)
    svg.append(element('path', { ...outline, stroke: '#fff', 'stroke-width': laneWidth + 3 }))
    const path = element('path', { ...outline, stroke: 'var(--surface)', 'stroke-width': laneWidth })
    svg.append(path)

    const group = element('g', { mask: 'url(#' + maskId + ')' })
    svg.append(group)
    const length = path.getTotalLength()
    const step = length / Math.ceil(length / 42)
    const icons = Array.from({ length: Math.round(length / step) * 2 }, (_, slot) => {
      const row = slot % 2
      const ordinal = Math.floor(slot / 2)
      const mark = (ordinal * 7 + row * 5 + index * 9) % sportMarks.length
      const icon = element('path', {
        d: sportMarks[mark], fill: 'none', stroke: palette[(ordinal + row * 2 + index) % palette.length],
        'stroke-width': 1.65, 'stroke-linecap': 'round', 'stroke-linejoin': 'round',
      })
      group.append(icon)
      return { icon, distance: (ordinal + row * 0.5) * step, offset: row === 0 ? -15 : 15 }
    })
    return { path, length, icons, direction: index === 0 ? -1 : 1 }
  }

  function render() {
    for (const { path, length, icons, direction } of tracks) {
      const shift = (travel * direction) % length
      for (const { icon, distance, offset } of icons) {
        const along = (distance + shift + length) % length
        const point = path.getPointAtLength(along)
        const before = path.getPointAtLength(Math.max(0, along - 1))
        const after = path.getPointAtLength(Math.min(length, along + 1))
        const dx = after.x - before.x
        const dy = after.y - before.y
        const norm = Math.hypot(dx, dy) || 1
        const x = point.x - dy / norm * offset - 11
        const y = point.y + dx / norm * offset - 11
        icon.setAttribute('transform', 'translate(' + x.toFixed(2) + ' ' + y.toFixed(2) + ') scale(.92)')
      }
    }
  }

  function layout() {
    const frame = landing.getBoundingClientRect()
    const content = intro.getBoundingClientRect()
    const { width, height } = frame
    const top = Math.max(34, content.top - frame.top - 65)
    const bottom = Math.min(height - 50, content.bottom - frame.top + 75)
    const dip = Math.min(width * 0.12, 125)
    const upper = 'M -115 ' + (top - 55) + ' C ' + (width * .11) + ' ' + (top - 54) +
      ' ' + (width * .21) + ' ' + (top + 35) + ' ' + (width * .51) + ' ' + top +
      ' S ' + (width * .82) + ' ' + (top - dip) + ' ' + (width + 115) + ' ' + (top - 35)
    const lower = 'M -115 ' + (bottom + 55) + ' C ' + (width * .12) + ' ' + (bottom + 64) +
      ' ' + (width * .23) + ' ' + (bottom - 26) + ' ' + (width * .55) + ' ' + bottom +
      ' S ' + (width * .84) + ' ' + (bottom + dip) + ' ' + (width + 115) + ' ' + (bottom + 40)

    svg.setAttribute('viewBox', '0 0 ' + width + ' ' + height)
    svg.replaceChildren()
    tracks = [buildTrack(upper, width, height, 0), buildTrack(lower, width, height, 1)]
    render()
  }

  function tick(time) {
    if (lastTime !== undefined) travel += Math.min(time - lastTime, 50) * 0.022
    lastTime = time
    render()
    animation = requestAnimationFrame(tick)
  }

  function syncMotion() {
    cancelAnimationFrame(animation)
    lastTime = undefined
    control.hidden = reducedMotion.matches
    control.textContent = paused ? 'Play motion' : 'Pause motion'
    if (!paused && !reducedMotion.matches && !document.hidden) {
      animation = requestAnimationFrame(tick)
    }
  }

  control.addEventListener('click', () => {
    paused = !paused
    syncMotion()
  })
  reducedMotion.addEventListener('change', syncMotion)
  document.addEventListener('visibilitychange', syncMotion)

  const observer = new ResizeObserver(layout)
  observer.observe(landing)
  observer.observe(intro)
  layout()
  syncMotion()
}
