import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { RotateCcw, RotateCw, View } from 'lucide-react'
import type { createTrophyScene, TrophyShape } from './trophyScene'

function initialAngle(shape: TrophyShape) {
  return shape === 'wimbledon-women' || shape === 'pan-medal' ? { yaw: -.23, pitch: .075 } : { yaw: -.36, pitch: .14 }
}
const turnStep = Math.PI / 8
const fullTurn = Math.PI * 2

export function TrophyImage({ shape }: { shape: TrophyShape }) {
  return <img alt="" src={`/images/trophy-${shape}.webp`} width={360} height={360} decoding="async" draggable={false} />
}

export function TrophyViewer({ shape, title }: { shape: TrophyShape; title: string }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const scene = useRef<ReturnType<typeof createTrophyScene>>(null)
  const angle = useRef(initialAngle(shape))
  const frame = useRef(0)
  const drag = useRef<{ id: number; x: number; y: number } | null>(null)
  const instructions = useId()
  const [status, setStatus] = useState<'loading' | 'ready' | 'still'>('loading')
  const ready = status === 'ready'
  const [dragging, setDragging] = useState(false)

  function draw() {
    if (frame.current) return
    frame.current = requestAnimationFrame(() => {
      frame.current = 0
      scene.current?.draw(angle.current.yaw, angle.current.pitch)
    })
  }

  useEffect(() => {
    const element = canvas.current
    if (!element) return
    let active = true

    function setup() {
      void import('./trophyScene').then(({ createTrophyScene }) => {
        if (!active || !element) return
        scene.current = createTrophyScene(element, shape)
        setStatus(scene.current ? 'ready' : 'still')
        draw()
      }).catch(() => { if (active) setStatus('still') })
    }

    function loseContext(event: Event) {
      event.preventDefault()
      scene.current = null
      setStatus('still')
    }

    const resize = new ResizeObserver(draw)
    const initialize = requestAnimationFrame(setup)
    resize.observe(element)
    element.addEventListener('webglcontextlost', loseContext)
    element.addEventListener('webglcontextrestored', setup)
    return () => {
      active = false
      resize.disconnect()
      cancelAnimationFrame(initialize)
      cancelAnimationFrame(frame.current)
      frame.current = 0
      element.removeEventListener('webglcontextlost', loseContext)
      element.removeEventListener('webglcontextrestored', setup)
      scene.current?.dispose()
      scene.current = null
    }
  }, [shape])

  function rotate(yaw: number, pitch = 0) {
    angle.current.yaw = (angle.current.yaw + yaw) % fullTurn
    angle.current.pitch = Math.max(-1.06, Math.min(1.06, angle.current.pitch + pitch))
    draw()
  }

  function reset() {
    angle.current = initialAngle(shape)
    draw()
  }

  function keyRotate(event: KeyboardEvent<HTMLCanvasElement>) {
    switch (event.key) {
      case 'ArrowLeft': rotate(-turnStep); break
      case 'ArrowRight': rotate(turnStep); break
      case 'ArrowUp': rotate(0, turnStep); break
      case 'ArrowDown': rotate(0, -turnStep); break
      case 'Home': reset(); break
      default: return
    }
    event.preventDefault()
  }

  function startDrag(event: PointerEvent<HTMLCanvasElement>) {
    if (!ready || event.button !== 0 || drag.current) return
    drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY }
    event.currentTarget.setPointerCapture(event.pointerId)
    setDragging(true)
  }

  function dragTrophy(event: PointerEvent<HTMLCanvasElement>) {
    const point = drag.current
    if (!point || point.id !== event.pointerId) return
    rotate((event.clientX - point.x) * .014, (event.clientY - point.y) * .010)
    point.x = event.clientX
    point.y = event.clientY
  }

  function endDrag(event: PointerEvent<HTMLCanvasElement>) {
    if (drag.current?.id !== event.pointerId) return
    drag.current = null
    setDragging(false)
  }

  return (
    <figure className="sp-trophy-viewer">
      <div className="sp-trophy-stage" data-rendered={ready} data-dragging={dragging}>
        <div className="sp-trophy-still" aria-hidden="true"><TrophyImage shape={shape} /></div>
        <canvas
          ref={canvas}
          role="img"
          aria-label={`3D-Ansicht: ${title}`}
          aria-describedby={instructions}
          aria-hidden={ready ? undefined : true}
          tabIndex={ready ? 0 : -1}
          onKeyDown={keyRotate}
          onPointerDown={startDrag}
          onPointerMove={dragTrophy}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onLostPointerCapture={endDrag}
        />
      </div>
      <figcaption className="sp-trophy-controls">
        <p id={instructions}>{ready ? 'Ziehen oder Pfeiltasten zum Drehen' : status === 'loading' ? '3D-Ansicht wird geladen …' : 'Standbild · 3D-Ansicht auf diesem Gerät nicht verfügbar'}</p>
        {ready && <div>
          <button type="button" aria-label="Nach links drehen" onClick={() => rotate(-turnStep)}><RotateCcw size={19} /></button>
          <button type="button" aria-label="Nach rechts drehen" onClick={() => rotate(turnStep)}><RotateCw size={19} /></button>
          <button type="button" aria-label="Ansicht zurücksetzen" onClick={reset}><View size={19} /></button>
        </div>}
      </figcaption>
    </figure>
  )
}
