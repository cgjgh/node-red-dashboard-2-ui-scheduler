const {
    PERMITTED_SOLAR_EVENTS,
    allDaysOfWeek,
    allMonths
} = require('./constants.js')
const { getMaxDaysInMonth, isCronLike } = require('./date-utils.js')

function getPayloadAndType (schedule, valueKey, defaultValue) {
    if (schedule?.payloadType === 'custom') {
        return {
            payload: schedule[valueKey] ?? defaultValue,
            payloadType: 'custom'
        }
    } else if (['bool', 'true_false', 'true', 'false', true, false].includes(schedule?.payloadType)) {
        return {
            payload: schedule[valueKey] ?? defaultValue,
            payloadType: 'bool'
        }
    } else {
        return {
            payload: schedule[valueKey] ?? defaultValue,
            payloadType: schedule?.payloadType
        }
    }
}

const customPayloadExists = (node, payloadId) =>
    Array.isArray(node.customPayloads) && node.customPayloads.some(({ id }) => id === payloadId)

const getCustomPayload = (node, payloadId) => {
    if (!Array.isArray(node.customPayloads)) return null
    const found = node.customPayloads.find(({ id }) => id === payloadId)
    return found ? found.value : null
}

const isEqualPayloadValue = (a, b) => {
    if (a === b) return true
    if (a && b && typeof a === 'object' && typeof b === 'object') {
        try {
            return JSON.stringify(a) === JSON.stringify(b)
        } catch (e) {
            return false
        }
    }
    return false
}

const getCustomPayloadId = (node, payloadValue) => {
    if (!Array.isArray(node.customPayloads)) return null
    const found = node.customPayloads.find(({ value }) => isEqualPayloadValue(value, payloadValue))
    return found ? found.id : null
}

const parseCustomPayload = (node, payload) => {
    if (customPayloadExists(node, payload)) {
        return payload
    }
    if (payload && typeof payload === 'object' && typeof payload.id === 'string' && customPayloadExists(node, payload.id)) {
        return payload.id
    }
    return getCustomPayloadId(node, payload) || null
}

function isValidTimeFormat (timeStr) {
    const timePattern = /^(?:[01]\d|2[0-3]):[0-5]\d$/
    return timePattern.test(timeStr)
}

function validateTimeTimespan (RED, nodeOrAllowed, scheduleOrAllowed, maybeAllowed) {
    let node = null
    let schedule = scheduleOrAllowed
    let allowedMessage = maybeAllowed
    if (typeof maybeAllowed === 'undefined') {
        schedule = nodeOrAllowed
        allowedMessage = scheduleOrAllowed
    } else {
        node = nodeOrAllowed
    }

    if (schedule.timespan === 'time') {
        if (!schedule.time || !isValidTimeFormat(schedule.time)) {
            return { valid: false, message: RED._('ui-scheduler.error.startTimeInvalid') }
        }
        if (!schedule.endTime || !isValidTimeFormat(schedule.endTime)) {
            return { valid: false, message: RED._('ui-scheduler.error.endTimeInvalid') }
        }
    } else if (schedule.timespan === 'solar') {
        if (node && (!node.defaultLocation || node.defaultLocation === '')) {
            return { valid: false, message: RED._('ui-scheduler.error.solarLocationRequired') }
        }
        if (!schedule.time || !isValidTimeFormat(schedule.time)) {
            return { valid: false, message: RED._('ui-scheduler.error.startTimeInvalid') }
        }
        if (!schedule.solarEventEnd || !PERMITTED_SOLAR_EVENTS.includes(schedule.solarEventEnd)) {
            return { valid: false, message: RED._('ui-scheduler.error.solarEventEndRequired') }
        }
        if (typeof schedule.offsetEnd !== 'number') {
            return { valid: false, message: RED._('ui-scheduler.error.solarOffsetEndRequired') }
        }
    } else if (schedule.timespan !== false) {
        return {
            valid: false,
            message: RED._('ui-scheduler.error.invalidTimespan', { allowed: allowedMessage })
        }
    }
    return { valid: true }
}

function validateDurationTimespan (RED, schedule, durationErrorMessage) {
    if (schedule.timespan === 'duration') {
        if (typeof schedule.duration !== 'number') {
            return { valid: false, message: RED._(durationErrorMessage) }
        }
    } else if (schedule.timespan !== false) {
        return {
            valid: false,
            message: RED._('ui-scheduler.error.invalidTimespan', { allowed: 'duration or false for minutes/hourly/cron' })
        }
    }
    return { valid: true }
}

function validateCustomPayload (RED, node, schedule) {
    if (schedule.payloadType === 'custom') {
        const startPayload = parseCustomPayload(node, schedule.payloadValue)
        if (startPayload === null) {
            return {
                valid: false,
                invalidPayload: 'start',
                message: RED._('ui-scheduler.error.customOutputRequired', { field: 'start' })
            }
        }

        if (['duration', 'time', 'solar'].includes(schedule.timespan)) {
            const endPayload = parseCustomPayload(node, schedule.endPayloadValue)
            if (endPayload === null) {
                return {
                    valid: false,
                    invalidPayload: 'end',
                    message: RED._('ui-scheduler.error.customOutputRequired', { field: 'end' })
                }
            }
        }
    }
    return { valid: true }
}

function validateSchedule (RED, node, schedule) {
    if (schedule.timespan === null || schedule.timespan === undefined) {
        schedule.timespan = false
    }
    if (!schedule.name || schedule.name.trim() === '') {
        return { valid: false, message: RED._('ui-scheduler.error.scheduleNameRequired') }
    }
    if (!schedule.topic || !node.topics.includes(schedule.topic)) {
        return { valid: false, message: RED._('ui-scheduler.error.topicInvalid') }
    }
    if (!['time', 'solar', 'cron'].includes(schedule.scheduleType)) {
        return { valid: false, message: RED._('ui-scheduler.error.invalidScheduleType') }
    }

    if (schedule.scheduleType === 'time') {
        const validPeriods = ['minutes', 'hourly', 'daily', 'weekly', 'monthly', 'yearly']
        if (!schedule.period || !validPeriods.includes(schedule.period)) {
            return { valid: false, message: RED._('ui-scheduler.error.invalidPeriod') }
        }

        if (schedule.period === 'daily') {
            if (schedule.dailyInterval !== undefined && schedule.dailyInterval !== null) {
                if (!Number.isInteger(schedule.dailyInterval) || schedule.dailyInterval < 1 || schedule.dailyInterval > 365) {
                    return { valid: false, message: 'Daily interval must be an integer between 1 and 365.' }
                }
            }
            if (Number(schedule.dailyInterval) > 1) {
                if (schedule.startDate !== undefined && schedule.startDate !== null && schedule.startDate !== '') {
                    if (typeof schedule.startDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(schedule.startDate)) {
                        return { valid: false, message: 'Start date must be in YYYY-MM-DD format.' }
                    }
                }
                if (!schedule.time || !isValidTimeFormat(schedule.time)) {
                    return { valid: false, message: RED._('ui-scheduler.error.startTimeInvalid') }
                }
            } else {
                if (!Array.isArray(schedule.days) || schedule.days.length === 0) {
                    return { valid: false, message: RED._('ui-scheduler.error.daysRequiredForPeriod', { period: schedule.period }) }
                }
                for (const day of schedule.days) {
                    if (typeof day !== 'string' || !allDaysOfWeek.includes(day)) {
                        return { valid: false, message: RED._('ui-scheduler.error.invalidDay', { day }) }
                    }
                }
            }
            const result = validateTimeTimespan(RED, node, schedule, 'time, solar, or false for daily/weekly')
            if (!result.valid) return result
        } else if (schedule.period === 'weekly') {
            if (!Array.isArray(schedule.days) || schedule.days.length === 0) {
                return { valid: false, message: RED._('ui-scheduler.error.daysRequiredForPeriod', { period: schedule.period }) }
            }
            for (const day of schedule.days) {
                if (typeof day !== 'string' || !allDaysOfWeek.includes(day)) {
                    return { valid: false, message: RED._('ui-scheduler.error.invalidDay', { day }) }
                }
            }
            const result = validateTimeTimespan(RED, node, schedule, 'time, solar, or false for daily/weekly')
            if (!result.valid) return result
        } else if (schedule.period === 'monthly') {
            if (!Array.isArray(schedule.days) || schedule.days.length === 0) {
                return { valid: false, message: RED._('ui-scheduler.error.daysRequiredForPeriod', { period: schedule.period }) }
            }
            for (const day of schedule.days) {
                if (typeof day !== 'number' || day < 1 || day > 31) {
                    return { valid: false, message: RED._('ui-scheduler.error.invalidDayForMonthly', { day }) }
                }
            }
            const result = validateTimeTimespan(RED, node, schedule, 'time, solar, or false for monthly')
            if (!result.valid) return result
        } else if (schedule.period === 'yearly') {
            if (schedule.month === undefined || schedule.month === null) {
                return { valid: false, message: RED._('ui-scheduler.error.monthRequiredForYearly') }
            }
            let monthNumber
            if (typeof schedule.month === 'string') {
                const normalizedMonth = schedule.month.toLowerCase()
                if (!allMonths.includes(normalizedMonth)) {
                    return { valid: false, message: RED._('ui-scheduler.error.invalidMonth') }
                }
                monthNumber = allMonths.indexOf(normalizedMonth) + 1
            } else if (typeof schedule.month === 'number') {
                if (!Number.isInteger(schedule.month) || schedule.month < 1 || schedule.month > 12) {
                    return { valid: false, message: RED._('ui-scheduler.error.invalidMonth') }
                }
                monthNumber = schedule.month
            } else {
                return { valid: false, message: RED._('ui-scheduler.error.invalidMonth') }
            }
            if (typeof schedule.days !== 'number') {
                return { valid: false, message: RED._('ui-scheduler.error.dayNumberRequiredForYearly') }
            }
            const maxDays = getMaxDaysInMonth(monthNumber)
            if (schedule.days < 1 || schedule.days > maxDays) {
                return { valid: false, message: RED._('ui-scheduler.error.invalidDayForYearly', { max: maxDays }) }
            }
            const result = validateTimeTimespan(RED, node, schedule, 'time, solar, or false for yearly')
            if (!result.valid) return result
        } else if (schedule.period === 'minutes') {
            if (typeof schedule.minutesInterval !== 'number') {
                return { valid: false, message: RED._('ui-scheduler.error.minutesIntervalRequired') }
            }
            const result = validateDurationTimespan(RED, schedule, 'ui-scheduler.error.minutesDurationRequired')
            if (!result.valid) return result
        } else if (schedule.period === 'hourly') {
            if (typeof schedule.hourlyInterval !== 'number') {
                return { valid: false, message: RED._('ui-scheduler.error.hourlyIntervalRequired') }
            }
            const result = validateDurationTimespan(RED, schedule, 'ui-scheduler.error.hourlyDurationRequired')
            if (!result.valid) return result
        }
    } else if (schedule.scheduleType === 'solar') {
        if (!node.defaultLocation || node.defaultLocation === '') {
            return { valid: false, message: RED._('ui-scheduler.error.solarLocationRequired') }
        }
        if (!schedule.solarEvent || !PERMITTED_SOLAR_EVENTS.includes(schedule.solarEvent)) {
            return { valid: false, message: RED._('ui-scheduler.error.solarEventRequired') }
        }
        if (typeof schedule.offset !== 'number') {
            return { valid: false, message: RED._('ui-scheduler.error.solarOffsetRequired') }
        }
        if (schedule.timespan === 'duration') {
            if (typeof schedule.duration !== 'number') {
                return { valid: false, message: RED._('ui-scheduler.error.solarDurationRequired') }
            }
        } else if (schedule.timespan === 'time') {
            if (schedule.solarEventStart === null || typeof schedule.solarEventStart !== 'boolean') {
                return { valid: false, message: RED._('ui-scheduler.error.solarTimeDefinitionRequired') }
            }
            if (!schedule.solarEventTimespanTime || !isValidTimeFormat(schedule.solarEventTimespanTime)) {
                return { valid: false, message: RED._('ui-scheduler.error.solarTimeRequired') }
            }
        } else if (schedule.timespan === 'solar') {
            if (!schedule.solarEventEnd || !PERMITTED_SOLAR_EVENTS.includes(schedule.solarEventEnd)) {
                return { valid: false, message: RED._('ui-scheduler.error.solarEventEndRequired') }
            }
            if (typeof schedule.offsetEnd !== 'number') {
                return { valid: false, message: RED._('ui-scheduler.error.solarOffsetEndRequired') }
            }
        } else if (schedule.timespan !== false) {
            return {
                valid: false,
                message: RED._('ui-scheduler.error.invalidTimespan', { allowed: '"time", "duration", "solar", or false for solar' })
            }
        }
        if (schedule.solarDays !== undefined && schedule.solarDays !== null) {
            if (!Array.isArray(schedule.solarDays)) {
                return { valid: false, message: RED._('ui-scheduler.error.invalidDay') }
            }
            for (const day of schedule.solarDays) {
                if (typeof day !== 'string' || !allDaysOfWeek.includes(day)) {
                    return { valid: false, message: RED._('ui-scheduler.error.invalidDay', { day }) }
                }
            }
        }
    } else if (schedule.scheduleType === 'cron') {
        const cronExpr = schedule.cronValue || schedule.startCronExpression
        if (!cronExpr || !isCronLike(cronExpr)) {
            return { valid: false, message: RED._('ui-scheduler.error.cronValidRequired') }
        }
        const result = validateDurationTimespan(RED, schedule, 'ui-scheduler.error.cronDurationRequired')
        if (!result.valid) return result
    }

    if (schedule.payloadType === null || schedule.payloadType === undefined) {
        return { valid: false, message: RED._('ui-scheduler.error.outputValueRequired') }
    }
    if (schedule.timespan === false) {
        if (![true, false, 'custom'].includes(schedule.payloadType)) {
            return {
                valid: false,
                message: RED._('ui-scheduler.error.invalidPayloadTypeForNoTimespan', {
                    allowed: 'true, false, or custom'
                })
            }
        }
    } else if (['duration', 'time', 'solar'].includes(schedule.timespan)) {
        if (!['true_false', 'custom'].includes(schedule.payloadType)) {
            return {
                valid: false,
                message: RED._('ui-scheduler.error.invalidPayloadTypeForTimespan', {
                    allowed: '"true_false" or "custom"'
                })
            }
        }
    }
    const result = validateCustomPayload(RED, node, schedule)
    if (result.valid === false) {
        return { ...result }
    }

    return { valid: true, message: '' }
}

function cleanSchedule (node, schedule, getScheduleIdFn) {
    const scheduleId = getScheduleIdFn ? getScheduleIdFn(node, schedule.name) : schedule.id
    const newSchedule = {
        id: scheduleId,
        name: schedule.name,
        enabled: schedule.enabled,
        topic: schedule.topic,
        scheduleType: schedule.scheduleType
    }

    if (schedule.scheduleType === 'time') {
        newSchedule.period = schedule.period

        if (['daily', 'weekly', 'monthly', 'yearly'].includes(schedule.period)) {
            newSchedule.time = schedule.time
            if (schedule.period === 'daily' && Number(schedule.dailyInterval) > 1) {
                newSchedule.dailyInterval = Number(schedule.dailyInterval)
                if (schedule.startDate) {
                    newSchedule.startDate = schedule.startDate
                }
            } else {
                newSchedule.days = schedule.days
            }
            if (schedule.timespan === 'time') {
                newSchedule.timespan = schedule.timespan
                newSchedule.endTime = schedule.endTime
            } else if (schedule.timespan === 'solar') {
                newSchedule.timespan = schedule.timespan
                newSchedule.solarEventEnd = schedule.solarEventEnd
                newSchedule.offsetEnd = schedule.offsetEnd
            } else {
                newSchedule.timespan = false
            }
        }

        if (schedule.period === 'yearly') {
            newSchedule.month = schedule.month ?? schedule.yearlyMonth
        } else if (schedule.period === 'minutes') {
            newSchedule.minutesInterval = schedule.minutesInterval
            if (schedule.timespan === 'duration') {
                newSchedule.timespan = schedule.timespan
                newSchedule.duration = schedule.duration
            } else {
                newSchedule.timespan = false
            }
        } else if (schedule.period === 'hourly') {
            newSchedule.hourlyInterval = schedule.hourlyInterval
            if (schedule.timespan === 'duration') {
                newSchedule.timespan = schedule.timespan
                newSchedule.duration = schedule.duration
            } else {
                newSchedule.timespan = false
            }
        }
    } else if (schedule.scheduleType === 'solar') {
        newSchedule.solarEvent = schedule.solarEvent
        newSchedule.offset = schedule.offset

        if (schedule.timespan === 'duration') {
            newSchedule.timespan = schedule.timespan
            newSchedule.duration = schedule.duration
        } else if (schedule.timespan === 'time') {
            newSchedule.timespan = schedule.timespan
            newSchedule.solarEventStart = schedule.solarEventStart
            newSchedule.solarEventTimespanTime = schedule.solarEventTimespanTime
        } else if (schedule.timespan === 'solar') {
            newSchedule.timespan = schedule.timespan
            newSchedule.solarEventEnd = schedule.solarEventEnd
            newSchedule.offsetEnd = schedule.offsetEnd
        } else {
            newSchedule.timespan = false
        }

        if (
            schedule.solarDays &&
            Array.isArray(schedule.solarDays) &&
            schedule.solarDays.length > 0 &&
            schedule.solarDays.length < 7
        ) {
            newSchedule.solarDays = schedule.solarDays
        }
    } else if (schedule.scheduleType === 'cron') {
        newSchedule.startCronExpression = schedule.cronValue || schedule.startCronExpression
        if (schedule.timespan === 'duration') {
            newSchedule.timespan = schedule.timespan
            newSchedule.duration = schedule.duration
        } else {
            newSchedule.timespan = false
        }
    }

    if (schedule.timespan) {
        newSchedule.payloadType = schedule.payloadType
        if (schedule.payloadType !== 'custom') {
            newSchedule.payloadValue = true
            newSchedule.endPayloadValue = false
        } else {
            newSchedule.payloadValue = parseCustomPayload(node, schedule.payloadValue)
            newSchedule.endPayloadValue = parseCustomPayload(node, schedule.endPayloadValue)
        }
    } else {
        newSchedule.payloadType = schedule.payloadType
        if (schedule.payloadType !== 'custom' && schedule.payloadType !== 'true_false') {
            newSchedule.payloadValue = schedule.payloadType
        } else if (schedule.payloadType === 'custom') {
            newSchedule.payloadValue = parseCustomPayload(node, schedule.payloadValue)
        }
    }
    return newSchedule
}

module.exports = {
    getPayloadAndType,
    customPayloadExists,
    getCustomPayload,
    getCustomPayloadId,
    parseCustomPayload,
    isValidTimeFormat,
    validateTimeTimespan,
    validateDurationTimespan,
    validateCustomPayload,
    validateSchedule,
    cleanSchedule
}
