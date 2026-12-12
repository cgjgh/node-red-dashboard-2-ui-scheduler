const { TZDate } = require('@date-fns/tz')
const cronosjs = require('cronosjs-extended')
const { addHours, addMinutes, startOfYear } = require('date-fns')

const { allDaysOfWeek, allMonths } = require('./constants.js')

/**
 * Determine if a variable is a number.
 *
 * @param {string|number} n - The string or number to test.
 * @returns {boolean}
 */
function isNumber (n) {
    return !isNaN(parseFloat(n)) && isFinite(n)
}

/**
 * Determine if a variable is a valid object.
 *
 * @param {*} o - The variable to test.
 * @returns {boolean}
 */
function isObject (o) {
    return (typeof o === 'object' && o !== null)
}

/**
 * Determine if a variable is a valid date.
 *
 * @param {*} d - The variable to test.
 * @returns {boolean}
 */
function isValidDateObject (d) {
    return d instanceof Date && !isNaN(d)
}

/**
 * Determine if a variable is a cron like string.
 *
 * @param {string} expression - The variable to test.
 * @returns {boolean}
 */
function isCronLike (expression) {
    if (typeof expression !== 'string') return false
    if (expression.includes('*')) return true
    const cleaned = expression.replace(/\s\s+/g, ' ')
    const spaces = cleaned.split(' ')
    return spaces.length >= 4 && spaces.length <= 6
}

/**
 * Returns the maximum number of days in the specified month (using a leap year for February).
 *
 * @param {number|string} monthInput - Month number (1-12) or month name.
 * @returns {number}
 */
function getMaxDaysInMonth (monthInput) {
    let month = 0
    if (typeof monthInput === 'number' && Number.isInteger(monthInput)) {
        month = monthInput
    } else if (typeof monthInput === 'string') {
        const idx = allMonths.indexOf(monthInput.toLowerCase())
        if (idx >= 0) month = idx + 1
    }
    if (month < 1 || month > 12) {
        return 0
    }
    return month === 2 ? 29 : new Date(2024, month, 0).getDate()
}

/**
 * Adjusts the time of a given Date object to match a specified timezone.
 *
 * @param {Date} inputDateTime - The original Date object to be adjusted.
 * @param {string} timezone - The IANA timezone identifier to adjust the time to.
 * @param {Array<number>} timeArray - An array containing the hour, minute, and second to set.
 * @returns {TZDate}
 */
function setTimeForTZ (inputDateTime, timezone, timeArray) {
    const inputHour = timeArray[0] || 0
    const inputMinute = timeArray[1] || 0
    const inputSecond = timeArray[2] || 0
    const tzDate = new TZDate(inputDateTime, timezone)

    return new TZDate(
        tzDate.getFullYear(),
        tzDate.getMonth(),
        tzDate.getDate(),
        inputHour,
        inputMinute,
        inputSecond,
        timezone
    )
}

function getCurrentTimezone (node) {
    let tz = node.timeZone
    if (!tz) {
        try {
            tz = Intl.DateTimeFormat().resolvedOptions().timeZone
        } catch (error) {
            return 'UTC'
        }
    }
    return tz
}

/**
 * Formats a given date into a short date-time string with timezone information.
 *
 * @param {string|Date} date - The date to format.
 * @param {string} tz - The timezone identifier.
 * @param {boolean} [use24HourFormat=true] - Whether to use 24-hour format.
 * @param {string} [locale='en'] - The locale string.
 * @returns {string}
 */
function formatShortDateTimeWithTZ (date, tz, use24HourFormat = true, locale = 'en') {
    if (!date) {
        return ''
    }
    let dateString
    const o = {
        locale,
        timeZone: tz || undefined,
        timeZoneName: 'short',
        year: 'numeric',
        month: 'short',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hourCycle: use24HourFormat ? 'h23' : 'h12'
    }
    try {
        dateString = new Intl.DateTimeFormat(locale, o).format(new Date(date))
    } catch (error) {
        dateString = 'Error. Check timezone or locale setting'
    }

    return dateString
}

/**
 * Calculates the next occurrence of a specified weekday from a given start date.
 *
 * @param {string[]} weekdays - Weekday names to search.
 * @param {Date} [startDate=new Date()] - Reference start date.
 * @returns {Date}
 */
function getNextWeekday (weekdays, startDate = new Date(), timezone = null) {
    const start = timezone ? new TZDate(new Date(startDate), timezone) : new Date(startDate)
    const startIndex = start.getDay()
    let minDays = 7

    if (weekdays === null || !Array.isArray(weekdays) || weekdays.length === 0) {
        weekdays = allDaysOfWeek
    }

    weekdays.forEach(day => {
        const dayIndex = allDaysOfWeek.indexOf(day)
        const daysUntilNext = (dayIndex - startIndex + 7) % 7
        if (daysUntilNext < minDays) {
            minDays = daysUntilNext
        }
    })

    if (timezone) {
        const tempNextDate = new TZDate(start.getFullYear(), start.getMonth(), start.getDate() + minDays, 0, 0, 0, timezone)
        if (tempNextDate > start) {
            return tempNextDate
        }
        return new Date(start.getTime() + minDays * 24 * 60 * 60 * 1000)
    }

    const nextDate = new Date(start.getTime() + minDays * 24 * 60 * 60 * 1000)
    const tempNextDate = new Date(nextDate)
    tempNextDate.setHours(0, 0, 0, 0)

    if (tempNextDate > start) {
        return tempNextDate
    }
    return new Date(nextDate)
}

/**
 * Calculates the most recent occurrence of a specified weekday before a given start date.
 *
 * @param {string[]} weekdays - Weekday names to consider.
 * @param {Date} [startDate=new Date()] - Reference start date.
 * @returns {Date}
 */
function getLastWeekday (weekdays, startDate = new Date()) {
    if (!weekdays || !Array.isArray(weekdays) || weekdays.length === 0) {
        weekdays = allDaysOfWeek
    }
    const start = new Date(startDate)
    const startIndex = start.getDay()
    let minDays = 7

    weekdays.forEach(day => {
        const dayIndex = allDaysOfWeek.indexOf(day)
        const daysUntilLast = (startIndex - dayIndex + 7) % 7

        if (daysUntilLast !== 0 && daysUntilLast < minDays) {
            minDays = daysUntilLast
        }
    })

    const lastDate = new Date(start.getTime() - minDays * 24 * 60 * 60 * 1000)
    const tempLastDate = new Date(lastDate)
    tempLastDate.setHours(0, 0, 0, 0)

    if (tempLastDate < new Date()) {
        return tempLastDate
    }
    return new Date(lastDate)
}

/**
 * Calculates the next occurrence of a specified time on or after a given start date.
 *
 * @param {Object} node - Node containing timezone configuration.
 * @param {Date} startDate - Reference start date.
 * @param {string} timeString - Time in 'HH:MM' format.
 * @returns {Date}
 */
function getNextTimeOccurrence (node, startDate, timeString) {
    if (!startDate) startDate = new Date()
    if (!timeString) timeString = '00:00'

    const timeArray = timeString.split(':').map(Number)
    const date = new Date(startDate)
    const tz = getCurrentTimezone(node)
    const adjustedDate = setTimeForTZ(date, tz, timeArray)

    if (adjustedDate <= new Date(startDate)) {
        adjustedDate.setDate(adjustedDate.getDate() + 1)
    }

    return adjustedDate
}

/**
 * Calculates the next occurrences of a time interval from the start of the year.
 *
 * @param {number} interval - Interval between occurrences.
 * @param {string} unit - 'minute' or 'hour'.
 * @param {number} [count=1] - Number of occurrences.
 * @returns {Date[]}
 */
function getNextIntervalOccurrences (interval, unit, count = 1) {
    const now = new Date()
    const anchor = startOfYear(now)

    if (interval <= 0) {
        throw new Error('Interval must be a positive number.')
    }

    const occurrences = []
    if (unit === 'minute') {
        const totalMinutesSinceAnchor = Math.ceil((now - anchor) / (1000 * 60))
        const nextOccurrenceInMinutes = Math.ceil(totalMinutesSinceAnchor / interval) * interval

        for (let i = 0; i < count; i++) {
            occurrences.push(addMinutes(anchor, nextOccurrenceInMinutes + i * interval))
        }
    } else if (unit === 'hour') {
        const totalHoursSinceAnchor = Math.ceil((now - anchor) / (1000 * 60 * 60))
        const nextOccurrenceInHours = Math.ceil(totalHoursSinceAnchor / interval) * interval

        for (let i = 0; i < count; i++) {
            occurrences.push(addHours(anchor, nextOccurrenceInHours + i * interval))
        }
    } else {
        throw new Error('Unit must be either "minute" or "hour".')
    }

    return occurrences
}

/**
 * Generates a sequence of past date occurrences based on a specified interval and unit.
 *
 * @param {number} interval - Interval between occurrences.
 * @param {string} unit - 'minute' or 'hour'.
 * @param {number} [count=1] - Number of past occurrences.
 * @returns {Date[]}
 */
function getPreviousIntervalOccurrences (interval, unit, count = 1) {
    const now = new Date()
    const anchor = startOfYear(now)

    if (interval <= 0) {
        throw new Error('Interval must be a positive number.')
    }

    const occurrences = []
    if (unit === 'minute') {
        const totalMinutesSinceAnchor = Math.floor((now - anchor) / (1000 * 60))
        const lastOccurrenceInMinutes = Math.floor(totalMinutesSinceAnchor / interval) * interval
        for (let i = count - 1; i >= 0; i--) {
            occurrences.push(addMinutes(anchor, lastOccurrenceInMinutes - i * interval))
        }
    } else if (unit === 'hour') {
        const totalHoursSinceAnchor = Math.floor((now - anchor) / (1000 * 60 * 60))
        const lastOccurrenceInHours = Math.floor(totalHoursSinceAnchor / interval) * interval
        for (let i = count - 1; i >= 0; i--) {
            occurrences.push(addHours(anchor, lastOccurrenceInHours - i * interval))
        }
    } else {
        throw new Error('Unit must be either "minute" or "hour".')
    }

    return occurrences
}

/**
 * Determines if a given interval is compatible with cron scheduling.
 *
 * @param {number} interval - Interval to check.
 * @param {string} type - 'minute' or 'hour'.
 * @returns {boolean}
 */
function isCronCompatible (interval, type) {
    if (type === 'minute') {
        return 60 % interval === 0
    } else if (type === 'hour') {
        return 24 % interval === 0
    } else {
        throw new Error("Invalid type. Use 'minute' or 'hour'.")
    }
}

/**
 * Generates a comma-separated ISO date sequence for non-cron intervals.
 *
 * @param {number} interval - Interval between occurrences.
 * @param {string} unit - 'minute' or 'hour'.
 * @param {string} [type='both'] - 'past', 'future', or 'both'.
 * @param {number} [count=1] - Number of occurrences.
 * @returns {string}
 */
function generateDateSequence (interval, unit, type = 'both', count = 1) {
    if (interval <= 0 || count <= 0) {
        throw new Error('Interval and count must be positive numbers.')
    }

    let pastOccurrences = []
    let futureOccurrences = []

    if (type === 'past' || type === 'both') {
        pastOccurrences = getPreviousIntervalOccurrences(interval, unit, type === 'both' ? 5 : count)
    }
    if (type === 'future' || type === 'both') {
        futureOccurrences = getNextIntervalOccurrences(interval, unit, count)
    }

    const allOccurrences = [...pastOccurrences, ...futureOccurrences]
    return allOccurrences.map((date) => date.toISOString()).join(', ')
}

/**
 * Parses a given expression to determine if it represents a valid date sequence.
 *
 * @param {string|Array} expression - Comma-separated date string or array of dates.
 * @returns {Object}
 */
function parseDateSequence (expression) {
    const result = { isDateSequence: false, expression }
    let dates = expression
    if (typeof expression === 'string') {
        const spl = expression.split(',')
        for (let index = 0; index < spl.length; index++) {
            spl[index] = spl[index].trim()
            if (isCronLike(spl[index])) {
                return result
            }
        }
        dates = spl.map(x => {
            if (isNumber(x)) {
                x = parseInt(x)
            }
            return new Date(x)
        })
    }
    const ds = new cronosjs.CronosTask(dates)
    if (ds && ds._sequence) {
        result.dates = ds._sequence._dates
        result.task = ds
        result.isDateSequence = true
    }
    return result
}

/**
 * Tests if a string or array of date-like items is a date or date sequence.
 *
 * @param {string|Array} data - An array of date-like entries or a CSV string of dates.
 * @returns {boolean}
 */
function isDateSequence (data) {
    try {
        const ds = parseDateSequence(data)
        return Boolean(ds && ds.isDateSequence)
    } catch (error) {
        return false
    }
}

function generateDayIntervalSequence (intervalDays, timeString, timeZone, anchorDateStr = null, pastCount = 5, futureCount = 10, now = new Date()) {
    const interval = Number(intervalDays)
    if (!Number.isInteger(interval) || interval < 1) {
        throw new Error('Daily interval must be a positive integer.')
    }

    const [hour, minute] = String(timeString || '00:00').split(':').map(Number)
    const tz = timeZone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
    const nowTz = new TZDate(now, tz)

    let anchorY = nowTz.getFullYear()
    let anchorM = nowTz.getMonth() + 1
    let anchorD = nowTz.getDate()
    if (typeof anchorDateStr === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(anchorDateStr)) {
        const parts = anchorDateStr.split('-').map(Number)
        anchorY = parts[0]
        anchorM = parts[1]
        anchorD = parts[2]
    }

    const buildOccurrence = (k) => new TZDate(anchorY, anchorM - 1, anchorD + k * interval, hour, minute, 0, tz)

    const nowDayUtc = Math.floor(Date.UTC(nowTz.getFullYear(), nowTz.getMonth(), nowTz.getDate()) / 86400000)
    const anchorDayUtc = Math.floor(Date.UTC(anchorY, anchorM - 1, anchorD) / 86400000)
    let k = Math.floor((nowDayUtc - anchorDayUtc) / interval)

    while (buildOccurrence(k) <= now) {
        k++
    }
    while (buildOccurrence(k - 1) > now) {
        k--
    }

    const allOccurrences = []
    for (let i = k - pastCount; i < k + futureCount; i++) {
        allOccurrences.push(buildOccurrence(i))
    }
    return allOccurrences.map(d => new Date(d.getTime()).toISOString()).join(', ')
}

module.exports = {
    isNumber,
    isObject,
    isValidDateObject,
    isCronLike,
    getMaxDaysInMonth,
    setTimeForTZ,
    getCurrentTimezone,
    formatShortDateTimeWithTZ,
    getNextWeekday,
    getLastWeekday,
    getNextTimeOccurrence,
    getNextIntervalOccurrences,
    getPreviousIntervalOccurrences,
    isCronCompatible,
    generateDateSequence,
    generateDayIntervalSequence,
    parseDateSequence,
    isDateSequence
}
