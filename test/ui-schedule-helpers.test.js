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
        const { calculateProgressColor, calculateProgressValue, formatRemainingTime } = await loadHelpers()

        const item = {
            currentStartTime: '2026-06-01T10:00:00Z',
            endTask: { nextDate: '2026-06-01T11:00:00Z' }
        }
        const midpoint = new Date('2026-06-01T10:30:00Z').getTime()
        assert.equal(calculateProgressValue(item, midpoint), 50)
        assert.match(calculateProgressColor(item, midpoint), /^rgb\(\d+,\d+,\d+\)$/)
        assert.equal(calculateProgressValue({}, midpoint), 0)

        assert.equal(formatRemainingTime('2026-06-01T10:00:45Z', new Date('2026-06-01T10:00:00Z').getTime()), '45s')
        assert.equal(formatRemainingTime('2026-06-01T10:14:00Z', new Date('2026-06-01T10:00:00Z').getTime()), '14m')
        assert.equal(formatRemainingTime('2026-06-01T12:10:00Z', new Date('2026-06-01T10:00:00Z').getTime()), '2h 10m')
        assert.equal(formatRemainingTime('2026-06-01T12:00:00Z', new Date('2026-06-01T10:00:00Z').getTime()), '2h')
        assert.equal(formatRemainingTime('2026-06-01T09:59:00Z', new Date('2026-06-01T10:00:00Z').getTime()), '')
        assert.equal(formatRemainingTime('', midpoint), '')
    })

    it('handles tri-state uiOptionTimespan modes and defaults (#32)', async () => {
        const {
            createDefaultFormState,
            getDefaultTimespanForType,
            getTimespanMode,
            validateScheduleForm
        } = await loadHelpers()
        const t = (key) => key

        assert.equal(getTimespanMode(undefined), 'optional')
        assert.equal(getTimespanMode({ uiOptionTimespan: true }), 'optional')
        assert.equal(getTimespanMode({ uiOptionTimespan: 'optional' }), 'optional')
        assert.equal(getTimespanMode({ uiOptionTimespan: false }), 'disabled')
        assert.equal(getTimespanMode({ uiOptionTimespan: 'disabled' }), 'disabled')
        assert.equal(getTimespanMode({ uiOptionTimespan: 'required' }), 'required')

        assert.equal(getDefaultTimespanForType('time', 'daily', 'required'), 'time')
        assert.equal(getDefaultTimespanForType('time', 'minutes', 'required'), 'duration')
        assert.equal(getDefaultTimespanForType('solar', 'daily', 'required'), 'solar')
        assert.equal(getDefaultTimespanForType('cron', 'daily', 'required'), 'duration')
        assert.equal(getDefaultTimespanForType('time', 'daily', 'optional'), false)

        const requiredForm = createDefaultFormState({
            props: { topics: ['Topic 1'], uiOptionTimespan: 'required' }
        })
        assert.equal(requiredForm.timespan, 'time')
        assert.equal(requiredForm.endTime, '00:05')
        assert.equal(requiredForm.payloadType, 'true_false')

        const invalidNonTimespan = validateScheduleForm({
            form: { ...requiredForm, timespan: false, payloadType: true },
            props: { uiOptionTimespan: 'required' },
            schedules: [],
            t
        })
        assert.equal(invalidNonTimespan.alert, true)
        assert.equal(invalidNonTimespan.message, 'endTimeRequired')

        const validTimespan = validateScheduleForm({
            form: requiredForm,
            props: { uiOptionTimespan: 'required' },
            schedules: [],
            t
        })
        assert.equal(validTimespan.alert, false)
    })

    it('orders days of week according to firstDayOfWeek (#38)', async () => {
        const {
            createDefaultFormState,
            getOrderedDayNames,
            sortDaysOfWeek
        } = await loadHelpers()

        assert.deepEqual(getOrderedDayNames('sunday'), [
            'sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'
        ])
        assert.deepEqual(getOrderedDayNames('monday'), [
            'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'
        ])
        assert.deepEqual(sortDaysOfWeek(['sunday', 'wednesday', 'monday'], 'monday'), [
            'monday', 'wednesday', 'sunday'
        ])

        const form = createDefaultFormState({
            props: { topics: ['Topic 1'], firstDayOfWeek: 'monday' }
        })
        assert.equal(form.dailyDays[0], 'monday')
        assert.equal(form.dailyDays[6], 'sunday')
        assert.equal(form.solarDays[0], 'monday')
        assert.equal(form.solarDays[6], 'sunday')
    })

    it('formats overview display with end times and solar clock times (#45, #68)', async () => {
        const { buildScheduleOverviewDisplay, formatTimestampTime } = await loadHelpers()

        const formattedUtc = formatTimestampTime('2026-06-01T05:15:00Z', true, 'UTC', 'en')
        assert.equal(formattedUtc, '05:15')
        const formatted12 = formatTimestampTime('2026-06-01T17:15:00Z', false, 'UTC', 'en')
        assert.equal(formatted12, '5:15 PM')
        assert.equal(formatTimestampTime('', true, 'UTC', 'en'), '')

        const daysOfWeek = [
            { value: 'monday', title: 'Monday' },
            { value: 'tuesday', title: 'Tuesday' },
            { value: 'wednesday', title: 'Wednesday' },
            { value: 'thursday', title: 'Thursday' },
            { value: 'friday', title: 'Friday' },
            { value: 'saturday', title: 'Saturday' },
            { value: 'sunday', title: 'Sunday' }
        ]
        const solarEvents = [
            { value: 'sunrise', title: 'Sunrise' },
            { value: 'sunset', title: 'Sunset' }
        ]

        const timeRange = buildScheduleOverviewDisplay({
            scheduleType: 'time',
            period: 'daily',
            timespan: 'time',
            time: '08:00',
            endTime: '17:00',
            days: ['friday', 'monday']
        }, { use24HourFormat: true, daysOfWeek })
        assert.deepEqual(timeRange, {
            mode: 'structured',
            startText: '08:00',
            startSolar: false,
            startTooltip: '',
            endText: '17:00',
            endSolar: false,
            endTooltip: '',
            suffix: 'Mon, Fri'
        })

        const timeDuration = buildScheduleOverviewDisplay({
            scheduleType: 'time',
            period: 'hourly',
            timespan: 'duration',
            duration: 15,
            description: 'Every hour'
        })
        assert.deepEqual(timeDuration, { mode: 'text', text: 'Every hour (15m)' })

        const solarSingle = buildScheduleOverviewDisplay({
            scheduleType: 'solar',
            solarEvent: 'sunrise',
            offset: 10,
            timespan: false,
            primaryTask: { nextDate: '2026-06-01T05:10:00Z' }
        }, { use24HourFormat: true, timeZone: 'UTC', solarEvents, daysOfWeek })
        assert.equal(solarSingle.mode, 'structured')
        assert.equal(solarSingle.startText, '05:10')
        assert.equal(solarSingle.startSolar, true)
        assert.equal(solarSingle.startTooltip, 'Sunrise (+10m)')
        assert.equal(solarSingle.endText, '')

        const solarToSolar = buildScheduleOverviewDisplay({
            scheduleType: 'solar',
            solarEvent: 'sunrise',
            offset: 0,
            timespan: 'solar',
            solarEventEnd: 'sunset',
            offsetEnd: -15,
            primaryTask: { nextDate: '2026-06-01T05:00:00Z' },
            endTask: { nextDate: '2026-06-01T19:45:00Z' }
        }, { use24HourFormat: true, timeZone: 'UTC', solarEvents, daysOfWeek })
        assert.equal(solarToSolar.startText, '05:00')
        assert.equal(solarToSolar.startSolar, true)
        assert.equal(solarToSolar.endText, '19:45')
        assert.equal(solarToSolar.endSolar, true)
        assert.equal(solarToSolar.endTooltip, 'Sunset (-15m)')

        const solarToTime = buildScheduleOverviewDisplay({
            scheduleType: 'solar',
            solarEvent: 'sunrise',
            offset: 0,
            timespan: 'time',
            solarEventStart: true,
            solarEventTimespanTime: '22:00',
            primaryTask: { nextDate: '2026-06-01T05:00:00Z' }
        }, { use24HourFormat: true, timeZone: 'UTC', solarEvents, daysOfWeek })
        assert.equal(solarToTime.startText, '05:00')
        assert.equal(solarToTime.startSolar, true)
        assert.equal(solarToTime.endText, '22:00')
        assert.equal(solarToTime.endSolar, false)

        const timeToSolar = buildScheduleOverviewDisplay({
            scheduleType: 'solar',
            solarEvent: 'sunset',
            offset: 0,
            timespan: 'time',
            solarEventStart: false,
            solarEventTimespanTime: '06:00',
            endTask: { nextDate: '2026-06-01T20:00:00Z' }
        }, { use24HourFormat: true, timeZone: 'UTC', solarEvents, daysOfWeek })
        assert.equal(timeToSolar.startText, '06:00')
        assert.equal(timeToSolar.startSolar, false)
        assert.equal(timeToSolar.endText, '20:00')
        assert.equal(timeToSolar.endSolar, true)

        const disabledSolar = buildScheduleOverviewDisplay({
            scheduleType: 'solar',
            solarEvent: 'sunrise',
            offset: 0,
            timespan: false
        }, { use24HourFormat: true, timeZone: 'UTC', solarEvents, daysOfWeek })
        assert.equal(disabledSolar.startText, 'Sunrise')
        assert.equal(disabledSolar.startSolar, true)
    })

    it('builds output display chips for boolean, true_false, and custom payloads (#33)', async () => {
        const { buildScheduleOutputDisplay } = await loadHelpers()
        const t = (key) => ({ true: 'True', false: 'False', custom: 'Custom' }[key] || key)
        const customPayloads = [
            { id: 'cp-1', label: 'Heat On', value: 'ON', type: 'str' },
            { id: 'cp-2', label: 'Heat Off', value: 'OFF', type: 'str' }
        ]

        assert.deepEqual(
            buildScheduleOutputDisplay({ timespan: false, payloadType: true, payloadValue: true }, customPayloads, t),
            { kind: 'boolean', startLabel: 'True', startColor: 'green' }
        )
        assert.deepEqual(
            buildScheduleOutputDisplay({ timespan: false, payloadType: false, payloadValue: false }, customPayloads, t),
            { kind: 'boolean', startLabel: 'False', startColor: 'red' }
        )
        assert.deepEqual(
            buildScheduleOutputDisplay({ timespan: 'time', payloadType: 'true_false', payloadValue: true, endPayloadValue: false }, customPayloads, t),
            { kind: 'true_false', startLabel: 'True', startColor: 'green', endLabel: 'False', endColor: 'red' }
        )
        assert.deepEqual(
            buildScheduleOutputDisplay({ timespan: false, payloadType: 'custom', payloadValue: 'cp-1' }, customPayloads, t),
            { kind: 'custom', startLabel: 'Heat On', startColor: 'blue' }
        )
        assert.deepEqual(
            buildScheduleOutputDisplay({ timespan: 'time', payloadType: 'custom', payloadValue: 'cp-1', endPayloadValue: 'cp-2' }, customPayloads, t),
            { kind: 'custom', startLabel: 'Heat On', startColor: 'blue', endLabel: 'Heat Off', endColor: 'blue' }
        )
    })

    it('supports time-to-solar timespans (#71) and every-X-days recurrence (#36)', async () => {
        const {
            buildScheduleOverviewDisplay,
            buildSchedulePayload,
            createDefaultFormState,
            isTimespanSchedule,
            populateFormFromSchedule,
            validateScheduleForm
        } = await loadHelpers()
        const t = (key, params) => {
            if (key === 'everyXDays') return `Every ${params.count} days`
            return key
        }
        const solarEvents = [{ value: 'sunset', title: 'Sunset' }]
        const base = createDefaultFormState({
            props: { topics: ['Topic 1'], defaultLocation: '52.52, 13.405' }
        })

        // #71: Time -> Solar
        const timeToSolarForm = {
            ...base,
            time: '08:00',
            timespan: 'solar',
            solarEventEnd: 'sunset',
            offsetEnd: -15,
            payloadType: 'true_false'
        }
        assert.equal(isTimespanSchedule(timeToSolarForm), true)
        assert.equal(
            validateScheduleForm({ form: timeToSolarForm, props: { defaultLocation: '52.52, 13.405' }, schedules: [], t }).alert,
            false
        )
        assert.equal(
            validateScheduleForm({ form: timeToSolarForm, props: { defaultLocation: '' }, schedules: [], t }).message,
            'solarLocationRequired'
        )
        const solarBuilt = buildSchedulePayload(timeToSolarForm)
        assert.equal(solarBuilt.timespan, 'solar')
        assert.equal(solarBuilt.solarEventEnd, 'sunset')
        assert.equal(solarBuilt.offsetEnd, -15)

        const solarOverview = buildScheduleOverviewDisplay({
            ...solarBuilt,
            endTask: { nextDate: '2026-06-01T19:45:00Z' }
        }, { use24HourFormat: true, timeZone: 'UTC', solarEvents, t })
        assert.equal(solarOverview.mode, 'structured')
        assert.equal(solarOverview.startText, '08:00')
        assert.equal(solarOverview.startSolar, false)
        assert.equal(solarOverview.endText, '19:45')
        assert.equal(solarOverview.endSolar, true)
        assert.equal(solarOverview.endTooltip, 'Sunset (-15m)')

        // #36: Every X days
        const everyXDaysForm = {
            ...base,
            dailyInterval: 3,
            startDate: '2026-06-01',
            dailyDays: [],
            time: '07:30',
            timespan: false
        }
        assert.equal(
            validateScheduleForm({ form: everyXDaysForm, props: {}, schedules: [], t }).alert,
            false
        )
        const dailyBuilt = buildSchedulePayload(everyXDaysForm)
        assert.equal(dailyBuilt.dailyInterval, 3)
        assert.equal(dailyBuilt.startDate, '2026-06-01')
        assert.equal(dailyBuilt.days, undefined)

        const repopulated = populateFormFromSchedule(base, dailyBuilt)
        assert.equal(repopulated.dailyInterval, 3)
        assert.equal(repopulated.startDate, '2026-06-01')

        const dailyOverview = buildScheduleOverviewDisplay(dailyBuilt, { use24HourFormat: true, t })
        assert.deepEqual(dailyOverview, {
            mode: 'structured',
            startText: '07:30',
            startSolar: false,
            startTooltip: '',
            endText: '',
            endSolar: false,
            endTooltip: '',
            suffix: 'Every 3 days'
        })
    })

    it('builds live form summary previews across time, solar, and cron schedules', async () => {
        const { buildFormSummaryPreview, createDefaultFormState } = await loadHelpers()
        const t = (key, params) => {
            const map = {
                allDays: 'Every day',
                everyXDays: `Every ${params?.count} days`,
                true: 'True',
                false: 'False',
                custom: 'Custom',
                intervalMinutes: 'Interval (minutes)'
            }
            return map[key] || key
        }
        const daysOfWeek = [
            { value: 'monday', title: 'Monday' },
            { value: 'tuesday', title: 'Tuesday' },
            { value: 'wednesday', title: 'Wednesday' },
            { value: 'thursday', title: 'Thursday' },
            { value: 'friday', title: 'Friday' },
            { value: 'saturday', title: 'Saturday' },
            { value: 'sunday', title: 'Sunday' }
        ]
        const solarEvents = [
            { value: 'sunrise', title: 'Sunrise' },
            { value: 'sunset', title: 'Sunset' }
        ]
        const base = createDefaultFormState({ props: { topics: ['T1'] } })

        const timeSummary = buildFormSummaryPreview({
            ...base,
            time: '08:00',
            endTime: '17:00',
            timespan: 'time',
            dailyDays: ['monday', 'friday'],
            payloadType: 'true_false'
        }, { use24HourFormat: true, daysOfWeek, solarEvents, t })
        assert.equal(timeSummary, '08:00 – 17:00 · Mon, Fri · True → False')

        const intervalSummary = buildFormSummaryPreview({
            ...base,
            dailyInterval: 3,
            time: '07:00',
            timespan: false,
            payloadType: true
        }, { use24HourFormat: true, daysOfWeek, solarEvents, t })
        assert.equal(intervalSummary, '07:00 · Every 3 days · True')

        const solarSummary = buildFormSummaryPreview({
            ...base,
            scheduleType: 'solar',
            solarEvent: 'sunrise',
            offset: 15,
            timespan: 'solar',
            solarEventEnd: 'sunset',
            offsetEnd: 0,
            solarDays: ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'],
            payloadType: 'true_false'
        }, { use24HourFormat: true, daysOfWeek, solarEvents, t })
        assert.equal(solarSummary, 'Sunrise (+15m) – Sunset · Every day · True → False')

        const cronSummary = buildFormSummaryPreview({
            ...base,
            scheduleType: 'cron',
            timespan: 'duration',
            duration: 10,
            payloadType: 'true_false'
        }, { cronDescription: 'Every 5 minutes', t })
        assert.equal(cronSummary, 'Every 5 minutes · 10m · True → False')
    })
})
