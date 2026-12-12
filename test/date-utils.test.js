const assert = require('node:assert/strict')
const { describe, it } = require('node:test')

const {
    formatShortDateTimeWithTZ,
    generateDateSequence,
    generateDayIntervalSequence,
    getLastWeekday,
    getMaxDaysInMonth,
    getNextTimeOccurrence,
    getNextWeekday,
    isCronCompatible,
    isCronLike,
    parseDateSequence,
    setTimeForTZ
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

    it('advances 00:00->00:00 by a full calendar day across DST and uses target timezone date in setTimeForTZ (#51, #69)', () => {
        // Australia/Sydney fall-back: Apr 5 2026 00:00 AEDT (+11) -> Apr 6 2026 00:00 AEST (+10) = 25 hours
        const sydneyStart = new Date('2026-04-04T13:00:00.000Z') // Apr 5 00:00 AEDT
        const sydneyEnd = getNextTimeOccurrence({ timeZone: 'Australia/Sydney' }, sydneyStart, '00:00')
        assert.equal(sydneyEnd.getTime() - sydneyStart.getTime(), 25 * 60 * 60 * 1000)

        // America/Chicago spring-forward: Mar 8 2026 00:00 CST (-06) -> Mar 9 2026 00:00 CDT (-05) = 23 hours
        const chicagoStart = new Date('2026-03-08T06:00:00.000Z') // Mar 8 00:00 CST
        const chicagoEnd = getNextTimeOccurrence({ timeZone: 'America/Chicago' }, chicagoStart, '00:00')
        assert.equal(chicagoEnd.getTime() - chicagoStart.getTime(), 23 * 60 * 60 * 1000)

        // 2026-06-15T01:00:00Z is Jun 15 in UTC/Sydney, Jun 14 in America/New_York
        const tzAdjusted = setTimeForTZ(new Date('2026-06-15T01:00:00.000Z'), 'America/New_York', [12, 0, 0])
        assert.equal(tzAdjusted.getFullYear(), 2026)
        assert.equal(tzAdjusted.getMonth(), 5)
        assert.equal(tzAdjusted.getDate(), 14)
    })

    it('generates every-X-days sequences preserving wall-clock time across DST (#36)', () => {
        // America/Chicago spring forward is Mar 8 2026 02:00 CST -> 03:00 CDT
        const now = new Date('2026-03-07T12:00:00.000Z') // Mar 7 06:00 CST
        const csv = generateDayIntervalSequence(2, '08:00', 'America/Chicago', '2026-03-07', 1, 3, now)
        const parsed = parseDateSequence(csv)
        assert.equal(parsed.isDateSequence, true)
        assert.equal(parsed.dates.length, 4)

        // Check future occurrences: Mar 7 08:00 CST (14:00Z), Mar 9 08:00 CDT (13:00Z), Mar 11 08:00 CDT (13:00Z)
        const futureDates = parsed.dates.slice(1)
        assert.equal(futureDates[0].toISOString(), '2026-03-07T14:00:00.000Z')
        assert.equal(futureDates[1].toISOString(), '2026-03-09T13:00:00.000Z')
        assert.equal(futureDates[2].toISOString(), '2026-03-11T13:00:00.000Z')
        assert.throws(() => generateDayIntervalSequence(0, '08:00', 'UTC'))
    })
})
