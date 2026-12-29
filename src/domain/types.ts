export const bulletKinds = [
  'task',
  'event',
  'done',
  'migrated',
  'idea',
  'cancelled',
  'scheduled',
  'oracle',
] as const

export const topics = ['종합', '직장', '사업', '재물', '연애', '인간관계', '학업', '건강'] as const
export interface Reading {
  question: string
  topic: (typeof topics)[number]
  // Three-coin sums, bottom line first.
  lines: number[]
  note?: string
}

export interface Word {
  id: string
  text: string
  bullet?: (typeof bulletKinds)[number]
  important?: boolean
  inspired?: boolean
  moves?: number
  planMonth?: string
  scheduledFor?: string
  reading?: Reading
}

export interface Habit {
  id: string
  text: string
  days: string[]
}

export interface MonthBook {
  month: string
  plans: Word[]
  habits: Habit[]
  reflections: Record<string, string>
}

export interface Entry {
  date: string
  words: Word[]
  pinnedId?: string
  goalLink?: { goalId: string; wordId: string }
  updatedAt: number
}

export interface Goal {
  id: string
  month: string
  value: string
  title: string
  action: string
  completed: boolean
  updatedAt: number
}

export type WritingSound = 'pencil' | 'fountain' | 'off'

export interface DiaryData {
  version: 1
  entries: Record<string, Entry>
  books: Record<string, MonthBook>
  goals: Record<string, Goal>
  settings: { writingSound?: WritingSound; theme: 'light' | 'dark' | 'system' }
}

export type View = 'day' | 'week' | 'month' | 'years' | 'future'
export type Change = (data: DiaryData) => DiaryData

export interface ViewProps {
  date: string
  today: string
  data: DiaryData
  update: (change: Change) => void
  navigate: (date: string, view: View) => void
  editGoal: (month: string) => void
}
