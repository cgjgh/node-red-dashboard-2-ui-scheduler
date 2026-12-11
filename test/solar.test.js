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

    it('does not skip a day across DST fall-back in Australia/Sydney (#69)', () => {
        const lat = -33.3469247415464
        const lng = 151.3754841685295

        // Apr 5, 2026 12:18 PM AEST (GMT+10) = 2026-04-05T02:18:00Z
        const refDate = new Date('2026-04-05T02:18:00.000Z')
        const nightRes = getSolarTimes(lat, lng, 0, 'nightStart', refDate, 1, null, 'Australia/Sydney', true, 'en')
        assert.equal(nightRes.nextEvent, 'nightStart')
        assert.equal(nightRes.nextEventTimeOffset.toISOString().slice(0, 10), '2026-04-05')
        assert.ok(nightRes.eventTimes[0].localTimeOffset.includes('Apr 05, 2026'))

        // After nightStart on Apr 4 (2026-04-04T09:12Z), next sunriseEnd+30 is Apr 5 morning (2026-04-04T20:42Z)
        const afterNightApr4 = new Date('2026-04-04T09:12:00.000Z')
        const sunriseRes = getSolarTimes(lat, lng, 0, 'sunriseEnd', afterNightApr4, 30, null, 'Australia/Sydney', true, 'en')
        assert.equal(sunriseRes.nextEvent, 'sunriseEnd')
        assert.ok(sunriseRes.eventTimes[0].localTimeOffset.includes('Apr 05, 2026'))

        // Weekday filtering uses target timezone rather than UTC day
        // 2026-04-05T20:13Z is Monday Apr 6 06:13 AM in Australia/Sydney (still Sunday in UTC)
        const monMorningRes = getSolarTimes(lat, lng, 0, 'sunriseEnd', refDate, 0, ['monday'], 'Australia/Sydney', true, 'en')
        assert.ok(monMorningRes.eventTimes[0].localTimeOffset.includes('Apr 06, 2026'))
    })
})
