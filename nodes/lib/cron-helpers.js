const coordParser = require('coord-parser')
const cronosjs = require('cronosjs-extended')

const { DEFAULT_LOCALE_DATA, PERMITTED_SOLAR_EVENTS } = require('./constants.js')
const {
    formatShortDateTimeWithTZ,
    getCurrentTimezone,
    isDateSequence,
    isNumber,
    isObject,
    parseDateSequence
} = require('./date-utils.js')
const {
    futureMs,
    getDayAbbreviation,
    getMsFormatter,
    getSolarEventName,
    humanizeCron,
    pastMs
} = require('./i18n.js')
const { getSolarTimes } = require('./solar.js')

/**
 * Apply defaults to the cron schedule option object.
 *
 * @param {Object} node - Node configuration.
 * @param {Object} option - Option object to update.
 * @param {number} [optionIndex=0] - Index number for defaults.
 */
function applyOptionDefaults (node, option, optionIndex) {
    if (isObject(option) === false) {
        return
    }
    optionIndex = optionIndex == null ? 0 : optionIndex
    if (!option.expressionType) {
        if (isDateSequence(option.expression)) {
            option.expressionType = 'dates'
        } else {
            option.expressionType = 'cron'
        }
    } else if (['cron', 'dates', 'solar'].indexOf(option.expressionType) < 0) {
        if (option.expressionType === 'sunrise') {
            option.solarEvents = option.solarEvents || 'sunrise'
            option.expressionType = 'solar'
        } else if (option.expressionType === 'sunset') {
            option.solarEvents = option.solarEvents || 'sunset'
            option.expressionType = 'solar'
        } else {
            option.expressionType = 'cron'
        }
    }
    option.topic = option.topic || option.name
    option.payloadType = option.payloadType || option.type
    if (option.payloadType == null && typeof option.payload === 'string' && option.payload.length) {
        option.payloadType = 'str'
    }
    option.payloadType = option.payloadType || 'default'
    delete option.type
    if (option.expressionType === 'cron' && !option.expression) option.expression = '0 * * * * * *'
    if (option.expressionType === 'solar') {
        if (!option.solarType) option.solarType = option.solarEvents ? 'selected' : 'all'
        if (!option.solarEvents) option.solarEvents = 'sunrise,sunset'
        if (!option.location) option.location = node.defaultLocation || ''
        option.locationType = node.defaultLocationType || 'fixed'
    }
    option.locale = node.locale || 'en'
    option.timezone = option.timeZone || option.timezone || node.timeZone || node.timezone || getCurrentTimezone(node)
    option.timeFormat = typeof node.use24HourFormat === 'boolean' ? node.use24HourFormat : true
}

/**
 * Validate schedule task options. Returns true if OK, otherwise throws.
 *
 * @param {Object} opt - Options object to validate.
 * @param {boolean} [permitDefaults=true] - Allow default coercion for typed payloads.
 * @returns {boolean}
 */
function validateOpt (opt, permitDefaults = true) {
    if (!opt) {
        throw new Error('Schedule options are undefined')
    }
    if (!opt.id) {
        throw new Error('Schedule id property missing')
    }
    if (!opt.expressionType || opt.expressionType === 'cron' || opt.expressionType === 'dates') {
        if (!opt.expression) {
            throw new Error(`Schedule '${opt.name}' - expression property missing`)
        }
        let valid = false
        try {
            valid = cronosjs.validate(opt.expression)
            if (valid) { opt.expressionType = 'cron' }
        } catch (error) {
            console.debug(error)
        }
        try {
            if (!valid) {
                valid = isDateSequence(opt.expression)
                if (valid) { opt.expressionType = 'dates' }
            }
        } catch (error) {
            console.debug(error)
        }

        if (!valid) {
            throw new Error(`Schedule '${opt.name}' - expression '${opt.expression}' must be either a cron expression, a date, an a array of dates or a CSV of dates`)
        }
    } else if (opt.expressionType === 'solar') {
        if (!opt.offset) {
            opt.offset = 0
        }
        if (opt.locationType !== 'fixed' && opt.locationType !== 'env') {
            if (!opt.location) {
                throw new Error(`Schedule '${opt.name}' - location property missing`)
            }
        }
        if (opt.solarType !== 'selected' && opt.solarType !== 'all') {
            throw new Error(`Schedule '${opt.name}' - solarType property invalid or mising. Must be either "all" or "selected"`)
        }
        if (opt.solarType === 'selected') {
            if (!opt.solarEvents) {
                throw new Error(`Schedule '${opt.name}' - solarEvents property missing`)
            }

            let solarEvents
            if (typeof opt.solarEvents === 'string') {
                solarEvents = opt.solarEvents.split(',')
            } else if (Array.isArray(opt.solarEvents)) {
                solarEvents = opt.solarEvents
            } else {
                throw new Error(`Schedule '${opt.name}' - solarEvents property is invalid`)
            }
            if (!solarEvents.length) {
                throw new Error(`Schedule '${opt.name}' - solarEvents property is empty`)
            }
            for (let index = 0; index < solarEvents.length; index++) {
                const element = solarEvents[index].trim()
                if (!PERMITTED_SOLAR_EVENTS.includes(element)) {
                    throw new Error(`Schedule '${opt.name}' - solarEvents entry '${element}' is invalid`)
                }
            }
        }
    } else {
        throw new Error(`Schedule '${opt.name}' - invalid schedule type '${opt.expressionType}'. Expected expressionType to be 'cron', 'dates' or 'solar'`)
    }
    if (permitDefaults) {
        opt.payload = ((opt.payload === null || opt.payload === '') && opt.payloadType === 'num') ? 0 : opt.payload
        opt.payload = ((opt.payload === null || opt.payload === '') && opt.payloadType === 'str') ? '' : opt.payload
        opt.payload = ((opt.payload === null || opt.payload === '') && opt.payloadType === 'bool') ? false : opt.payload
    }
    if (opt.payloadType !== 'default' && opt.payload === null) {
        throw new Error(`Schedule '${opt.name}' - payload property missing`)
    }
    const okTypes = ['default', 'flow', 'global', 'str', 'num', 'bool', 'json', 'jsonata', 'bin', 'date', 'env', 'custom']
    // eslint-disable-next-line eqeqeq
    const typeOK = okTypes.find(el => el == opt.payloadType)
    if (!typeOK) {
        throw new Error(`Schedule '${opt.name}' - type property '${opt.payloadType}' is not valid. Must be one of the following... ${okTypes.join(',')}`)
    }
    return true
}

/**
 * Describes a cron, solar, or dates expression.
 */
function _describeExpression (expression, expressionType, timeZone, offset, solarType, solarEvents, time, opts, use24HourFormat = true, locale = null) {
    const now = time ? new Date(time) : new Date()
    opts = opts || {}
    const localeData = opts.localeData || DEFAULT_LOCALE_DATA
    let result = { description: undefined, nextDate: undefined, nextDescription: undefined, prettyNext: localeData.never || 'Never' }
    const cronOpts = timeZone ? { timezone: timeZone } : undefined
    let ds = null
    let dsOk = false
    let exOk = false

    if (solarType === 'all') {
        solarEvents = PERMITTED_SOLAR_EVENTS.join(',')
    }

    if (expressionType === 'solar') {
        const opt = {
            locationType: opts.locationType || opts.defaultLocationType,
            defaultLocationType: opts.defaultLocationType,
            defaultLocation: opts.defaultLocation,
            expressionType,
            location: expression,
            offset: offset || 0,
            name: 'dummy',
            id: 'dummy',
            solarType,
            solarEvents,
            solarDays: opts.solarDays,
            payloadType: 'default',
            payload: ''
        }
        if (validateOpt(opt)) {
            const pos = coordParser(opt.location)
            const parsedOffset = isNumber(opt.offset) ? parseInt(opt.offset) : 0
            const nowOffset = new Date(now.getTime() - parsedOffset * 60000)
            const daysOfWeek = opt?.solarDays || null

            result = getSolarTimes(pos.lat, pos.lon, 0, solarEvents, now, parsedOffset, daysOfWeek, timeZone, use24HourFormat, locale)
            // eslint-disable-next-line eqeqeq
            if (opts.includeSolarStateOffset && parsedOffset != 0) {
                const ssOffset = getSolarTimes(pos.lat, pos.lon, 0, solarEvents, nowOffset, 0, daysOfWeek, timeZone, use24HourFormat, locale)
                result.solarStateOffset = ssOffset.solarState
            }
            result.offset = parsedOffset
            result.now = now
            result.nowOffset = nowOffset
            ds = parseDateSequence(result.eventTimes.map((event) => event.timeOffset))
            dsOk = ds && ds.isDateSequence
            result.valid = dsOk
        }
    } else {
        if (expressionType === 'cron' || expressionType === '') {
            exOk = cronosjs.validate(expression)
            result.valid = exOk
        } else {
            ds = parseDateSequence(expression)
            dsOk = ds.isDateSequence
            result.valid = dsOk
        }
        if (!exOk && !dsOk) {
            result.description = 'Invalid expression'
            result.valid = false
            return result
        }
    }

    if (dsOk) {
        const task = ds.task
        const dates = ds.dates
        const dsFutureDates = dates.filter(d => d >= now)
        const dsLastDates = dates.filter(d => d <= now)
        const count = dsFutureDates ? dsFutureDates.length : 0
        result.description = 'Date sequence with fixed dates'

        if (task && task._sequence && count) {
            result.nextDate = dsFutureDates[0]
            result.previousDate = dsLastDates[dsLastDates.length - 1]
            const ms = result.nextDate.valueOf() - now.valueOf()
            const msLast = result.previousDate ? now.valueOf() - result.previousDate.valueOf() : 0

            result.prettyNext = (result.nextEvent ? getSolarEventName(result.nextEvent, localeData) + ' ' : '') + futureMs(ms, localeData)
            result.prettyPrevious = msLast > 0 ? (result.lastEvent ? getSolarEventName(result.lastEvent, localeData) + ' ' : '') + pastMs(msLast, localeData) : localeData.never
            if (expressionType === 'solar') {
                if (solarType === 'all') {
                    result.description = 'All Solar Events'
                } else {
                    const solarEventsArray = solarEvents.split(',')
                    const events = solarEventsArray.map(event => getSolarEventName(event, localeData)).join(', ')
                    result.description = events + ((opts.solarDays && opts.solarDays.length) ? ', ' + opts.solarDays.map(day => getDayAbbreviation(day, localeData)).join(', ') : '')
                }
            } else {
                if (count === 1) {
                    result.description = 'One time at ' + formatShortDateTimeWithTZ(result.nextDate, timeZone, use24HourFormat, locale)
                } else {
                    result.description = count + ' Date Sequences starting at ' + formatShortDateTimeWithTZ(result.nextDate, timeZone, use24HourFormat, locale)
                }
                result.nextDates = dsFutureDates.slice(0, 5)
                result.prevDates = dsLastDates.slice(-5)
            }
        }
    }

    if (exOk) {
        const ex = cronosjs.CronosExpression.parse(expression, cronOpts)
        const next = ex.nextDate(now)
        const nowPlus = new Date(now.getTime() + 1000)
        const previous = ex.previousDate(nowPlus, false)
        if (next) {
            const ms = next.valueOf() - now.valueOf()
            result.prettyNext = (result.nextEvent ? getSolarEventName(result.nextEvent, localeData) + ' ' : '') + futureMs(ms, localeData)
        }
        try {
            result.nextDates = ex.nextNDates(now, 5)
        } catch (error) {
            console.debug(error)
        }
        if (previous) {
            const msLast = now.valueOf() - previous.valueOf()
            result.prettyPrevious = pastMs(msLast, localeData)
            try {
                result.prevDates = ex.previousNDates(nowPlus, 5)
            } catch (error) {
                console.debug(error)
            }
        }

        result.description = humanizeCron(expression, locale, use24HourFormat)
        result.nextDate = next
        result.previousDate = previous
    }
    return result
}

/**
 * Exports a schedule object by filtering out undefined properties.
 *
 * @param {Object} schedule - Schedule object.
 * @returns {Object}
 */
function exportSchedule (schedule) {
    const {
        id,
        name,
        topic,
        enabled,
        scheduleType,
        period,
        time,
        endTime,
        duration,
        timespan,
        minutesInterval,
        hourlyInterval,
        dailyInterval,
        startDate,
        days,
        month,
        solarEvent,
        offset,
        solarDays,
        solarEventEnd,
        offsetEnd,
        solarEventStart,
        solarEventTimespanTime,
        startCronExpression,
        primaryTaskId,
        endTaskId,
        payloadType,
        payloadValue,
        endPayloadValue,
        isDynamic,
        isStatic
    } = schedule

    return Object.fromEntries(
        Object.entries({
            id,
            name,
            topic,
            enabled,
            scheduleType,
            period,
            time,
            endTime,
            duration,
            timespan,
            minutesInterval,
            hourlyInterval,
            dailyInterval,
            startDate,
            days,
            month,
            solarEvent,
            offset,
            solarDays,
            solarEventEnd,
            offsetEnd,
            solarEventStart,
            solarEventTimespanTime,
            startCronExpression,
            primaryTaskId,
            endTaskId,
            payloadType,
            payloadValue,
            endPayloadValue,
            isDynamic,
            isStatic
        }).filter(([, value]) => value !== undefined)
    )
}

function isTaskFinished (_task) {
    if (!_task) return true
    return _task.node_limit ? _task.node_count >= _task.node_limit : false
}

/**
 * Retrieves the status of a given task, including scheduling details and execution state.
 *
 * @param {Object} node - Node object.
 * @param {Object} task - Task object.
 * @param {Object} opts - Additional evaluation options.
 * @param {boolean} [getNextDates=false] - Whether to include future/past dates.
 * @returns {Object}
 */
function getTaskStatus (node, task, opts, getNextDates = false) {
    opts = opts || {}
    opts.locationType = node.defaultLocationType
    opts.defaultLocation = node.defaultLocation
    opts.defaultLocationType = node.defaultLocationType
    opts.solarDays = task.node_opt?.solarDays || null
    opts.date = task.node_opt?.date || null
    opts.localeData = node.localeData || DEFAULT_LOCALE_DATA
    const sol = task.node_expressionType === 'solar'
    const exp = sol ? task.node_location : task.node_expression
    const h = _describeExpression(exp, task.node_expressionType, node.timeZone, task.node_offset, task.node_solarType, task.node_solarEvents, opts.date, opts, node.use24HourFormat, node.locale)
    let nextDescription = null
    let nextDate = null
    let lastDescription = null
    let lastDate = null
    const running = !isTaskFinished(task)
    if (running) {
        nextDescription = h.prettyNext
        nextDate = sol ? h.nextEventTimeOffset : h.nextDate
        lastDescription = h.prettyPrevious
        lastDate = sol ? h.lastEventTimeOffset : h.previousDate
    }
    let tz = node.timeZone
    let localTZ = ''
    try {
        localTZ = Intl.DateTimeFormat().resolvedOptions().timeZone
        if (!tz) tz = localTZ
    } catch (error) {
        // Ignore Intl resolution failure
    }

    const r = {
        type: task.isDynamic ? 'dynamic' : 'static',
        modified: !!task.modified,
        isRunning: running && task.isRunning,
        count: task.node_count,
        limit: task.node_limit,
        nextDescription,
        lastDescription,
        nextDate: running ? nextDate : null,
        nextDateTZ: running ? formatShortDateTimeWithTZ(nextDate, tz, node.use24HourFormat, node.locale) : null,
        lastDate,
        lastDateTZ: lastDate ? formatShortDateTimeWithTZ(lastDate, tz, node.use24HourFormat, node.locale) : null,
        timeZone: tz,
        serverTime: new Date(),
        serverTimeZone: localTZ,
        description: h.description
    }
    if (getNextDates && h.nextDates && h.nextDates.length) {
        r.nextDates = h.nextDates.map(dateString => {
            const date = new Date(dateString)
            return formatShortDateTimeWithTZ(date, node.timeZone, node.use24HourFormat, node.locale)
        })
    }
    if (getNextDates && h.prevDates && h.prevDates.length) {
        r.lastDates = h.prevDates.map(dateString => {
            const date = new Date(dateString)
            return formatShortDateTimeWithTZ(date, node.timeZone, node.use24HourFormat, node.locale)
        })
    }
    if (sol) {
        r.solarState = h.solarState
        if (h.offset) r.solarStateOffset = h.solarStateOffset
        r.solarTimes = running ? h.eventTimes : null
        r.nextDescription = running ? nextDescription : null
    }
    return r
}

function calculateDuration (start, end) {
    if (start && end) {
        return new Date(end) - new Date(start)
    }
    return 0
}

function mapSolarDescription (description, localeData) {
    return description
        .split(' ')
        .map(word => PERMITTED_SOLAR_EVENTS.includes(word) ? getSolarEventName(word, localeData) : word)
        .join(' ')
}

function buildTaskStatus (node, taskObj, getNextDates, includeTask) {
    const task = taskObj.task
    const status = getTaskStatus(node, task, { includeSolarStateOffset: true }, getNextDates)
    const {
        nextDateTZ: nextLocal,
        nextDate,
        lastDateTZ: lastLocal,
        lastDate,
        nextDescription,
        nextDates,
        lastDescription,
        lastDates,
        description
    } = status

    let finalNextDescription = nextDescription || 'Never'
    let finalLastDescription = lastDescription || 'Never'

    if (task.node_expressionType === 'solar') {
        finalNextDescription = mapSolarDescription(finalNextDescription, node.localeData)
        finalLastDescription = mapSolarDescription(finalLastDescription, node.localeData)
    }

    const result = {
        description,
        nextLocal,
        nextDescription: finalNextDescription,
        nextDate,
        nextDates,
        lastLocal,
        lastDescription: finalLastDescription,
        lastDate,
        lastDates
    }
    if (includeTask) {
        result.task = task
    }
    return result
}

function createResetTask (existingTask, preserveFields) {
    const base = preserveFields ? { ...existingTask } : { description: '' }
    return {
        ...base,
        nextLocal: null,
        nextDescription: 'Never',
        nextDate: null,
        nextDates: [],
        lastLocal: null,
        lastDate: null,
        lastDescription: 'Never',
        lastDates: []
    }
}

/**
 * Updates a schedule's next/last status and calculated duration in place.
 *
 * @param {Object} node - Node object.
 * @param {Object} schedule - Schedule object.
 * @param {boolean} [getNextDates=true] - Whether to fetch upcoming dates.
 * @returns {Object}
 */
function updateScheduleNextStatus (node, schedule, getNextDates = true) {
    if (schedule && schedule.enabled) {
        const primaryTaskStatus = schedule.primaryTask?.task
            ? buildTaskStatus(node, schedule.primaryTask, getNextDates, true)
            : null
        const endTaskStatus = schedule.endTask?.task
            ? buildTaskStatus(node, schedule.endTask, getNextDates, true)
            : null

        if (primaryTaskStatus && endTaskStatus) {
            const startUTC = (new Date(primaryTaskStatus.nextDate) >= new Date(endTaskStatus.nextDate))
                ? primaryTaskStatus.lastDate
                : primaryTaskStatus.nextDate

            const calculatedDuration = calculateDuration(startUTC, endTaskStatus.nextDate)
            schedule.calculatedDuration = calculatedDuration
            schedule.calculatedDurationPretty = getMsFormatter(node.locale)(calculatedDuration)
        }

        if (primaryTaskStatus) {
            schedule.primaryTask = { ...schedule.primaryTask, ...primaryTaskStatus }
        }
        if (endTaskStatus) {
            schedule.endTask = { ...schedule.endTask, ...endTaskStatus }
        }
    } else {
        schedule.primaryTask = createResetTask(schedule.primaryTask, true)
        schedule.endTask = createResetTask(schedule.endTask, true)
    }

    return schedule
}

/**
 * Returns a serializable status snapshot for a schedule.
 *
 * @param {Object} node - Node object.
 * @param {Object} schedule - Schedule object.
 * @param {boolean} [getNextDates=true] - Whether to fetch upcoming dates.
 * @returns {Object}
 */
function getScheduleStatus (node, schedule, getNextDates = true) {
    if (schedule && schedule.enabled) {
        const primaryTaskStatus = schedule.primaryTask?.task
            ? buildTaskStatus(node, schedule.primaryTask, getNextDates, false)
            : createResetTask(schedule.primaryTask, false)
        const endTaskStatus = schedule.endTask?.task
            ? buildTaskStatus(node, schedule.endTask, getNextDates, false)
            : createResetTask(schedule.endTask, false)
        let calculatedDuration = null
        let calculatedDurationPretty = null

        if (primaryTaskStatus && endTaskStatus && primaryTaskStatus.nextDate && endTaskStatus.nextDate) {
            const startUTC = (new Date(primaryTaskStatus.nextDate) >= new Date(endTaskStatus.nextDate))
                ? primaryTaskStatus.lastDate
                : primaryTaskStatus.nextDate

            calculatedDuration = calculateDuration(startUTC, endTaskStatus.nextDate)
            calculatedDurationPretty = getMsFormatter(node.locale)(calculatedDuration)
        }

        return {
            name: schedule.name,
            enabled: schedule.enabled,
            primaryTask: primaryTaskStatus,
            endTask: endTaskStatus,
            ...(calculatedDuration !== null && { calculatedDuration }),
            ...(calculatedDurationPretty !== null && { calculatedDurationPretty }),
            description: schedule.description,
            ...(schedule.active !== null && { active: schedule.active }),
            ...(schedule.currentStartTime !== null && { currentStartTime: schedule.currentStartTime }),
            count: 0,
            limit: 0,
            timeZone: getCurrentTimezone(node),
            serverTime: new Date(),
            serverTimeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
        }
    }

    return {
        name: schedule.name,
        enabled: false,
        primaryTask: createResetTask(schedule.primaryTask, false),
        endTask: createResetTask(schedule.endTask, false),
        calculatedDuration: null,
        calculatedDurationPretty: null,
        description: schedule.description,
        active: false,
        currentStartTime: null,
        count: 0,
        limit: 0,
        timeZone: getCurrentTimezone(node),
        serverTime: new Date(),
        serverTimeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
    }
}

module.exports = {
    applyOptionDefaults,
    validateOpt,
    _describeExpression,
    exportSchedule,
    isTaskFinished,
    getTaskStatus,
    updateScheduleNextStatus,
    getScheduleStatus
}
