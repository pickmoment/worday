import { describe, expect, it } from 'vitest'
import { fiveYears, isDateKey } from './dates'

describe('fiveYears', () => {
  it('ends on the selected day and spans a century boundary', () => {
    expect(fiveYears('2001-01-05')).toEqual([
      '1997-01-05',
      '1998-01-05',
      '1999-01-05',
      '2000-01-05',
      '2001-01-05',
    ])
  })

  it('retains Feb 29 placeholders without shifting a missing day to March', () => {
    const days = fiveYears('2024-02-29')
    expect(days).toEqual(['2020-02-29', '2021-02-29', '2022-02-29', '2023-02-29', '2024-02-29'])
    expect(days.filter(isDateKey)).toEqual(['2020-02-29', '2024-02-29'])
    expect(fiveYears('1904-02-29').filter(isDateKey)).toEqual(['1904-02-29'])
  })

  it('respects the earliest navigable year', () => {
    expect(fiveYears('0002-12-31')).toEqual(['0001-12-31', '0002-12-31'])
  })
})
