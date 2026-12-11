const assert = require('node:assert/strict')
const { describe, it } = require('node:test')

async function loadHelpers () {
    return import('../ui/utils/schedule-helpers.mjs')
}

describe('ui/utils/schedule-helpers', () => {
    it('formats 24h and 12h time strings accurately', async () => {
        const { formatTime } = await loadHelpers()

        assert.equal(formatTime('', true), '')
        assert.equal(formatTime('00:00', true), '00:00')
        assert.equal(formatTime('15:30', true), '15:30')
        assert.equal(formatTime('00:00', false), '12:00 AM')
        assert.equal(formatTime('12:00', false), '12:00 PM')
        assert.equal(formatTime('15:30', false), '3:30 PM')
    })

    it('computes end time 5 minutes after start with midnight wrap', async () => {
        const { computeEndTimeFromStart } = await loadHelpers()

        assert.equal(computeEndTimeFromStart('09:00', 'time'), '09:05')
        assert.equal(computeEndTimeFromStart('23:58', 'time'), '00:03')
        assert.equal(computeEndTimeFromStart('09:00', false), null)
    })

    it('sorts weekdays immutably, computes month days, number arrays, and payload titles', async () => {
        const {
            generateNumberArray,
            getCustomPayloadTitle,
            getMaxDaysInMonth,
            sortDaysOfWeek
        } = await loadHelpers()

        const original = ['friday', 'monday', 'sunday']
        assert.deepEqual(sortDaysOfWeek(original), ['sunday', 'monday', 'friday'])
        assert.deepEqual(original, ['friday', 'monday', 'sunday'])

        assert.equal(getMaxDaysInMonth('february'), 29)
        assert.equal(getMaxDaysInMonth('april'), 30)
        assert.equal(getMaxDaysInMonth('unknown'), 0)

        assert.deepEqual(generateNumberArray(1, 4), [1, 2, 3, 4])
        assert.deepEqual(generateNumberArray(5, 2), [])

        assert.equal(getCustomPayloadTitle(null), '')
        assert.equal(getCustomPayloadTitle({ label: '', value: 0 }), 0)
        assert.equal(
            getCustomPayloadTitle({ label: 'a'.repeat(40) }),
            'a'.repeat(30) + '...'
        )
    })

    it('populates form state from daily, monthly, yearly, solar, and cron schedules', async () => {
        const { createDefaultFormState, populateFormFromSchedule } = await loadHelpers()
        const customPayloads = [
            { id: 'cp-1', value: 'ON' },
            { id: 'cp-2', value: 'OFF' }
        ]

        const base = createDefaultFormState({
            props: { topics: ['Topic 1'] },
            schedules: []
        })

        const yearly = populateFormFromSchedule(base, {
            id: 'y1',
            name: 'Yearly',
            topic: 'Topic 1',
            scheduleType: 'time',
            period: 'yearly',
            month: 'march',
            days: [15],
            time: '08:00',
            timespan: false,
            payloadType: true,
            payloadValue: true
        }, customPayloads)
        assert.equal(yearly.yearlyMonth, 'march')
        assert.equal(yearly.yearlyDay, 15)

        const monthly = populateFormFromSchedule(base, {
            id: 'm1',
            name: 'Monthly',
            topic: 'Topic 1',
            scheduleType: 'time',
            period: 'monthly',
            days: ['1', 'Last'],
            time: '09:00',
            timespan: false,
            payloadType: true,
            payloadValue: true
        }, customPayloads)
        assert.deepEqual(monthly.monthlyDays, [1, 'Last'])

        const solar = populateFormFromSchedule(base, {
            id: 's1',
            name: 'Solar',
            topic: 'Topic 1',
            scheduleType: 'solar',
            solarEvent: 'sunrise',
            offset: 10,
            timespan: 'solar',
            solarEventEnd: 'sunset',
            offsetEnd: -5,
            solarDays: ['monday', 'friday'],
            payloadType: 'custom',
            payloadValue: 'cp-1',
            endPayloadValue: 'cp-2'
        }, customPayloads)
        assert.equal(solar.solarEventEnd, 'sunset')
        assert.equal(solar.offsetEnd, -5)
        assert.deepEqual(solar.solarShowMore, ['moreOptions'])
        assert.deepEqual(solar.customPayloadStart, customPayloads[0])
        assert.deepEqual(solar.customPayloadEnd, customPayloads[1])

        const cron = populateFormFromSchedule(base, {
            id: 'c1',
            name: 'Cron',
            topic: 'Topic 1',
            scheduleType: 'cron',
            startCronExpression: '0 */15 * * * *',
            timespan: false,
            payloadType: true,
            payloadValue: true
        }, customPayloads)
        assert.equal(cron.cronValue, '0 */15 * * * *')
    })

    it('validates schedule forms and builds clean submission payloads', async () => {
        const {
            buildSchedulePayload,
            createDefaultFormState,
            validateScheduleForm
        } = await loadHelpers()
        const t = (key) => key
        const existing = [{ name: 'Existing' }]

        const form = createDefaultFormState({
            props: { topics: ['Topic 1'], defaultLocation: '51.5, -0.1' },
            schedules: existing
        })

        assert.equal(validateScheduleForm({ form, props: { defaultLocation: '51.5, -0.1' }, schedules: existing, t }).alert, false)

        const dupResult = validateScheduleForm({
            form: { ...form, name: 'existing' },
            props: {},
            schedules: existing,
            t
        })
        assert.equal(dupResult.alert, true)
        assert.equal(dupResult.message, 'scheduleNameUnique')

        const noLocResult = validateScheduleForm({
            form: { ...form, scheduleType: 'solar' },
            props: { defaultLocation: '' },
            schedules: existing,
            t
        })
        assert.equal(noLocResult.alert, true)
        assert.equal(noLocResult.message, 'solarLocationRequired')

        const missingCustomEnd = validateScheduleForm({
            form: {
                ...form,
                timespan: 'time',
                payloadType: 'custom',
                customPayloadStart: { id: 'cp-1' },
                customPayloadEnd: null
            },
            props: {},
            schedules: [],
            t
        })
        assert.equal(missingCustomEnd.alert, true)
        assert.equal(missingCustomEnd.message, 'customOutputRequired')

        const built = buildSchedulePayload({
            ...form,
            timespan: 'time',
            endTime: '00:05',
            payloadType: 'custom',
            customPayloadStart: { id: 'cp-1' },
            customPayloadEnd: { id: 'cp-2' }
        })
        assert.equal(built.timespan, 'time')
        assert.equal(built.endTime, '00:05')
        assert.equal(built.payloadValue, 'cp-1')
        assert.equal(built.endPayloadValue, 'cp-2')
    })

    it('updates time picker hour in both 24h and 12h modes (#5)', async () => {
        const { updateTimeHour } = await loadHelpers()

        assert.equal(updateTimeHour('10:00', 11, true), '11:00')
        assert.equal(updateTimeHour('23:45', 0, true), '00:45')
        assert.equal(updateTimeHour('', 9, true), '09:00')

        // 12h mode preserves AM/PM
        assert.equal(updateTimeHour('10:15', 11, false), '11:15')
        assert.equal(updateTimeHour('10:15', 12, false), '00:15')
        assert.equal(updateTimeHour('14:30', 3, false), '15:30')
        assert.equal(updateTimeHour('14:30', 12, false), '12:30')
    })

    it('matches JSON and legacy-object custom payloads when populating form (#66)', async () => {
        const { createDefaultFormState, populateFormFromSchedule } = await loadHelpers()
        const customPayloads = [
            { id: 'cp-json', label: 'JSON', value: { body: 'ON', device: 'A1' }, type: 'json' },
            { id: 'cp-end', label: 'End', value: { body: 'OFF', device: 'A1' }, type: 'json' }
        ]
        const base = createDefaultFormState({ props: { topics: ['Topic 1'] } })

        const populated = populateFormFromSchedule(base, {
            id: 's1',
            name: 'S1',
            topic: 'Topic 1',
            scheduleType: 'time',
            period: 'daily',
            days: ['monday'],
            time: '09:00',
            endTime: '10:00',
            timespan: 'time',
            payloadType: 'custom',
            payloadValue: { id: 'cp-json', label: 'JSON', value: { body: 'ON', device: 'A1' }, type: 'json' },
            endPayloadValue: { body: 'OFF', device: 'A1' }
        }, customPayloads)

        assert.deepEqual(populated.customPayloadStart, customPayloads[0])
        assert.deepEqual(populated.customPayloadEnd, customPayloads[1])
    })

    it('computes progress value and color cleanly', async () => {
        const { calculateProgressColor, calculateProgressValue } = await loadHelpers()

        const item = {
            currentStartTime: '2026-06-01T10:00:00Z',
            endTask: { nextDate: '2026-06-01T11:00:00Z' }
        }
        const midpoint = new Date('2026-06-01T10:30:00Z').getTime()
        assert.equal(calculateProgressValue(item, midpoint), 50)
        assert.match(calculateProgressColor(item, midpoint), /^rgb\(\d+,\d+,\d+\)$/)
        assert.equal(calculateProgressValue({}, midpoint), 0)
    })
})
