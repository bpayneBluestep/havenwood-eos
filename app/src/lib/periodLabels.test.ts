import {it,expect} from 'vitest'
import {weekEndingLabel,weekSundayLabel} from './periodLabels'
it('labels the Sunday before each ISO week without shifting stored periods',()=>{
 expect(weekSundayLabel('2026-W47')).toBe('Nov 15')
 expect(weekSundayLabel('2026-W01')).toBe('Dec 28')
 expect(weekSundayLabel('2026-W53')).toBe('Dec 27')
 expect(weekSundayLabel('2025-W53')).toBe('')
 expect(weekSundayLabel('2026-11')).toBe('')
})

it('labels consecutive TenK Scorecard weeks across the 2026 year boundary', () => {
 expect(['2026-W51','2026-W52','2027-W01'].map(key => weekEndingLabel(key))).toEqual(['Dec 20','Dec 27','Jan 3'])
 expect(weekEndingLabel('2026-W53')).toBe('')
})

it('uses the team week-ending day, including a valid fifty-third week', () => {
 expect(weekEndingLabel('2026-W53',4)).toBe('Dec 31')
 expect(weekEndingLabel('2027-W01',4)).toBe('Jan 7')
 expect(weekEndingLabel('2026-12')).toBe('')
})
