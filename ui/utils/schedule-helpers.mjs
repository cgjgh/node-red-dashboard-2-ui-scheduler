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

export function sortDaysOfWeek (days) {
    if (!Array.isArray(days)) return []
    return [...days].sort((a, b) => DAY_NAMES.indexOf(a) - DAY_NAMES.indexOf(b))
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
    return (form.scheduleType === 'time' && ['daily', 'weekly', 'monthly', 'yearly'].includes(form.period) && form.timespan === 'time') ||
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

    return {
        scheduleId: null,
        name: newName,
        enabled: true,
        invalid: false,
        topic,
        scheduleType: uiOptions.scheduleType || 'time',
        period: uiOptions.period || 'daily',
        dailyDays: [...DAY_NAMES],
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
        solarDays: [...DAY_NAMES],
        solarShowMore: [],
        solarEventStart: true,
        solarEventTimespanTime: '00:00',
        cronValue: '*/5 * * * *',
        timespan: false,
        duration: 1,
        payloadValue: true,
        payloadType: true,
        customPayloadStart: null,
        customPayloadEnd: null
    }
}

function matchCustomPayload (customPayloads, rawValue) {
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
            const days = getSelectedDays(form)
            if (!days.length) {
                return {
                    alert: true,
                    message: t('daysRequiredForPeriod', { period: form.period })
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
            newSchedule.days = getSelectedDays(form)
            if (form.timespan === 'time') {
                newSchedule.timespan = form.timespan
                newSchedule.endTime = form.endTime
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
