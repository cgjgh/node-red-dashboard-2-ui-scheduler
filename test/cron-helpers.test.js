const assert = require('node:assert/strict')
const { describe, it } = require('node:test')

const cronosjs = require('cronosjs-extended')

const { DEFAULT_LOCALE_DATA } = require('../nodes/lib/constants.js')
const {
    _describeExpression,
    applyOptionDefaults,
    exportSchedule,
    getScheduleStatus,
    updateScheduleNextStatus,
    validateOpt
} = require('../nodes/lib/cron-helpers.js')

describe('nodes/lib/cron-helpers', () => {
    it('applies option defaults while preserving explicit settings', () => {
        const node = {
            defaultLocation: '51.5 -0.1',
            defaultLocationType: 'fixed',
            locale: 'de',
            timeZone: 'Europe/Berlin',
            use24HourFormat: false
        }

        const cronOpt = { name: 'c1', type: 'str', payload: 'hello' }
        applyOptionDefaults(node, cronOpt)
        assert.equal(cronOpt.expressionType, 'cron')
        assert.equal(cronOpt.expression, '0 * * * * * *')
        assert.equal(cronOpt.topic, 'c1')
        assert.equal(cronOpt.payloadType, 'str')
        assert.equal(cronOpt.type, undefined)
        assert.equal(cronOpt.timezone, 'Europe/Berlin')
        assert.equal(cronOpt.timeFormat, false)

        const sunriseOpt = { name: 's1', expressionType: 'sunrise', topic: 'sun' }
        applyOptionDefaults(node, sunriseOpt)
        assert.equal(sunriseOpt.expressionType, 'solar')
        assert.equal(sunriseOpt.solarEvents, 'sunrise')
        assert.equal(sunriseOpt.solarType, 'selected')
        assert.equal(sunriseOpt.location, '51.5 -0.1')
        assert.equal(sunriseOpt.locationType, 'fixed')

        const futureDate = new Date(Date.now() + 60000).toISOString()
        const dateOpt = { name: 'd1', expression: futureDate }
        applyOptionDefaults(node, dateOpt)
        assert.equal(dateOpt.expressionType, 'dates')
    })

    it('validates cron, solar, and date options and throws on invalid configs', () => {
        assert.equal(validateOpt({
            id: '1',
            name: 'valid-cron',
            expressionType: 'cron',
            expression: '0 30 9 * * *',
            payloadType: 'default'
        }), true)

        assert.equal(validateOpt({
            id: '2',
            name: 'valid-solar',
            expressionType: 'solar',
            location: '51.5 -0.1',
            solarType: 'selected',
            solarEvents: 'sunrise,sunset',
            payloadType: 'bool',
            payload: ''
        }), true)

        assert.throws(() => validateOpt(undefined), /undefined/)
        assert.throws(() => validateOpt({ name: 'no-id' }), /id property missing/)
        assert.throws(() => validateOpt({
            id: '3',
            name: 'bad-cron',
            expressionType: 'cron',
            expression: 'invalid cron',
            payloadType: 'default'
        }), /must be either a cron expression/)
        assert.throws(() => validateOpt({
            id: '4',
            name: 'bad-solar-type',
            expressionType: 'solar',
            location: '51.5 -0.1',
            solarType: 'invalid',
            payloadType: 'default'
        }), /solarType property invalid/)
        assert.throws(() => validateOpt({
            id: '5',
            name: 'bad-solar-event',
            expressionType: 'solar',
            location: '51.5 -0.1',
            solarType: 'selected',
            solarEvents: 'sunrise,eclipse',
            payloadType: 'default'
        }), /solarEvents entry 'eclipse' is invalid/)
        assert.throws(() => validateOpt({
            id: '6',
            name: 'bad-payload-type',
            expressionType: 'cron',
            expression: '0 * * * * *',
            payloadType: 'bogus',
            payload: 'x'
        }), /type property 'bogus' is not valid/)
    })

    it('describes cron, solar, date-sequence, and invalid expressions', () => {
        const refDate = new Date('2026-06-15T10:00:00.000Z')
        const cronDesc = _describeExpression('0 30 12 * * *', 'cron', 'UTC', 0, null, null, refDate, { localeData: DEFAULT_LOCALE_DATA }, true, 'en')
        assert.equal(cronDesc.valid, true)
        assert.ok(cronDesc.description.includes('12:30'))
        assert.equal(cronDesc.nextDates.length, 5)
        assert.ok(cronDesc.prettyNext.startsWith('in '))

        const solarDesc = _describeExpression('51.5074 -0.1278', 'solar', 'UTC', 10, 'selected', 'sunrise,sunset', refDate, {
            locationType: 'fixed',
            includeSolarStateOffset: true,
            localeData: DEFAULT_LOCALE_DATA
        }, true, 'en')
        assert.equal(solarDesc.valid, true)
        assert.equal(solarDesc.description, 'Sunrise, Sunset')
        assert.ok(Array.isArray(solarDesc.eventTimes))
        assert.ok(solarDesc.eventTimes.length > 0)

        const future1 = new Date(Date.now() + 120000).toISOString()
        const future2 = new Date(Date.now() + 240000).toISOString()
        const datesDesc = _describeExpression(`${future1},${future2}`, 'dates', 'UTC', 0, null, null, null, { localeData: DEFAULT_LOCALE_DATA }, true, 'en')
        assert.equal(datesDesc.valid, true)
        assert.ok(datesDesc.description.includes('2 Date Sequences'))
        assert.equal(datesDesc.nextDates.length, 2)

        const invalidDesc = _describeExpression('not valid', 'cron', 'UTC')
        assert.equal(invalidDesc.valid, false)
        assert.equal(invalidDesc.description, 'Invalid expression')
    })

    it('exports clean schedule config without runtime task objects', () => {
        const exported = exportSchedule({
            id: 'sched-1',
            name: 'Morning',
            topic: 'light',
            enabled: true,
            scheduleType: 'cron',
            startCronExpression: '0 0 8 * * *',
            payloadType: 'true',
            payloadValue: true,
            primaryTask: { task: { id: 'live-task' } },
            undefinedField: undefined,
            description: 'transient'
        })

        assert.deepEqual(exported, {
            id: 'sched-1',
            name: 'Morning',
            topic: 'light',
            enabled: true,
            scheduleType: 'cron',
            startCronExpression: '0 0 8 * * *',
            payloadType: 'true',
            payloadValue: true
        })
        assert.equal(exported.primaryTask, undefined)
        assert.equal(exported.description, undefined)
    })

    it('updates schedule status and calculates duration for live enabled vs disabled schedules', () => {
        const node = {
            locale: 'en',
            timeZone: 'UTC',
            use24HourFormat: true,
            defaultLocationType: 'fixed',
            localeData: DEFAULT_LOCALE_DATA
        }

        const primaryExpr = cronosjs.CronosExpression.parse('0 0 9 * * *', { timezone: 'UTC' })
        const endExpr = cronosjs.CronosExpression.parse('0 30 9 * * *', { timezone: 'UTC' })
        const primaryTask = new cronosjs.CronosTask(primaryExpr)
        const endTask = new cronosjs.CronosTask(endExpr)

        primaryTask.node_expressionType = 'cron'
        primaryTask.node_expression = '0 0 9 * * *'
        primaryTask.node_count = 0
        primaryTask.node_limit = 0
        primaryTask.isDynamic = true

        endTask.node_expressionType = 'cron'
        endTask.node_expression = '0 30 9 * * *'
        endTask.node_count = 0
        endTask.node_limit = 0
        endTask.isDynamic = true

        try {
            primaryTask.start()
            endTask.start()

            const schedule = {
                id: 'sched-status',
                name: 'Workday',
                enabled: true,
                description: 'At 09:00',
                active: false,
                currentStartTime: null,
                primaryTask: { task: primaryTask },
                endTask: { task: endTask }
            }

            const status = getScheduleStatus(node, schedule, true)
            assert.equal(status.enabled, true)
            assert.equal(status.calculatedDuration, 30 * 60 * 1000)
            assert.ok(status.primaryTask.nextDate)
            assert.ok(status.endTask.nextDate)

            updateScheduleNextStatus(node, schedule, true)
            assert.equal(schedule.calculatedDuration, 30 * 60 * 1000)
            assert.ok(schedule.primaryTask.nextDate)

            schedule.enabled = false
            const disabledStatus = getScheduleStatus(node, schedule, false)
            assert.equal(disabledStatus.enabled, false)
            assert.equal(disabledStatus.calculatedDuration, null)
            assert.equal(disabledStatus.primaryTask.nextDescription, 'Never')

            const noTzNode = { locale: 'en', use24HourFormat: true, defaultLocationType: 'fixed', localeData: DEFAULT_LOCALE_DATA }
            const resolvedTz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
            assert.equal(getScheduleStatus(noTzNode, schedule, false).timeZone, resolvedTz)
        } finally {
            primaryTask.stop()
            endTask.stop()
        }
    })
})
