import {expect, it} from 'vitest'
import {fmtValue} from './ui'

it('preserves score precision and units when switching formats', () => {
  for (const value of [0, -0, -1845.8, 0.345678912345, 123456789.125]) {
    const numeric = value.toLocaleString('en-US', {maximumFractionDigits:10})
    expect(fmtValue(value, 'currency')).toBe(value.toLocaleString('en-US', {
      style:'currency', currency:'USD', maximumFractionDigits:2,
    }))
    expect(fmtValue(value, 'percent')).toBe(numeric + '%')
    expect(fmtValue(value)).toBe(numeric)
    expect(fmtValue(value, 'yesno')).toBe(value ? 'Yes' : 'No')
  }
  expect(fmtValue(null, 'currency')).toBe('')
  expect(fmtValue(undefined, 'percent')).toBe('')
})
