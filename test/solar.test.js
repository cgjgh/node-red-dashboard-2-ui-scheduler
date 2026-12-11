const assert = require('node:assert/strict')
const { describe, it } = require('node:test')

const { getSolarTimes, parseSolarTimes } = require('../nodes/lib/solar.js')

describe('nodes/lib/solar', () => {
    it('calculates solar events with offsets, weekday filters, and timezone formatting', () => {
        const refDate = new Date('2026-06-21T00:00:00Z')
        const res = getSolarTimes(
            51.5074,
            -0.1278,
            0,
            'sunrise,sunset',
            refDate,
            15,
            ['sunday', 'wednesday'],
            'Europe/London',
            true,
            'en'
        )

        assert.ok(['sunrise', 'sunset'].includes(res.nextEvent))
        assert.ok(res.nextEventTime instanceof Date)
        assert.ok(res.nextEventTimeOffset instanceof Date)
        assert.equal(res.nextEventTimeOffset.getTime() - res.nextEventTime.getTime(), 15 * 60 * 1000)
        assert.ok(Array.isArray(res.eventTimes) && res.eventTimes.length > 0)
        assert.ok(typeof res.eventTimes[0].localTimeOffset === 'string')

        const negRes = getSolarTimes(51.5074, -0.1278, 0, 'sunrise,sunset', refDate, -15, null, 'UTC', true, 'en')
        assert.equal(negRes.nextEventTimeOffset.getTime() - negRes.nextEventTime.getTime(), -15 * 60 * 1000)
    })

    it('parses solar times into a CronosTask-backed date sequence', () => {
        const result = parseSolarTimes({
            location: '51.5074, -0.1278',
            solarType: 'selected',
            solarEvents: 'sunrise,sunset',
            offset: 0,
            timezone: 'UTC',
            timeFormat: true,
            locale: 'en'
        })

        assert.equal(result.isDateSequence, true)
        assert.ok(result.task)
        assert.ok(result.solarEventTimes)
        assert.ok(result.dates.length > 0)
    })
})
