import { Check, PencilLine, Plus, Target } from 'lucide-react'
import type { Goal, Word } from '../../domain/types'

interface Props {
  goal?: Goal
  practice?: Word
  edit: () => void
  toggle: () => void
}
export function DailyGoal({ goal, practice, edit, toggle }: Props) {
  return (
    <div className="day-goal">
      <span className="goal-icon">
        <Target size={24} />
      </span>
      <div>
        <h3>{goal ? goal.title : '이달의 목표'}</h3>
        <p>{goal ? practice?.text || goal.action : '매일 할 작은 행동 하나'}</p>
      </div>
      <div className="goal-tools">
        {goal &&
          (goal.completed ? (
            <span>
              <Check size={16} />
              이뤘어요
            </span>
          ) : (
            <button className="practice" aria-pressed={!!practice} onClick={toggle}>
              {practice && <Check size={16} aria-hidden />}했어요
            </button>
          ))}
        <button aria-label={goal ? '목표 편집' : '목표 정하기'} onClick={edit}>
          {goal ? (
            <PencilLine size={18} />
          ) : (
            <>
              <Plus size={17} />
              목표 정하기
            </>
          )}
        </button>
      </div>
    </div>
  )
}
