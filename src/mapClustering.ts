export const CLUSTER_DISAGGREGATE_ZOOM = 15

/**
 * Returns the world-pixel grid cell size for zoom-based clustering,
 * or `null` when zoomed in far enough to render every venue individually.
 * Using world-projected coordinates at `Math.floor(zoom)` guarantees that
 * panning never merges or splits clusters — only zooming changes aggregation.
 */
export function clusterCellSizeForZoom(zoom: number): number | null {
  if (zoom >= CLUSTER_DISAGGREGATE_ZOOM) return null
  if (zoom >= 13) return 42
  if (zoom >= 11) return 58
  return 76
}

export interface ViewportRect {
  width: number
  height: number
}

export interface Point2D {
  x: number
  y: number
}

/**
 * Computes the minimal smooth pan delta [dx, dy] needed so a clicked pin stays
 * comfortably visible ABOVE the floating bottom detail card without jumping
 * or recentering when the pin is already clearly visible.
 */
export function computeSafePanOffset(
  pinPoint: Point2D,
  viewport: ViewportRect,
  detailCardClearancePx = 272,
  edgeMarginPx = 42,
): [number, number] {
  const safeLeft = edgeMarginPx
  const safeRight = Math.max(safeLeft + 1, viewport.width - edgeMarginPx)
  const safeTop = edgeMarginPx
  const safeBottom = Math.max(safeTop + 24, viewport.height - Math.min(detailCardClearancePx, viewport.height * 0.64))

  let dx = 0
  let dy = 0

  if (pinPoint.x < safeLeft) dx = pinPoint.x - safeLeft
  else if (pinPoint.x > safeRight) dx = pinPoint.x - safeRight

  if (pinPoint.y < safeTop) dy = pinPoint.y - safeTop
  else if (pinPoint.y > safeBottom) dy = pinPoint.y - safeBottom

  return [Math.round(dx), Math.round(dy)]
}
