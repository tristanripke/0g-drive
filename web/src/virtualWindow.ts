// Threshold-gated windowing geometry for large folders (> 80 files).
// Folders at or below VIRTUAL_THRESHOLD render the plain unvirtualized DOM tree.

export const VIRTUAL_THRESHOLD = 80
export const LIST_ROW_HEIGHT = 53
export const LIST_OVERSCAN = 10
export const GRID_OVERSCAN_ROWS = 4
export const GRID_DEFAULT_ROW_HEIGHT = 220

export interface ListWindowInput {
  count: number
  scrollTop: number
  viewportHeight: number
  rowHeight?: number
  overscan?: number
  pinnedIndices?: readonly number[]
}

export interface ListWindowResult {
  virtualized: boolean
  start: number
  end: number
  topPx: number
  bottomPx: number
  pinnedBefore: number[]
  pinnedAfter: number[]
}

export function computeListWindow({
  count,
  scrollTop,
  viewportHeight,
  rowHeight = LIST_ROW_HEIGHT,
  overscan = LIST_OVERSCAN,
  pinnedIndices,
}: ListWindowInput): ListWindowResult {
  const safeCount = Math.max(0, Math.floor(count))
  if (safeCount <= VIRTUAL_THRESHOLD) {
    return {
      virtualized: false,
      start: 0,
      end: safeCount,
      topPx: 0,
      bottomPx: 0,
      pinnedBefore: [],
      pinnedAfter: [],
    }
  }
  const safeRowH = rowHeight > 0 && Number.isFinite(rowHeight) ? rowHeight : LIST_ROW_HEIGHT
  const safeScroll = Math.max(0, Number.isFinite(scrollTop) ? scrollTop : 0)
  const safeViewport = Math.max(safeRowH, Number.isFinite(viewportHeight) ? viewportHeight : safeRowH * 15)
  const safeOverscan = Math.max(0, Math.floor(overscan))

  const rawStart = Math.floor(safeScroll / safeRowH) - safeOverscan
  const rawEnd = Math.ceil((safeScroll + safeViewport) / safeRowH) + safeOverscan
  const start = Math.max(0, Math.min(safeCount, rawStart))
  const end = Math.max(start, Math.min(safeCount, rawEnd))

  const pinnedBefore: number[] = []
  const pinnedAfter: number[] = []
  if (pinnedIndices && pinnedIndices.length > 0) {
    const seen = new Set<number>()
    for (const raw of pinnedIndices) {
      if (!Number.isInteger(raw) || raw < 0 || raw >= safeCount || seen.has(raw)) continue
      seen.add(raw)
      if (raw < start) pinnedBefore.push(raw)
      else if (raw >= end) pinnedAfter.push(raw)
    }
    pinnedBefore.sort((a, b) => a - b)
    pinnedAfter.sort((a, b) => a - b)
  }

  const topPx = Math.max(0, (start - pinnedBefore.length) * safeRowH)
  const bottomPx = Math.max(0, (safeCount - end - pinnedAfter.length) * safeRowH)
  return {
    virtualized: true,
    start,
    end,
    topPx,
    bottomPx,
    pinnedBefore,
    pinnedAfter,
  }
}

export interface GridWindowInput {
  count: number
  containerWidth: number
  minTileWidth: number
  gap: number
  /** Exact rendered CSS Grid column count when measured from getComputedStyle(grid).gridTemplateColumns. */
  cols?: number
  rowHeight?: number
  scrollTop: number
  viewportHeight: number
  overscanRows?: number
  pinnedIndices?: readonly number[]
}

export interface GridWindowResult {
  virtualized: boolean
  cols: number
  start: number
  end: number
  paddingTop: number
  paddingBottom: number
  pinnedBefore: number[]
  pinnedAfter: number[]
}

export function computeGridWindow({
  count,
  containerWidth,
  minTileWidth,
  gap,
  cols: measuredCols,
  rowHeight = GRID_DEFAULT_ROW_HEIGHT,
  scrollTop,
  viewportHeight,
  overscanRows = GRID_OVERSCAN_ROWS,
  pinnedIndices,
}: GridWindowInput): GridWindowResult {
  const safeCount = Math.max(0, Math.floor(count))
  const safeGap = Math.max(0, Number.isFinite(gap) ? gap : 0)
  const safeMinTile = minTileWidth > 0 && Number.isFinite(minTileWidth) ? minTileWidth : 180
  const safeWidth = containerWidth > 0 && Number.isFinite(containerWidth) ? containerWidth : safeMinTile
  const cols =
    measuredCols !== undefined && Number.isInteger(measuredCols) && measuredCols > 0
      ? measuredCols
      : Math.max(1, Math.floor((safeWidth + safeGap) / (safeMinTile + safeGap)))

  if (safeCount <= VIRTUAL_THRESHOLD) {
    return {
      virtualized: false,
      cols,
      start: 0,
      end: safeCount,
      paddingTop: 0,
      paddingBottom: 0,
      pinnedBefore: [],
      pinnedAfter: [],
    }
  }

  const safeRowH = rowHeight > 0 && Number.isFinite(rowHeight) ? rowHeight : GRID_DEFAULT_ROW_HEIGHT
  const stride = safeRowH + safeGap
  const safeScroll = Math.max(0, Number.isFinite(scrollTop) ? scrollTop : 0)
  const safeViewport = Math.max(stride, Number.isFinite(viewportHeight) ? viewportHeight : stride * 4)
  const safeOverscan = Math.max(0, Math.floor(overscanRows))

  const totalRows = Math.ceil(safeCount / cols)
  const startRow = Math.max(0, Math.min(totalRows, Math.floor(safeScroll / stride) - safeOverscan))
  const endRow = Math.max(startRow, Math.min(totalRows, Math.ceil((safeScroll + safeViewport) / stride) + safeOverscan))
  const start = Math.min(safeCount, startRow * cols)
  const end = Math.min(safeCount, endRow * cols)

  const pinnedBefore: number[] = []
  const pinnedAfter: number[] = []
  if (pinnedIndices && pinnedIndices.length > 0) {
    const seen = new Set<number>()
    for (const raw of pinnedIndices) {
      if (!Number.isInteger(raw) || raw < 0 || raw >= safeCount || seen.has(raw)) continue
      seen.add(raw)
      if (raw < start) pinnedBefore.push(raw)
      else if (raw >= end) pinnedAfter.push(raw)
    }
    pinnedBefore.sort((a, b) => a - b)
    pinnedAfter.sort((a, b) => a - b)
  }

  const paddingTop = Math.max(0, startRow * stride)
  const paddingBottom = Math.max(0, (totalRows - endRow) * stride)
  return {
    virtualized: true,
    cols,
    start,
    end,
    paddingTop,
    paddingBottom,
    pinnedBefore,
    pinnedAfter,
  }
}
