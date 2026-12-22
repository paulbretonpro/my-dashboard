import type { TaskListResponse, TaskWithPage } from '~~/shared/types'

export type BoardPosition = { x: number, y: number }
export type BoardTask = TaskWithPage & BoardPosition

/** Width of a card on the canvas, and the room kept between two cards placed automatically. */
export const BOARD_CARD_WIDTH = 288
const SLOT_WIDTH = 320
const SLOT_HEIGHT = 240
const SLOTS_PER_ROW = 4

const PER_PAGE = 100

/** Cards without a saved position are lined up below the others. */
const withPositions = (tasks: TaskWithPage[]): BoardTask[] => {
  const placedY = tasks.flatMap(task => (task.positionY === null ? [] : [task.positionY]))
  const top = placedY.length ? Math.max(...placedY) + SLOT_HEIGHT : 0
  let slot = 0

  return tasks.map((task) => {
    if (task.positionX !== null && task.positionY !== null) {
      return { ...task, x: task.positionX, y: task.positionY }
    }
    const x = (slot % SLOTS_PER_ROW) * SLOT_WIDTH
    const y = top + Math.floor(slot / SLOTS_PER_ROW) * SLOT_HEIGHT
    slot++
    return { ...task, x, y }
  })
}

/** Every card of the roadmap canvas, with its position. */
export default function useTaskBoard() {
  const toast = useToast()

  const tasks = ref<BoardTask[]>([])
  const loading = ref(true)
  const failed = ref(false)

  const refresh = async () => {
    loading.value = true
    try {
      const all: TaskWithPage[] = []
      let total = 0
      let page = 1
      do {
        const response = await $fetch<TaskListResponse>('/api/tasks', {
          query: { page, perPage: PER_PAGE }
        })
        if (!response.data.length) break
        all.push(...response.data)
        total = response.total
        page++
      } while (all.length < total)

      tasks.value = withPositions(all)
      failed.value = false
    } catch {
      failed.value = true
      toast.add({
        title: 'Erreur',
        description: 'Impossible de charger la roadmap, réessaie plus tard.',
        color: 'error'
      })
    } finally {
      loading.value = false
    }
  }

  // Saves run one after the other, so that the last move of a card is the one that is kept
  let saves: Promise<unknown> = Promise.resolve()

  const moveTask = (id: number, position: BoardPosition) => {
    const task = tasks.value.find(item => item.id === id)
    if (!task) return

    const previous = { x: task.x, y: task.y }
    Object.assign(task, position)

    saves = saves.then(async () => {
      try {
        await $fetch(`/api/tasks/${id}`, {
          method: 'PUT',
          body: { positionX: position.x, positionY: position.y }
        })
      } catch {
        // Put the card back, unless it was moved again in the meantime
        const current = tasks.value.find(item => item.id === id)
        if (current && current.x === position.x && current.y === position.y) {
          Object.assign(current, previous)
        }
        toast.add({
          title: 'Erreur',
          description: 'Impossible de déplacer la carte.',
          color: 'error'
        })
      }
    })
  }

  onMounted(refresh)

  return { tasks, loading, failed, refresh, moveTask }
}
