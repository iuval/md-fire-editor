import { describe, expect, it } from 'vitest'
import { noteStamp } from '../src/lib/notes'

describe('noteStamp', () => {
  it('reads the version and a local ISO date off the note', () => {
    // 2026-11-28T09:30 local, as the seconds a Firestore timestamp carries.
    const at = new Date(2026, 10, 28, 9, 30, 0)
    expect(noteStamp({ version: 12, updatedAt: { seconds: Math.floor(at.getTime() / 1000) } })).toEqual({
      version: 12,
      date: '2026-11-28',
    })
  })

  it('pads a single-digit month and day', () => {
    const at = new Date(2027, 0, 5, 12, 0, 0)
    expect(noteStamp({ version: 1, updatedAt: { seconds: Math.floor(at.getTime() / 1000) } }).date).toBe(
      '2027-01-05',
    )
  })

  it('has no date for a note that was never written', () => {
    // A draft created and abandoned before its first save: the margin prints
    // the version and nothing else, rather than 1970.
    expect(noteStamp({ version: 6, updatedAt: null })).toEqual({ version: 6, date: null })
  })
})
