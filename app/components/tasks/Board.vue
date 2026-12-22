<script setup lang="ts">
import type { BoardPosition } from '~/composables/tasks/useTaskBoard'

type Viewport = BoardPosition & { zoom: number }
type Gesture
  = | { type: 'pan', from: BoardPosition, view: Viewport }
    | { type: 'card', from: BoardPosition, id: number, origin: BoardPosition, moved: boolean }
    | { type: 'pinch', middle: BoardPosition, distance: number, view: Viewport }

const MIN_ZOOM = 0.25
const MAX_ZOOM = 2
const GRID = 24
/** Pointer travel, in pixels, before a press on a card becomes a drag. */
const DRAG_THRESHOLD = 5

const emit = defineEmits<{ create: [position: BoardPosition] }>()

const { tasks, loading, failed, refresh, moveTask } = useTaskBoard()

provide('changeTaskStatus', useChangeTaskStatus(refresh))

const canvas = useTemplateRef<HTMLElement>('canvas')
const content = useTemplateRef<HTMLElement>('content')

/** x and y: where the origin of the canvas sits on screen, in pixels. */
const view = useLocalStorage<Viewport | null>('roadmap-viewport', null, {
  serializer: {
    read: (value) => {
      try {
        const saved = JSON.parse(value)
        return [saved?.x, saved?.y, saved?.zoom].every(Number.isFinite) ? saved : null
      } catch {
        return null
      }
    },
    write: value => JSON.stringify(value)
  }
})
const viewport = computed<Viewport>(() => view.value ?? { x: GRID, y: GRID, zoom: 1 })

const clampZoom = (zoom: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom))

/** Pointer position relative to the top left corner of the canvas element. */
const localPoint = (event: MouseEvent): BoardPosition => {
  const rect = canvas.value!.getBoundingClientRect()
  return { x: event.clientX - rect.left, y: event.clientY - rect.top }
}

const toBoard = (point: BoardPosition): BoardPosition => ({
  x: Math.round((point.x - viewport.value.x) / viewport.value.zoom),
  y: Math.round((point.y - viewport.value.y) / viewport.value.zoom)
})

/** Zooms from `from`, keeping what is under `anchor` in place (moved to `target` if given). */
const zoomTo = (zoom: number, anchor: BoardPosition, from = viewport.value, target = anchor) => {
  const next = clampZoom(zoom)
  const ratio = next / from.zoom
  view.value = {
    x: target.x - (anchor.x - from.x) * ratio,
    y: target.y - (anchor.y - from.y) * ratio,
    zoom: next
  }
}

const canvasCenter = (): BoardPosition => ({
  x: canvas.value!.clientWidth / 2,
  y: canvas.value!.clientHeight / 2
})

const zoomBy = (factor: number) => zoomTo(viewport.value.zoom * factor, canvasCenter())

/** Height of each rendered card, by task id. */
const cardHeights = () => {
  const cards = content.value?.querySelectorAll<HTMLElement>('[data-card]') ?? []
  return new Map([...cards].map(card => [Number(card.dataset.card), card.offsetHeight]))
}

/** Shows every card. */
const fitView = () => {
  if (!canvas.value || !tasks.value.length) return

  const heights = cardHeights()
  const left = Math.min(...tasks.value.map(task => task.x))
  const top = Math.min(...tasks.value.map(task => task.y))
  const width = Math.max(...tasks.value.map(task => task.x + BOARD_CARD_WIDTH)) - left
  const height = Math.max(...tasks.value.map(task => task.y + (heights.get(task.id) ?? 0))) - top

  const { clientWidth, clientHeight } = canvas.value
  const zoom = clampZoom(
    Math.min(1, (clientWidth - 2 * GRID) / width, (clientHeight - 2 * GRID) / height)
  )
  view.value = {
    x: (clientWidth - width * zoom) / 2 - left * zoom,
    y: Math.max(GRID, (clientHeight - height * zoom) / 2) - top * zoom,
    zoom
  }
}

// First visit: start with every card in sight
watch(loading, async (isLoading) => {
  if (isLoading || view.value) return
  await nextTick()
  fitView()
})

const pointers = new Map<number, BoardPosition>()
let gesture: Gesture | undefined
/** Set after a drag, to ignore the click that the browser fires on release. */
let ignoreClick = false

const dragged = ref<BoardPosition & { id: number }>()
const isPanning = ref(false)
/** The last card moved stays above the others. */
const topCardId = ref<number>()

const cardStyle = (task: BoardPosition & { id: number }) => {
  const { x, y } = dragged.value?.id === task.id ? dragged.value : task
  return {
    width: `${BOARD_CARD_WIDTH}px`,
    transform: `translate(${x}px, ${y}px)`,
    zIndex: topCardId.value === task.id ? 1 : 0
  }
}

const pinchState = () => {
  const [a, b] = [...pointers.values()] as [BoardPosition, BoardPosition]
  return {
    middle: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
    distance: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y))
  }
}

const startPan = (from: BoardPosition) => {
  gesture = { type: 'pan', from, view: { ...viewport.value } }
}

const onPointerDown = (event: PointerEvent) => {
  // Left or middle button only
  if (event.pointerType === 'mouse' && event.button > 1) return

  const point = localPoint(event)
  pointers.set(event.pointerId, point)
  ignoreClick = false

  if (pointers.size === 2) {
    dragged.value = undefined
    ignoreClick = true
    gesture = { type: 'pinch', ...pinchState(), view: { ...viewport.value } }
    return
  }
  if (pointers.size > 2) return

  const card = (event.target as HTMLElement).closest<HTMLElement>('[data-card]')
  const task = event.button === 0 && card && tasks.value.find(t => t.id === Number(card.dataset.card))

  if (task) {
    gesture = { type: 'card', from: point, id: task.id, origin: { x: task.x, y: task.y }, moved: false }
  } else {
    if (event.button === 1) event.preventDefault()
    startPan(point)
  }
}

const onPointerMove = (event: PointerEvent) => {
  if (!pointers.has(event.pointerId) || !gesture) return
  // The button was released outside of the canvas, before the pointer was captured
  if (event.pointerType === 'mouse' && event.buttons === 0) return onPointerCancel(event)

  const point = localPoint(event)
  pointers.set(event.pointerId, point)

  if (gesture.type === 'pinch') {
    if (pointers.size < 2) return
    const { middle, distance } = pinchState()
    zoomTo(gesture.view.zoom * (distance / gesture.distance), gesture.middle, gesture.view, middle)
    return
  }

  const dx = point.x - gesture.from.x
  const dy = point.y - gesture.from.y

  if (gesture.type === 'pan') {
    if (!isPanning.value) {
      if (Math.hypot(dx, dy) < DRAG_THRESHOLD) return
      isPanning.value = true
      canvas.value?.setPointerCapture(event.pointerId)
    }
    view.value = { ...gesture.view, x: gesture.view.x + dx, y: gesture.view.y + dy }
    return
  }

  if (!gesture.moved) {
    if (Math.hypot(dx, dy) < DRAG_THRESHOLD) return
    gesture.moved = true
    ignoreClick = true
    topCardId.value = gesture.id
    // Captured only now: capturing on press would break the links and buttons of the card
    canvas.value?.setPointerCapture(event.pointerId)
  }
  dragged.value = {
    id: gesture.id,
    x: Math.round(gesture.origin.x + dx / viewport.value.zoom),
    y: Math.round(gesture.origin.y + dy / viewport.value.zoom)
  }
}

const endGesture = (event: PointerEvent) => {
  if (!pointers.delete(event.pointerId)) return
  isPanning.value = false
  dragged.value = undefined
  gesture = undefined

  // One finger left after a pinch: go on with a pan
  const [remaining] = pointers.values()
  if (pointers.size === 1 && remaining) startPan(remaining)
}

const onPointerUp = (event: PointerEvent) => {
  const drop = dragged.value
  if (drop && pointers.has(event.pointerId)) moveTask(drop.id, { x: drop.x, y: drop.y })
  endGesture(event)
}

const onPointerCancel = (event: PointerEvent) => endGesture(event)

const onClickCapture = (event: MouseEvent) => {
  if (!ignoreClick) return
  ignoreClick = false
  event.preventDefault()
  event.stopPropagation()
}

const onWheel = (event: WheelEvent) => {
  // Firefox reports lines instead of pixels
  const unit = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 : 1

  // A trackpad pinch is sent as a wheel event with ctrlKey
  if (event.ctrlKey || event.metaKey) {
    const delta = Math.max(-50, Math.min(50, event.deltaY * unit))
    zoomTo(viewport.value.zoom * Math.exp(-delta * 0.01), localPoint(event))
    return
  }
  const [dx, dy] = event.shiftKey && !event.deltaX ? [event.deltaY, 0] : [event.deltaX, event.deltaY]
  view.value = {
    ...viewport.value,
    x: viewport.value.x - dx * unit,
    y: viewport.value.y - dy * unit
  }
}

const onDoubleClick = (event: MouseEvent) => {
  if ((event.target as HTMLElement).closest('[data-card]')) return
  emit('create', toBoard(localPoint(event)))
}

/** Height reserved for a new card, or used for a card that is not rendered yet. */
const DEFAULT_CARD_HEIGHT = 200

/** The free spot closest to the middle of the visible area. */
const freeSpot = (): BoardPosition => {
  if (!canvas.value) return { x: 0, y: 0 }

  const middle = toBoard(canvasCenter())
  const center = {
    x: middle.x - Math.round(BOARD_CARD_WIDTH / 2),
    y: middle.y - DEFAULT_CARD_HEIGHT / 2
  }
  const heights = cardHeights()
  const isFree = ({ x, y }: BoardPosition) =>
    tasks.value.every(
      task =>
        x + BOARD_CARD_WIDTH + GRID <= task.x
        || task.x + BOARD_CARD_WIDTH + GRID <= x
        || y + DEFAULT_CARD_HEIGHT + GRID <= task.y
        || task.y + (heights.get(task.id) ?? DEFAULT_CARD_HEIGHT) + GRID <= y
    )

  // Look around the middle, without leaving the visible area
  const { zoom } = viewport.value
  const columns = Math.floor((canvas.value.clientWidth / zoom - BOARD_CARD_WIDTH) / 2 / GRID)
  const rows = Math.floor((canvas.value.clientHeight / zoom - DEFAULT_CARD_HEIGHT) / 2 / GRID)
  const spots: BoardPosition[] = []
  for (let column = -columns; column <= columns; column++) {
    for (let row = -rows; row <= rows; row++) {
      spots.push({ x: center.x + column * GRID, y: center.y + row * GRID })
    }
  }
  const distance = (spot: BoardPosition) => Math.hypot(spot.x - center.x, spot.y - center.y)
  const free = spots.sort((a, b) => distance(a) - distance(b)).find(isFree)
  if (free) return free

  // The visible area is full: overlap, but never exactly on top of another card
  const spot = { ...center }
  while (tasks.value.some(t => Math.abs(t.x - spot.x) < GRID && Math.abs(t.y - spot.y) < GRID)) {
    spot.x += GRID
    spot.y += GRID
  }
  return spot
}

const gridStyle = computed(() => {
  const { x, y, zoom } = viewport.value
  // Dots twice as far apart when zoomed out, to stay readable
  const size = GRID * zoom * (zoom < 0.6 ? 2 : 1)
  return {
    backgroundImage: 'radial-gradient(var(--ui-border-accented) 1px, transparent 1px)',
    backgroundSize: `${size}px ${size}px`,
    backgroundPosition: `${x}px ${y}px`
  }
})

defineExpose({ refresh, freeSpot })
</script>

<template>
  <div class="relative flex-1 min-h-96 rounded-2xl border border-default bg-elevated/10 overflow-clip">
    <div
      ref="canvas"
      data-testid="roadmap-canvas"
      class="absolute inset-0 touch-none select-none overflow-clip"
      :class="isPanning ? 'cursor-grabbing' : 'cursor-grab'"
      :style="gridStyle"
      @pointerdown="onPointerDown"
      @pointermove="onPointerMove"
      @pointerup="onPointerUp"
      @pointercancel="onPointerCancel"
      @click.capture="onClickCapture"
      @wheel.prevent="onWheel"
      @dblclick="onDoubleClick"
      @dragstart.prevent
    >
      <div
        ref="content"
        class="absolute top-0 left-0 origin-top-left"
        :style="{ transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.zoom})` }"
      >
        <div
          v-for="task in tasks"
          :key="task.id"
          :data-card="task.id"
          class="absolute top-0 left-0 rounded-xl bg-default"
          :class="dragged?.id === task.id ? 'cursor-grabbing shadow-xl ring-2 ring-primary' : 'cursor-grab'"
          :style="cardStyle(task)"
        >
          <TasksCard :task="task" :dimmed="task.status === 'done'" />
        </div>
      </div>
    </div>

    <div
      v-if="!tasks.length"
      class="absolute inset-0 flex flex-col items-center justify-center p-6 text-center pointer-events-none"
    >
      <template v-if="loading">
        <UIcon name="i-lucide-loader-circle" class="animate-spin text-2xl text-muted" />
        <p class="mt-2 text-sm text-muted">
          Chargement de la roadmap...
        </p>
      </template>
      <template v-else-if="failed">
        <UIcon name="i-lucide-circle-alert" class="text-4xl text-error" />
        <p class="mt-4 text-sm text-muted">
          La roadmap n'a pas pu être chargée.
        </p>
        <UButton
          label="Réessayer"
          color="neutral"
          variant="subtle"
          class="mt-3 pointer-events-auto"
          @click="refresh"
        />
      </template>
      <template v-else>
        <UIcon name="i-lucide-route" class="text-4xl text-muted" />
        <h3 class="mt-4 font-semibold text-highlighted">
          Aucune carte
        </h3>
        <p class="mt-1 text-sm text-muted">
          Double-cliquez n'importe où dans l'espace pour y ajouter une carte.
        </p>
      </template>
    </div>

    <div
      class="absolute bottom-3 left-3 z-10 flex items-center gap-1 rounded-lg border border-default bg-default p-1 shadow-sm"
    >
      <UButton
        icon="i-lucide-minus"
        color="neutral"
        variant="ghost"
        size="sm"
        aria-label="Dézoomer"
        :disabled="viewport.zoom <= MIN_ZOOM"
        @click="zoomBy(1 / 1.25)"
      />
      <span class="w-10 text-center text-xs text-muted tabular-nums">
        {{ Math.round(viewport.zoom * 100) }}%
      </span>
      <UButton
        icon="i-lucide-plus"
        color="neutral"
        variant="ghost"
        size="sm"
        aria-label="Zoomer"
        :disabled="viewport.zoom >= MAX_ZOOM"
        @click="zoomBy(1.25)"
      />
      <UButton
        icon="i-lucide-maximize"
        color="neutral"
        variant="ghost"
        size="sm"
        aria-label="Voir toutes les cartes"
        title="Voir toutes les cartes"
        :disabled="!tasks.length"
        @click="fitView"
      />
    </div>
  </div>
</template>
