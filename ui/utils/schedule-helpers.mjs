export const MONTH_NAMES = [
    'january',
    'february',
    'march',
    'april',
    'may',
    'june',
    'july',
    'august',
    'september',
    'october',
    'november',
    'december'
]

export const DAY_NAMES = [
    'sunday',
    'monday',
    'tuesday',
    'wednesday',
    'thursday',
    'friday',
    'saturday'
]

export const SOLAR_EVENT_NAMES = [
    'nightEnd',
    'nauticalDawn',
    'civilDawn',
    'sunrise',
    'sunriseEnd',
    'morningGoldenHourEnd',
    'solarNoon',
    'eveningGoldenHourStart',
    'sunsetStart',
    'sunset',
    'civilDusk',
    'nauticalDusk',
    'nightStart',
    'nadir'
]

export const CHIP_COLORS = {
    sunday: 'red',
    monday: 'yellow-darken-2',
    tuesday: 'orange-darken-1',
    wednesday: 'green',
    thursday: 'purple-lighten-1',
    friday: 'blue',
    saturday: 'pink'
}

export function hsvToRgb (h, s, v) {
    let r, g, b
    const i = Math.floor(h * 6)
    const f = h * 6 - i
    const p = v * (1 - s)
    const q = v * (1 - f * s)
    const t = v * (1 - (1 - f) * s)
    switch (i % 6) {
    case 0:
        r = v
        g = t
        b = p
        break
    case 1:
        r = q
        g = v
        b = p
        break
    case 2:
        r = p
        g = v
        b = t
        break
    case 3:
        r = p
        g = q
        b = v
        break
    case 4:
        r = t
        g = p
        b = v
        break
    case 5:
        r = v
        g = p
        b = q
        break
    }

    return `rgb(${Math.round(r * 255)},${Math.round(g * 255)},${Math.round(b * 255)})`
}

export function generateNumberArray (min, max) {
    const array = []
    if (min > max) {
        return array
    }
    for (let i = min; i <= max; i++) {
        array.push(i)
    }
    return array
}

export function getMaxDaysInMonth (monthName) {
    const month = MONTH_NAMES.indexOf(monthName) + 1
    if (month === 0) {
        return 0
    }
    return month === 2 ? 29 : new Date(2024, month, 0).getDate()
}

export function updateTimeHour (currentTime, hour, use24HourFormat = true) {
    let existingHour = 0
    let existingMinute = 0
    if (typeof currentTime === 'string' && /^\d{1,2}:\d{2}$/.test(currentTime)) {
        const [h, m] = currentTime.split(':').map(Number)
        existingHour = h
        existingMinute = m
    }

    const numericHour = Number(hour)
    if (!Number.isFinite(numericHour)) {
        return `${String(existingHour).padStart(2, '0')}:${String(existingMinute).padStart(2, '0')}`
    }

    let newHour
    if (use24HourFormat) {
        newHour = ((numericHour % 24) + 24) % 24
    } else {
        const isPm = existingHour >= 12
        const normalized12 = ((numericHour % 12) + 12) % 12
        newHour = normalized12 + (isPm ? 12 : 0)
    }

    return `${String(newHour).padStart(2, '0')}:${String(existingMinute).padStart(2, '0')}`
}

export function formatTime (time, use24HourFormat) {
    if (!time) return ''
    const [hours, minutes] = time.split(':')
    if (use24HourFormat) {
        return `${hours}:${minutes}`
    }
    const numericHours = Number(hours)
    const period = numericHours >= 12 ? 'PM' : 'AM'
    const formattedHours = numericHours % 12 || 12
    return `${formattedHours}:${minutes} ${period}`
}

export function getChipColor (day) {
    return CHIP_COLORS[day]
}

export function getTimespanMode (props) {
    if (props?.uiOptionTimespan === false || props?.uiOptionTimespan === 'disabled') {
        return 'disabled'
    }
    if (props?.uiOptionTimespan === 'required') {
        return 'required'
    }
    return 'optional'
}

export function getDefaultTimespanForType (scheduleType, period, timespanMode) {
    if (timespanMode !== 'required') {
        return false
    }
    if (scheduleType === 'time') {
        return ['minutes', 'hourly'].includes(period) ? 'duration' : 'time'
    }
    if (scheduleType === 'solar') {
        return 'solar'
    }
    if (scheduleType === 'cron') {
        return 'duration'
    }
    return false
}

export function getOrderedDayNames (firstDayOfWeek = 'sunday') {
    const idx = DAY_NAMES.indexOf(firstDayOfWeek)
    if (idx <= 0) {
        return [...DAY_NAMES]
    }
    return [...DAY_NAMES.slice(idx), ...DAY_NAMES.slice(0, idx)]
}

export function sortDaysOfWeek (days, firstDayOfWeek = 'sunday') {
    if (!Array.isArray(days)) return []
    const ordered = getOrderedDayNames(firstDayOfWeek)
    return [...days].sort((a, b) => ordered.indexOf(a) - ordered.indexOf(b))
}

export function getCustomPayloadTitle (item) {
    if (!item) return ''

    let title = item.label || (item.type === 'json' ? JSON.stringify(item.value) : item.value)

    if (title === '' || title === null || title === undefined) {
        return ''
    }

    if (title === 0) {
        return 0
    }

    if (typeof title === 'string' && title.length > 30) {
        title = title.slice(0, 30) + '...'
    }

    return title
}

export function getDefaultUIOptions (props) {
    if (!props) return {}
    const options = {}

    const scheduleTypes = ['uiOptionTime', 'uiOptionSolar', 'uiOptionCron']
    for (const type of scheduleTypes) {
        if (props[type]) {
            options.scheduleType = type.replace('uiOption', '').toLowerCase()
            break
        }
    }
    if (!options.scheduleType) {
        options.scheduleType = 'time'
    }

    const periods = {
        uiOptionDay: 'daily',
        uiOptionHour: 'hourly',
        uiOptionMinute: 'minutes',
        uiOptionWeek: 'weekly',
        uiOptionMonth: 'monthly',
        uiOptionYear: 'yearly'
    }

    for (const [prop, value] of Object.entries(periods)) {
        if (props[prop]) {
            options.period = value
            break
        }
    }
    if (!options.period) {
        options.period = 'daily'
    }
    return options
}

export function isTimespanSchedule (form) {
    if (!form) return false
    return (form.scheduleType === 'time' && ['daily', 'weekly', 'monthly', 'yearly'].includes(form.period) && ['time', 'solar'].includes(form.timespan)) ||
        (form.scheduleType === 'time' && ['minutes', 'hourly'].includes(form.period) && form.timespan === 'duration') ||
        (form.scheduleType === 'solar' && ['duration', 'time', 'solar'].includes(form.timespan)) ||
        (form.scheduleType === 'cron' && form.timespan === 'duration')
}

export function getSelectedDays (form) {
    if (!form) return []
    if (form.period === 'daily') {
        return form.dailyDays
    } else if (form.period === 'weekly') {
        return form.weeklyDays
    } else if (form.period === 'monthly') {
        return form.monthlyDays
    } else if (form.period === 'yearly') {
        return [form.yearlyDay]
    }
    return []
}

export function computeEndTimeFromStart (time, timespan) {
    if (timespan !== 'time' || !time) {
        return null
    }
    const [hours, minutes] = time.split(':').map(Number)
    let endTimeHours = hours
    let endTimeMinutes = minutes + 5

    if (endTimeMinutes >= 60) {
        endTimeMinutes -= 60
        endTimeHours += 1
    }

    if (endTimeHours >= 24) {
        endTimeHours -= 24
    }

    const formattedHours = String(endTimeHours).padStart(2, '0')
    const formattedMinutes = String(endTimeMinutes).padStart(2, '0')

    return `${formattedHours}:${formattedMinutes}`
}

export function createDefaultFormState ({ props = {}, schedules = [], selectedTopic = 'All', baseScheduleName = 'Schedule' } = {}) {
    let newName = baseScheduleName
    let index = 2
    const uiOptions = getDefaultUIOptions(props)
    const orderedDays = getOrderedDayNames(props.firstDayOfWeek)
    const timespanMode = getTimespanMode(props)
    const scheduleType = uiOptions.scheduleType || 'time'
    const period = uiOptions.period || 'daily'
    const defaultTimespan = getDefaultTimespanForType(scheduleType, period, timespanMode)

    if (Array.isArray(schedules)) {
        while (schedules.some(schedule => schedule.name === newName)) {
            newName = `${baseScheduleName} ${index}`
            index++
        }
    }

    let topic = null
    if (Array.isArray(props.topics) && props.topics.length > 0) {
        topic = selectedTopic === 'All' ? props.topics[0] : selectedTopic
    }

    const nowDate = new Date()
    const localToday = `${nowDate.getFullYear()}-${String(nowDate.getMonth() + 1).padStart(2, '0')}-${String(nowDate.getDate()).padStart(2, '0')}`

    return {
        scheduleId: null,
        name: newName,
        enabled: true,
        invalid: false,
        topic,
        scheduleType,
        period,
        dailyInterval: 1,
        startDate: localToday,
        dailyDays: [...orderedDays],
        weeklyDays: ['monday'],
        monthlyDays: [1],
        yearlyDay: 1,
        yearlyMonth: 'january',
        time: '00:00',
        endTime: '00:05',
        minutesInterval: 10,
        hourlyInterval: 1,
        solarEvent: 'sunrise',
        offset: 0,
        solarEventEnd: 'sunset',
        offsetEnd: 0,
        solarDays: [...orderedDays],
        solarShowMore: [],
        solarEventStart: true,
        solarEventTimespanTime: '00:00',
        cronValue: '*/5 * * * *',
        timespan: defaultTimespan,
        duration: 1,
        payloadValue: true,
        payloadType: defaultTimespan !== false ? 'true_false' : true,
        customPayloadStart: null,
        customPayloadEnd: null
    }
}

export function matchCustomPayload (customPayloads, rawValue) {
    if (!Array.isArray(customPayloads) || rawValue === undefined || rawValue === null) {
        return null
    }
    return customPayloads.find(p => {
        if (p.id === rawValue) return true
        if (typeof rawValue === 'object' && p.id === rawValue.id) return true
        if (p.value === rawValue) return true
        if (p.value && typeof p.value === 'object' && typeof rawValue === 'object') {
            try {
                return JSON.stringify(p.value) === JSON.stringify(rawValue)
            } catch (e) {
                return false
            }
        }
        return false
    }) || null
}

export function populateFormFromSchedule (baseForm, item, customPayloads = []) {
    const form = { ...baseForm }
    if (!item || typeof item !== 'object') {
        return form
    }

    form.scheduleId = item.id || form.scheduleId
    form.name = item.name || form.name
    form.enabled = item.enabled !== undefined ? item.enabled : form.enabled
    form.invalid = item.invalid !== undefined ? item.invalid : form.invalid
    form.topic = item.topic || form.topic
    form.scheduleType = item.scheduleType || form.scheduleType
    form.period = item.period || form.period

    if (item.period === 'daily') {
        form.dailyInterval = item.dailyInterval ? Number(item.dailyInterval) : 1
        form.startDate = item.startDate || form.startDate
        form.dailyDays = item.days ? [...item.days] : form.dailyDays
    } else if (item.period === 'weekly') {
        form.weeklyDays = item.days ? [...item.days] : form.weeklyDays
    } else if (item.period === 'monthly') {
        form.monthlyDays = item.days
            ? item.days.map(day => day === 'Last' ? 'Last' : Number(day))
            : form.monthlyDays
    } else if (item.period === 'yearly') {
        form.yearlyDay = item.days ? item.days[0] : form.yearlyDay
    }

    form.time = item.time || form.time
    form.minutesInterval = item.minutesInterval || form.minutesInterval
    form.timespan = item.timespan !== undefined ? item.timespan : form.timespan
    form.duration = item.duration || form.duration
    form.hourlyInterval = item.hourlyInterval || form.hourlyInterval
    form.yearlyMonth = item.month || form.yearlyMonth
    form.endTime = item.endTime || form.endTime
    form.solarEvent = item.solarEvent || form.solarEvent
    form.solarDays = item.solarDays ? [...item.solarDays] : form.solarDays
    const length = form.solarDays?.length
    form.solarShowMore = length > 0 && length < 7 ? ['moreOptions'] : []
    form.offset = item.offset !== undefined ? item.offset : form.offset
    form.solarEventEnd = item.solarEventEnd || form.solarEventEnd
    form.offsetEnd = item.offsetEnd !== undefined ? item.offsetEnd : form.offsetEnd
    form.solarEventTimespanTime = item.solarEventTimespanTime || form.solarEventTimespanTime
    form.solarEventStart = item.solarEventStart !== undefined ? item.solarEventStart : form.solarEventStart

    if (form.scheduleType === 'cron') {
        form.cronValue = item.startCronExpression || item.cronValue || form.cronValue
    }

    form.payloadValue = item.payloadValue !== undefined ? item.payloadValue : form.payloadValue
    form.payloadType = item.payloadType !== undefined ? item.payloadType : form.payloadType

    if (item.payloadType === 'custom' && Array.isArray(customPayloads)) {
        if (item.payloadValue !== undefined) {
            form.customPayloadStart = matchCustomPayload(customPayloads, item.payloadValue)
        }
        if (item.endPayloadValue !== undefined) {
            form.customPayloadEnd = matchCustomPayload(customPayloads, item.endPayloadValue)
        }
    }

    return form
}

export function validateScheduleForm ({ form, props = {}, schedules = [], currentSchedule = null, cronExpValid = true, t }) {
    if (!form.name) {
        return { alert: true, message: t('scheduleNameRequired') }
    }

    const duplicate = Array.isArray(schedules) && schedules.some(
        schedule =>
            schedule.name.toLowerCase() === form.name.toLowerCase().trim() &&
            schedule !== currentSchedule
    )
    if (duplicate) {
        return { alert: true, message: t('scheduleNameUnique') }
    }

    if (!form.topic) {
        return { alert: true, message: t('topicRequired') }
    }

    if (form.scheduleType === 'time') {
        if (!form.period) {
            return { alert: true, message: t('periodRequired') }
        }
        if (['daily', 'weekly', 'monthly', 'yearly'].includes(form.period)) {
            if (!form.time) {
                return { alert: true, message: t('startTimeRequired') }
            }
            if (form.timespan === 'time' && !form.endTime) {
                return { alert: true, message: t('endTimeRequired') }
            }
            if (form.timespan === 'solar') {
                if (!props.defaultLocation) {
                    return { alert: true, message: t('solarLocationRequired') }
                }
                if (!form.solarEventEnd) {
                    return { alert: true, message: t('solarEventRequired') }
                }
                if (!form.offsetEnd && form.offsetEnd !== 0) {
                    return { alert: true, message: t('solarOffsetRequired') }
                }
            }
            if (form.period === 'daily' && Number(form.dailyInterval) > 1) {
                const interval = Number(form.dailyInterval)
                if (!Number.isInteger(interval) || interval < 1 || interval > 365) {
                    return { alert: true, message: t('periodRequired') }
                }
            } else {
                const days = getSelectedDays(form)
                if (!days.length) {
                    return {
                        alert: true,
                        message: t('daysRequiredForPeriod', { period: form.period })
                    }
                }
            }
        } else if (form.period === 'minutes') {
            if (!form.minutesInterval) {
                return { alert: true, message: t('minutesIntervalRequired') }
            }
            if (form.timespan === 'duration' && !form.duration) {
                return {
                    alert: true,
                    message: t('minutesDurationRequired')
                }
            }
        } else if (form.period === 'hourly') {
            if (!form.hourlyInterval) {
                return { alert: true, message: t('hourlyIntervalRequired') }
            }
            if (form.timespan === 'duration' && !form.duration) {
                return {
                    alert: true,
                    message: t('hourlyDurationRequired')
                }
            }
        }
    } else if (form.scheduleType === 'solar') {
        if (!props.defaultLocation) {
            return { alert: true, message: t('solarLocationRequired') }
        }
        if (!form.solarEvent) {
            return { alert: true, message: t('solarEventRequired') }
        }
        if (!form.offset && form.offset !== 0) {
            return { alert: true, message: t('solarOffsetRequired') }
        }
        if (form.timespan === 'duration' && !form.duration) {
            return {
                alert: true,
                message: t('solarDurationRequired')
            }
        }
        if (form.timespan === 'time') {
            if (form.solarEventStart === null) {
                return {
                    alert: true,
                    message: t('solarTimeDefinitionRequired')
                }
            }
            if (!form.solarEventTimespanTime) {
                return {
                    alert: true,
                    message: t('solarTimeRequired')
                }
            }
        }
        if (form.timespan === 'solar') {
            if (!form.solarEventEnd) {
                return { alert: true, message: t('solarEventRequired') }
            }
            if (!form.offsetEnd && form.offsetEnd !== 0) {
                return { alert: true, message: t('solarOffsetRequired') }
            }
        }
    } else if (form.scheduleType === 'cron') {
        if (!form.cronValue || !cronExpValid) {
            return { alert: true, message: t('cronValidRequired') }
        }
    }

    if (getTimespanMode(props) === 'required' && !isTimespanSchedule(form)) {
        return { alert: true, message: t('endTimeRequired') }
    }

    if (form.payloadType === null) {
        return { alert: true, message: t('outputValueRequired') }
    }

    const timespanActive = isTimespanSchedule(form)
    if (form.payloadType === 'custom') {
        if (form.customPayloadStart === null) {
            return { alert: true, message: t('customOutputRequired') }
        }
        if (form.customPayloadEnd === null && timespanActive) {
            return { alert: true, message: t('customOutputRequired') }
        }
    }

    return { alert: false, message: '' }
}

export function buildSchedulePayload (form) {
    const newSchedule = {
        id: form.scheduleId,
        name: form.name,
        enabled: form.enabled,
        topic: form.topic,
        scheduleType: form.scheduleType
    }

    if (form.scheduleType === 'time') {
        newSchedule.period = form.period

        if (['daily', 'weekly', 'monthly', 'yearly'].includes(form.period)) {
            newSchedule.time = form.time
            if (form.period === 'daily' && Number(form.dailyInterval) > 1) {
                newSchedule.dailyInterval = Number(form.dailyInterval)
                if (form.startDate) {
                    newSchedule.startDate = form.startDate
                }
            } else {
                newSchedule.days = getSelectedDays(form)
            }
            if (form.timespan === 'time') {
                newSchedule.timespan = form.timespan
                newSchedule.endTime = form.endTime
            } else if (form.timespan === 'solar') {
                newSchedule.timespan = form.timespan
                newSchedule.solarEventEnd = form.solarEventEnd
                newSchedule.offsetEnd = form.offsetEnd
            } else {
                newSchedule.timespan = false
            }
        }

        if (form.period === 'yearly') {
            newSchedule.month = form.yearlyMonth
        }

        if (form.period === 'minutes') {
            newSchedule.minutesInterval = form.minutesInterval
            if (form.timespan === 'duration') {
                newSchedule.timespan = form.timespan
                newSchedule.duration = form.duration
            } else {
                newSchedule.timespan = false
            }
        }

        if (form.period === 'hourly') {
            newSchedule.hourlyInterval = form.hourlyInterval
            if (form.timespan === 'duration') {
                newSchedule.timespan = form.timespan
                newSchedule.duration = form.duration
            } else {
                newSchedule.timespan = false
            }
        }
    } else if (form.scheduleType === 'solar') {
        newSchedule.solarEvent = form.solarEvent
        newSchedule.offset = form.offset

        if (form.timespan === 'duration') {
            newSchedule.timespan = form.timespan
            newSchedule.duration = form.duration
        } else if (form.timespan === 'time') {
            newSchedule.timespan = form.timespan
            newSchedule.solarEventStart = form.solarEventStart
            newSchedule.solarEventTimespanTime = form.solarEventTimespanTime
        } else if (form.timespan === 'solar') {
            newSchedule.timespan = form.timespan
            newSchedule.solarEventEnd = form.solarEventEnd
            newSchedule.offsetEnd = form.offsetEnd
        } else {
            newSchedule.timespan = false
        }

        if (form.solarDays && form.solarDays.length > 0 && form.solarDays.length < 7) {
            newSchedule.solarDays = form.solarDays
        }
    } else if (form.scheduleType === 'cron') {
        newSchedule.startCronExpression = form.cronValue
        if (form.timespan === 'duration') {
            newSchedule.timespan = form.timespan
            newSchedule.duration = form.duration
        } else {
            newSchedule.timespan = false
        }
    }

    const timespanActive = isTimespanSchedule(form)
    if (timespanActive) {
        newSchedule.payloadType = form.payloadType
        if (form.payloadType !== 'custom') {
            newSchedule.payloadValue = true
            newSchedule.endPayloadValue = false
        } else {
            newSchedule.payloadValue = form.customPayloadStart?.id ? form.customPayloadStart.id : form.customPayloadStart
            newSchedule.endPayloadValue = form.customPayloadEnd?.id ? form.customPayloadEnd.id : form.customPayloadEnd
        }
    } else {
        newSchedule.payloadType = form.payloadType
        if (form.payloadType !== 'custom' && form.payloadType !== 'true_false') {
            newSchedule.payloadValue = form.payloadType
        } else if (form.payloadType === 'custom') {
            newSchedule.payloadValue = form.customPayloadStart?.id ? form.customPayloadStart.id : form.customPayloadStart
        }
    }

    return newSchedule
}

export function calculateProgressValue (item, now) {
    const { currentStartTime, endTask: { nextDate: nextEndDate } = {} } = item || {}
    const nextEndMillis = nextEndDate ? new Date(nextEndDate).getTime() : null
    const currentStartMillis = currentStartTime ? new Date(currentStartTime).getTime() : null

    if (!nextEndMillis || !currentStartMillis || nextEndMillis <= currentStartMillis) {
        return 0
    }

    const value = Math.round(((now - currentStartMillis) / (nextEndMillis - currentStartMillis)) * 100)
    return Math.min(Math.max(value, 0), 100)
}

export function calculateProgressColor (item, now) {
    const progress = calculateProgressValue(item, now) / 100
    const hue = (progress * 120) / 360
    return hsvToRgb(hue, 1, 1)
}

export function formatRemainingTime (endIso, now = Date.now()) {
    if (!endIso) return ''
    const endMillis = new Date(endIso).getTime()
    if (!Number.isFinite(endMillis) || !Number.isFinite(now)) {
        return ''
    }
    const diffSec = Math.floor((endMillis - now) / 1000)
    if (diffSec <= 0) {
        return ''
    }
    if (diffSec < 60) {
        return `${diffSec}s`
    }
    const totalMin = Math.floor(diffSec / 60)
    const hours = Math.floor(totalMin / 60)
    const mins = totalMin % 60
    if (hours > 0) {
        return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`
    }
    return `${mins}m`
}

export function formatTimestampTime (isoDate, use24HourFormat = true, timeZone = '', locale = 'en') {
    if (!isoDate) return ''
    const date = new Date(isoDate)
    if (Number.isNaN(date.getTime())) return ''

    const baseOpts = {
        hour: use24HourFormat ? '2-digit' : 'numeric',
        minute: '2-digit',
        hourCycle: use24HourFormat ? 'h23' : 'h12'
    }
    try {
        return new Intl.DateTimeFormat(locale || 'en', timeZone ? { ...baseOpts, timeZone } : baseOpts).format(date)
    } catch (e) {
        return new Intl.DateTimeFormat(locale || 'en', baseOpts).format(date)
    }
}

function formatSolarTooltip (eventKey, offset, solarEvents, t) {
    const found = Array.isArray(solarEvents) ? solarEvents.find(e => e.value === eventKey) : null
    const label = found ? found.title : t(eventKey || '')
    const numericOffset = Number(offset)
    if (Number.isFinite(numericOffset) && numericOffset !== 0) {
        const sign = numericOffset > 0 ? '+' : ''
        return `${label} (${sign}${numericOffset}m)`
    }
    return label
}

function formatCompactDaysSuffix (days, daysOfWeek, t) {
    if (!Array.isArray(days) || days.length === 0 || days.length >= 7) {
        return ''
    }
    const orderList = Array.isArray(daysOfWeek) && daysOfWeek.length > 0
        ? daysOfWeek.map(d => d.value)
        : DAY_NAMES
    const sorted = [...days].sort((a, b) => orderList.indexOf(a) - orderList.indexOf(b))
    return sorted
        .map(day => {
            const match = Array.isArray(daysOfWeek) ? daysOfWeek.find(d => d.value === day) : null
            const title = match ? match.title : t(day)
            return String(title || day).slice(0, 3)
        })
        .join(', ')
}

export function buildScheduleOverviewDisplay (item, { use24HourFormat = true, timeZone = '', locale = 'en', solarEvents = [], daysOfWeek = [], t = (k) => k } = {}) {
    if (!item || typeof item !== 'object') {
        return { mode: 'text', text: '' }
    }

    if (item.scheduleType === 'solar') {
        const getSolarLabel = (eventKey) => {
            const found = Array.isArray(solarEvents) ? solarEvents.find(e => e.value === eventKey) : null
            return found ? found.title : t(eventKey || '')
        }

        let startText = ''
        let startSolar = false
        let startTooltip = ''
        let endText = ''
        let endSolar = false
        let endTooltip = ''
        const suffixParts = []

        if (item.timespan === 'time' && item.solarEventStart === false) {
            startText = formatTime(item.solarEventTimespanTime, use24HourFormat)
        } else {
            startSolar = true
            startTooltip = formatSolarTooltip(item.solarEvent, item.offset, solarEvents, t)
            startText = formatTimestampTime(item.primaryTask?.nextDate, use24HourFormat, timeZone, locale) ||
                getSolarLabel(item.solarEvent)
        }

        if (item.timespan === 'solar') {
            endSolar = true
            endTooltip = formatSolarTooltip(item.solarEventEnd, item.offsetEnd, solarEvents, t)
            endText = formatTimestampTime(item.endTask?.nextDate, use24HourFormat, timeZone, locale) ||
                getSolarLabel(item.solarEventEnd)
        } else if (item.timespan === 'time') {
            if (item.solarEventStart === false) {
                endSolar = true
                endTooltip = formatSolarTooltip(item.solarEvent, item.offset, solarEvents, t)
                endText = formatTimestampTime(item.endTask?.nextDate, use24HourFormat, timeZone, locale) ||
                    getSolarLabel(item.solarEvent)
            } else {
                endText = formatTime(item.solarEventTimespanTime, use24HourFormat)
            }
        } else if (item.timespan === 'duration' && item.duration) {
            const computedEnd = formatTimestampTime(item.endTask?.nextDate, use24HourFormat, timeZone, locale)
            if (computedEnd) {
                endText = computedEnd
            }
            suffixParts.push(`(${item.duration}m)`)
        }

        const daysSuffix = formatCompactDaysSuffix(item.solarDays, daysOfWeek, t)
        if (daysSuffix) {
            suffixParts.push(daysSuffix)
        }

        return {
            mode: 'structured',
            startText,
            startSolar,
            startTooltip,
            endText,
            endSolar,
            endTooltip,
            suffix: suffixParts.join(' · ')
        }
    }

    if (item.scheduleType === 'time') {
        const getTimePeriodSuffix = () => {
            if (item.period === 'daily' && Number(item.dailyInterval) > 1) {
                return t('everyXDays', { count: item.dailyInterval })
            }
            if (item.period === 'daily' || item.period === 'weekly') {
                return formatCompactDaysSuffix(item.days, daysOfWeek, t)
            }
            if (item.period === 'monthly' && Array.isArray(item.days) && item.days.length > 0) {
                return item.days.map(d => d === 'Last' ? t('lastDay') : d).join(', ')
            }
            if (item.period === 'yearly') {
                const monthTitle = item.month ? t(item.month) : ''
                const dayTitle = Array.isArray(item.days) && item.days.length > 0 ? item.days[0] : ''
                return [monthTitle, dayTitle].filter(Boolean).join(' ')
            }
            return ''
        }

        if (item.timespan === 'time' && item.time && item.endTime) {
            return {
                mode: 'structured',
                startText: formatTime(item.time, use24HourFormat),
                startSolar: false,
                startTooltip: '',
                endText: formatTime(item.endTime, use24HourFormat),
                endSolar: false,
                endTooltip: '',
                suffix: getTimePeriodSuffix()
            }
        }

        if (item.timespan === 'solar' && item.time) {
            const foundSolar = Array.isArray(solarEvents) ? solarEvents.find(e => e.value === item.solarEventEnd) : null
            const fallbackSolarLabel = foundSolar ? foundSolar.title : t(item.solarEventEnd || '')
            return {
                mode: 'structured',
                startText: formatTime(item.time, use24HourFormat),
                startSolar: false,
                startTooltip: '',
                endText: formatTimestampTime(item.endTask?.nextDate, use24HourFormat, timeZone, locale) || fallbackSolarLabel,
                endSolar: true,
                endTooltip: formatSolarTooltip(item.solarEventEnd, item.offsetEnd, solarEvents, t),
                suffix: getTimePeriodSuffix()
            }
        }

        if (item.timespan === false && item.period === 'daily' && Number(item.dailyInterval) > 1 && item.time) {
            return {
                mode: 'structured',
                startText: formatTime(item.time, use24HourFormat),
                startSolar: false,
                startTooltip: '',
                endText: '',
                endSolar: false,
                endTooltip: '',
                suffix: getTimePeriodSuffix()
            }
        }

        if (item.timespan === 'duration' && item.duration) {
            return {
                mode: 'text',
                text: `${item.description || ''} (${item.duration}m)`.trim()
            }
        }

        return { mode: 'text', text: item.description || '' }
    }

    if (item.timespan === 'duration' && item.duration) {
        return {
            mode: 'text',
            text: `${item.description || ''} (${item.duration}m)`.trim()
        }
    }

    return { mode: 'text', text: item.description || '' }
}

export function buildScheduleOutputDisplay (item, customPayloads = [], t = (k) => k) {
    const hasTimespan = item?.timespan !== false && item?.timespan !== undefined && item?.timespan !== null

    if (item?.payloadType === 'custom') {
        const startMatch = matchCustomPayload(customPayloads, item.payloadValue)
        const startTitle = startMatch ? getCustomPayloadTitle(startMatch) : t('custom')
        const startLabel = startTitle === 0 ? '0' : (startTitle || t('custom'))

        if (hasTimespan && item.endPayloadValue !== undefined && item.endPayloadValue !== null) {
            const endMatch = matchCustomPayload(customPayloads, item.endPayloadValue)
            const endTitle = endMatch ? getCustomPayloadTitle(endMatch) : t('custom')
            const endLabel = endTitle === 0 ? '0' : (endTitle || t('custom'))
            return {
                kind: 'custom',
                startLabel: String(startLabel),
                startColor: 'blue',
                endLabel: String(endLabel),
                endColor: 'blue'
            }
        }

        return {
            kind: 'custom',
            startLabel: String(startLabel),
            startColor: 'blue'
        }
    }

    if (hasTimespan && item?.payloadType === 'true_false') {
        return {
            kind: 'true_false',
            startLabel: t('true'),
            startColor: 'green',
            endLabel: t('false'),
            endColor: 'red'
        }
    }

    if (item?.payloadValue === true) {
        return {
            kind: 'boolean',
            startLabel: t('true'),
            startColor: 'green'
        }
    }

    if (item?.payloadValue === false) {
        return {
            kind: 'boolean',
            startLabel: t('false'),
            startColor: 'red'
        }
    }

    return {
        kind: 'custom',
        startLabel: t('custom'),
        startColor: 'blue'
    }
}

export function buildFormSummaryPreview (form, {
    use24HourFormat = true,
    solarEvents = [],
    daysOfWeek = [],
    months = [],
    customPayloads = [],
    cronDescription = '',
    t = (k) => k
} = {}) {
    if (!form || typeof form !== 'object') return ''

    const getSolarLabel = (eventKey, offset) => {
        const found = Array.isArray(solarEvents) ? solarEvents.find(e => e.value === eventKey) : null
        const label = found ? found.title : t(eventKey || '')
        const num = Number(offset)
        if (Number.isFinite(num) && num !== 0) {
            const sign = num > 0 ? '+' : ''
            return `${label} (${sign}${num}m)`
        }
        return label
    }

    const formatWeekdays = (days) => {
        if (!Array.isArray(days) || days.length === 0) return ''
        if (days.length >= 7) return t('allDays')
        return formatCompactDaysSuffix(days, daysOfWeek, t)
    }

    const parts = []

    if (form.scheduleType === 'time') {
        if (form.period === 'minutes') {
            parts.push(`${t('intervalMinutes')}: ${form.minutesInterval || '-'}`)
            if (form.timespan === 'duration' && form.duration) {
                parts.push(`${form.duration}m`)
            }
        } else if (form.period === 'hourly') {
            parts.push(`${t('intervalHours')}: ${form.hourlyInterval || '-'}`)
            if (form.timespan === 'duration' && form.duration) {
                parts.push(`${form.duration}m`)
            }
        } else {
            const startStr = formatTime(form.time, use24HourFormat)
            if (form.timespan === 'time' && form.endTime) {
                parts.push(`${startStr} – ${formatTime(form.endTime, use24HourFormat)}`)
            } else if (form.timespan === 'solar' && form.solarEventEnd) {
                parts.push(`${startStr} – ${getSolarLabel(form.solarEventEnd, form.offsetEnd)}`)
            } else if (startStr) {
                parts.push(startStr)
            }

            if (form.period === 'daily' && Number(form.dailyInterval) > 1) {
                parts.push(t('everyXDays', { count: form.dailyInterval }))
            } else if (form.period === 'daily') {
                const daysStr = formatWeekdays(form.dailyDays)
                if (daysStr) parts.push(daysStr)
            } else if (form.period === 'weekly') {
                const daysStr = formatWeekdays(form.weeklyDays)
                if (daysStr) parts.push(daysStr)
            } else if (form.period === 'monthly' && Array.isArray(form.monthlyDays) && form.monthlyDays.length > 0) {
                parts.push(form.monthlyDays.map(d => d === 'Last' ? t('lastDay') : d).join(', '))
            } else if (form.period === 'yearly') {
                const foundMonth = Array.isArray(months) ? months.find(m => m.value === form.yearlyMonth) : null
                const monthTitle = foundMonth ? foundMonth.title : t(form.yearlyMonth || '')
                if (monthTitle && form.yearlyDay) {
                    parts.push(`${monthTitle} ${form.yearlyDay}`)
                }
            }
        }
    } else if (form.scheduleType === 'solar') {
        const startSolar = getSolarLabel(form.solarEvent, form.offset)
        if (form.timespan === 'solar' && form.solarEventEnd) {
            parts.push(`${startSolar} – ${getSolarLabel(form.solarEventEnd, form.offsetEnd)}`)
        } else if (form.timespan === 'time' && form.solarEventTimespanTime) {
            const clockStr = formatTime(form.solarEventTimespanTime, use24HourFormat)
            if (form.solarEventStart === false) {
                parts.push(`${clockStr} – ${startSolar}`)
            } else {
                parts.push(`${startSolar} – ${clockStr}`)
            }
        } else if (form.timespan === 'duration' && form.duration) {
            parts.push(`${startSolar} (${form.duration}m)`)
        } else {
            parts.push(startSolar)
        }

        const daysStr = formatWeekdays(form.solarDays)
        if (daysStr) parts.push(daysStr)
    } else if (form.scheduleType === 'cron') {
        if (cronDescription && cronDescription !== '-') {
            parts.push(cronDescription)
        } else if (form.cronValue) {
            parts.push(form.cronValue)
        }
        if (form.timespan === 'duration' && form.duration) {
            parts.push(`${form.duration}m`)
        }
    }

    const timespanActive = isTimespanSchedule(form)
    const outputItem = {
        timespan: timespanActive ? form.timespan : false,
        payloadType: form.payloadType,
        payloadValue: form.payloadType === 'custom'
            ? (form.customPayloadStart?.id ?? form.customPayloadStart)
            : form.payloadType,
        endPayloadValue: form.payloadType === 'custom'
            ? (form.customPayloadEnd?.id ?? form.customPayloadEnd)
            : false
    }
    const output = buildScheduleOutputDisplay(outputItem, customPayloads, t)
    if (output.endLabel) {
        parts.push(`${output.startLabel} → ${output.endLabel}`)
    } else if (output.startLabel) {
        parts.push(output.startLabel)
    }

    return parts.filter(Boolean).join(' · ')
}
