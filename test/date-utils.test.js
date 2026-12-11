const assert = require('node:assert/strict')
const { describe, it } = require('node:test')

const {
    formatShortDateTimeWithTZ,
    generateDateSequence,
    getLastWeekday,
    getMaxDaysInMonth,
    getNextWeekday,
    isCronCompatible,
    isCronLike,
    parseDateSequence
} = require('../nodes/lib/date-utils.js')

describe('nodes/lib/date-utils', () => {
    it('computes max days in month for strings, numbers, leap Feb, and invalid inputs', () => {
        assert.equal(getMaxDaysInMonth('january'), 31)
        assert.equal(getMaxDaysInMonth('February'), 29)
        assert.equal(getMaxDaysInMonth('april'), 30)
        assert.equal(getMaxDaysInMonth(2), 29)
        assert.equal(getMaxDaysInMonth(4), 30)
        assert.equal(getMaxDaysInMonth(12), 31)
        assert.equal(getMaxDaysInMonth(0), 0)
        assert.equal(getMaxDaysInMonth(13), 0)
        assert.equal(getMaxDaysInMonth('invalid'), 0)
        assert.equal(getMaxDaysInMonth(null), 0)
    })

    it('detects cron-compatible minute and hour intervals', () => {
        assert.equal(isCronCompatible(5, 'minute'), true)
        assert.equal(isCronCompatible(15, 'minute'), true)
        assert.equal(isCronCompatible(7, 'minute'), false)
        assert.equal(isCronCompatible(13, 'minute'), false)
        assert.equal(isCronCompatible(6, 'hour'), true)
        assert.equal(isCronCompatible(4, 'hour'), true)
        assert.equal(isCronCompatible(5, 'hour'), false)
        assert.throws(() => isCronCompatible(5, 'day'))
    })

    it('generates and parses date sequences for non-cron-compatible intervals', () => {
        const minSeq = generateDateSequence(7, 'minute', 'both', 3)
        const parsedMin = parseDateSequence(minSeq)
        assert.equal(parsedMin.isDateSequence, true)
        assert.equal(parsedMin.dates.length, 8) // 5 past + 3 future

        const hourSeq = generateDateSequence(5, 'hour', 'future', 4)
        const parsedHour = parseDateSequence(hourSeq)
        assert.equal(parsedHour.isDateSequence, true)
        assert.equal(parsedHour.dates.length, 4)
    })

    it('computes next and last weekdays and detects cron-like strings', () => {
        const wed = new Date('2026-06-10T12:00:00Z') // Wednesday (day 3)
        const nextFri = getNextWeekday(['friday'], wed)
        assert.equal(nextFri.getDay(), 5)

        const lastMon = getLastWeekday(['monday'], wed)
        assert.equal(lastMon.getDay(), 1)

        assert.equal(isCronLike('0 */5 * * * *'), true)
        assert.equal(isCronLike('0 12 * * 1-5'), true)
        assert.equal(isCronLike('2026-06-10T12:00:00Z'), false)
    })

    it('formats dates across UTC, America/New_York, and Europe/Berlin timezones', () => {
        const sample = new Date('2026-07-15T12:00:00Z')
        const utc = formatShortDateTimeWithTZ(sample, 'UTC', true, 'en')
        const ny = formatShortDateTimeWithTZ(sample, 'America/New_York', true, 'en')
        const berlin = formatShortDateTimeWithTZ(sample, 'Europe/Berlin', true, 'en')

        assert.ok(utc.includes('12:00:00'))
        assert.ok(ny.includes('08:00:00'))
        assert.ok(berlin.includes('14:00:00'))
        assert.equal(formatShortDateTimeWithTZ(null, 'UTC'), '')
    })
})
