const assert = require('node:assert/strict')
const { describe, it } = require('node:test')

const { validateOpt } = require('../nodes/lib/cron-helpers.js')
const { cleanSchedule, parseCustomPayload, validateSchedule } = require('../nodes/lib/validation.js')

const mockRed = {
    _: (key) => key
}

const mockNode = {
    topics: ['Topic 1', 'Topic 2'],
    defaultLocation: '51.5074, -0.1278',
    customPayloads: [
        { id: 'cp-on', value: { state: 'ON' } },
        { id: 'cp-off', value: { state: 'OFF' } }
    ]
}

describe('nodes/lib/validation', () => {
    it('validates daily, weekly, monthly, and yearly schedules', () => {
        assert.equal(validateSchedule(mockRed, mockNode, {
            name: 'daily-1',
            topic: 'Topic 1',
            scheduleType: 'time',
            period: 'daily',
            days: ['monday', 'friday'],
            time: '08:30',
            timespan: false,
            payloadType: true
        }).valid, true)

        assert.equal(validateSchedule(mockRed, mockNode, {
            name: 'weekly-1',
            topic: 'Topic 1',
            scheduleType: 'time',
            period: 'weekly',
            days: ['wednesday'],
            time: '09:00',
            timespan: 'time',
            endTime: '17:00',
            payloadType: 'true_false'
        }).valid, true)

        assert.equal(validateSchedule(mockRed, mockNode, {
            name: 'monthly-1',
            topic: 'Topic 1',
            scheduleType: 'time',
            period: 'monthly',
            days: [1, 15],
            time: '10:00',
            timespan: false,
            payloadType: false
        }).valid, true)

        assert.equal(validateSchedule(mockRed, mockNode, {
            name: 'yearly-str',
            topic: 'Topic 1',
            scheduleType: 'time',
            period: 'yearly',
            month: 'february',
            days: 29,
            time: '00:00',
            timespan: false,
            payloadType: true
        }).valid, true)

        assert.equal(validateSchedule(mockRed, mockNode, {
            name: 'yearly-bad-day',
            topic: 'Topic 1',
            scheduleType: 'time',
            period: 'yearly',
            month: 4,
            days: 31,
            time: '00:00',
            timespan: false,
            payloadType: true
        }).valid, false)
    })

    it('validates minutes/hourly duration, solar, cron, and custom payloads', () => {
        assert.equal(validateSchedule(mockRed, mockNode, {
            name: 'min-1',
            topic: 'Topic 1',
            scheduleType: 'time',
            period: 'minutes',
            minutesInterval: 10,
            timespan: 'duration',
            duration: 5,
            payloadType: 'custom',
            payloadValue: 'cp-on',
            endPayloadValue: 'cp-off'
        }).valid, true)

        assert.equal(validateSchedule(mockRed, mockNode, {
            name: 'solar-1',
            topic: 'Topic 1',
            scheduleType: 'solar',
            solarEvent: 'sunrise',
            offset: 10,
            timespan: false,
            solarDays: ['monday', 'tuesday'],
            payloadType: true
        }).valid, true)

        assert.equal(validateSchedule(mockRed, { ...mockNode, defaultLocation: '' }, {
            name: 'solar-noloc',
            topic: 'Topic 1',
            scheduleType: 'solar',
            solarEvent: 'sunrise',
            offset: 0,
            timespan: false,
            payloadType: true
        }).valid, false)

        assert.equal(validateSchedule(mockRed, mockNode, {
            name: 'cron-1',
            topic: 'Topic 1',
            scheduleType: 'cron',
            cronValue: '0 */10 * * * *',
            timespan: false,
            payloadType: true
        }).valid, true)

        assert.equal(validateSchedule(mockRed, mockNode, {
            name: 'cron-2',
            topic: 'Topic 1',
            scheduleType: 'cron',
            startCronExpression: '0 */10 * * * *',
            timespan: false,
            payloadType: true
        }).valid, true)
    })

    it('cleans schedules and preserves yearlyMonth/month and cronValue/startCronExpression', () => {
        const cleanedYearly = cleanSchedule(mockNode, {
            name: 'y',
            enabled: true,
            topic: 'Topic 1',
            scheduleType: 'time',
            period: 'yearly',
            yearlyMonth: 'march',
            days: 10,
            time: '07:00',
            timespan: false,
            payloadType: true
        }, () => 'id-y')
        assert.equal(cleanedYearly.month, 'march')
        assert.equal(cleanedYearly.id, 'id-y')

        const cleanedCron = cleanSchedule(mockNode, {
            name: 'c',
            enabled: true,
            topic: 'Topic 1',
            scheduleType: 'cron',
            cronValue: '0 0 12 * * *',
            timespan: false,
            payloadType: 'custom',
            payloadValue: mockNode.customPayloads[0].value
        }, () => 'id-c')
        assert.equal(cleanedCron.startCronExpression, '0 0 12 * * *')
        assert.equal(cleanedCron.payloadValue, 'cp-on')
    })

    it('matches JSON custom payloads by deep equality and extracts id from legacy objects (#66)', () => {
        // Different object reference with identical JSON content
        assert.equal(parseCustomPayload(mockNode, { state: 'ON' }), 'cp-on')
        // Legacy corrupted 3.3.7 object containing id
        assert.equal(parseCustomPayload(mockNode, { id: 'cp-off', label: 'Off', value: { state: 'OFF' }, type: 'json' }), 'cp-off')
        // Direct id pass-through
        assert.equal(parseCustomPayload(mockNode, 'cp-on'), 'cp-on')
        // Unknown payload returns null
        assert.equal(parseCustomPayload(mockNode, { state: 'UNKNOWN' }), null)
    })

    it('enforces payload presence in validateOpt for non-default payloadTypes', () => {
        assert.throws(() => validateOpt({
            id: 'opt-1',
            name: 'bad-payload',
            expressionType: 'cron',
            expression: '0 0 12 * * *',
            payloadType: 'json',
            payload: null
        }))

        assert.equal(validateOpt({
            id: 'opt-2',
            name: 'default-payload',
            expressionType: 'cron',
            expression: '0 0 12 * * *',
            payloadType: 'default',
            payload: null
        }), true)
    })

    it('validates and cleans time-to-solar timespans (#71) and every-X-days dailyInterval (#36)', () => {
        const timeToSolar = {
            name: 'MorningToSunset',
            enabled: true,
            topic: 'Topic 1',
            scheduleType: 'time',
            period: 'daily',
            days: ['monday', 'friday'],
            time: '08:00',
            timespan: 'solar',
            solarEventEnd: 'sunset',
            offsetEnd: -10,
            payloadType: 'true_false'
        }
        assert.equal(validateSchedule(mockRed, mockNode, timeToSolar).valid, true)
        const cleanedSolar = cleanSchedule(mockNode, timeToSolar, () => 'id-ts')
        assert.equal(cleanedSolar.timespan, 'solar')
        assert.equal(cleanedSolar.solarEventEnd, 'sunset')
        assert.equal(cleanedSolar.offsetEnd, -10)

        assert.equal(
            validateSchedule(mockRed, { ...mockNode, defaultLocation: '' }, timeToSolar).valid,
            false
        )
        assert.equal(
            validateSchedule(mockRed, mockNode, { ...timeToSolar, solarEventEnd: 'invalidEvent' }).valid,
            false
        )

        const everyTwoDays = {
            name: 'Every2Days',
            enabled: true,
            topic: 'Topic 1',
            scheduleType: 'time',
            period: 'daily',
            dailyInterval: 2,
            startDate: '2026-06-01',
            time: '09:30',
            timespan: false,
            payloadType: true
        }
        assert.equal(validateSchedule(mockRed, mockNode, everyTwoDays).valid, true)
        const cleanedDaily = cleanSchedule(mockNode, everyTwoDays, () => 'id-ed')
        assert.equal(cleanedDaily.dailyInterval, 2)
        assert.equal(cleanedDaily.startDate, '2026-06-01')
        assert.equal(cleanedDaily.days, undefined)

        assert.equal(validateSchedule(mockRed, mockNode, { ...everyTwoDays, dailyInterval: 0 }).valid, false)
        assert.equal(validateSchedule(mockRed, mockNode, { ...everyTwoDays, startDate: 'bad-date' }).valid, false)
    })
})
