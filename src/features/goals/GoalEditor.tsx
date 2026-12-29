import { useState } from 'react'
import { Check, RotateCcw } from 'lucide-react'
import { normalizeWord, removeGoal, setGoal, setGoalStatus } from '../../domain/diary'
import { TEXT_LIMIT } from '../../domain/limits'
import type { ViewProps } from '../../domain/types'
import './goals.css'

type Props = Pick<ViewProps, 'data' | 'update'> & { month: string; close: () => void }

const prompts = [
  ['value', '소중하게 여기는 단어'],
  ['title', '이번 달에 이루고 싶은 일'],
  ['action', '언제 무엇을 할지'],
] as const

export default function GoalEditor({ data, month, update, close }: Props) {
  const goal = data.goals[month]
  const [confirm, setConfirm] = useState(false)
  const [fields, setFields] = useState({
    value: goal?.value ?? '',
    title: goal?.title ?? '',
    action: goal?.action ?? '',
  })
  const valid = Object.values(fields).every((text) => {
    const length = normalizeWord(text).length
    return length > 0 && length <= TEXT_LIMIT
  })

  function save(toggleStatus: boolean) {
    if (!valid) return
    update((current) => {
      const edited = setGoal(current, month, fields)
      return toggleStatus ? setGoalStatus(edited, month, !goal?.completed) : edited
    })
    close()
  }

  if (confirm)
    return (
      <div className="goal-editor">
        <p>목표와 실천 연결을 지울까요? 일기 내용은 그대로 남아요.</p>
        <div className="goal-controls">
          <button onClick={() => setConfirm(false)}>취소</button>
          <button
            onClick={() => {
              update((current) => removeGoal(current, month))
              close()
            }}
          >
            목표 삭제
          </button>
        </div>
      </div>
    )
  return (
    <form
      className="goal-editor"
      onSubmit={(event) => {
        event.preventDefault()
        save(false)
      }}
    >
      {prompts.map(([field, label]) => (
        <label key={field}>
          {label}
          <input
            value={fields[field]}
            required
            maxLength={TEXT_LIMIT}
            onChange={(event) => setFields({ ...fields, [field]: event.target.value })}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && event.nativeEvent.isComposing) event.preventDefault()
            }}
          />
        </label>
      ))}
      <div className="goal-controls">
        {goal && (
          <button type="button" disabled={!valid} onClick={() => save(true)}>
            {goal.completed ? (
              <>
                <RotateCcw size={16} aria-hidden /> 다시 시작하기
              </>
            ) : (
              <>
                <Check size={17} aria-hidden /> 이뤘어요
              </>
            )}
          </button>
        )}
        <button className="goal-save" type="submit" disabled={!valid}>
          {goal ? '수정하기' : '목표 정하기'}
        </button>
      </div>
      {goal && (
        <button type="button" onClick={() => setConfirm(true)}>
          목표 지우기
        </button>
      )}
    </form>
  )
}
