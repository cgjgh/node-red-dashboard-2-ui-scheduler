const { allMonths } = require('./constants.js')
const {
    _describeExpression,
    applyOptionDefaults,
    isTaskFinished
} = require('./cron-helpers.js')
const {
    generateDateSequence,
    generateDayIntervalSequence,
    getCurrentTimezone,
    isCronCompatible
} = require('./date-utils.js')
const { abbreviateDays, humanizeCron } = require('./i18n.js')
const { getPayloadAndType } = require('./validation.js')

function getTask (node, id) {
    const schedule = node.schedules.find(schedule =>
        schedule?.primaryTask?.task?.id === id || schedule?.endTask?.task?.id === id
    )

    if (schedule?.primaryTask?.task?.id === id) {
        return schedule.primaryTask.task
    } else if (schedule?.endTask?.task?.id === id) {
        return schedule.endTask.task
    }

    return null
}

function getSchedule (node, id) {
    return node.schedules.find(schedule => schedule.id === id)
}

function getScheduleByName (node, name) {
    return node.schedules.find(schedule => schedule.name === name)
}

function getScheduleById (node, scheduleId) {
    const schedules = node.schedules || []
    const scheduleIndex = schedules.findIndex(schedule => schedule.id === scheduleId)
    return scheduleIndex !== -1 ? schedules[scheduleIndex] : null
}

function getScheduleId (node, name) {
    if (Array.isArray(node.schedules)) {
        const schedule = node.schedules.find(schedule => schedule.name === name)
        return schedule ? schedule.id : null
    }
    return null
}

function isScheduleEnabled (node, id) {
    const schedule = node.schedules.find(schedule => schedule.id === id)
    return schedule?.enabled || null
}

function scheduleFilterMatch (schedule, filter) {
    if (!schedule) return false
    const { type, topic } = filter
    const isActive = (s) => s.enabled === true
    const isInactive = (s) => s.enabled === false
    const isStatic = (s) => (s.isStatic === true || s.isDynamic === false)
    const isDynamic = (s) => (s.isDynamic === true || s.isStatic === false)
    const isTopicMatch = (s, t) => (t !== null && s.topic === t)

    switch (type) {
    case 'all':
        return true
    case 'static':
        return isStatic(schedule)
    case 'dynamic':
        return isDynamic(schedule)
    case 'topic':
        return isTopicMatch(schedule, topic)
    case 'active':
        return isActive(schedule)
    case 'inactive':
        return isInactive(schedule)
    case 'active-dynamic':
        return isActive(schedule) && isDynamic(schedule)
    case 'active-static':
        return isActive(schedule) && isStatic(schedule)
    case 'inactive-dynamic':
        return isInactive(schedule) && isDynamic(schedule)
    case 'inactive-static':
        return isInactive(schedule) && isStatic(schedule)
    }
    return false
}

function getTasks (node) {
    if (node.schedules) {
        return node.schedules.reduce((tasks, schedule) => {
            if (schedule?.primaryTask?.task) {
                tasks.push(schedule.primaryTask.task)
            }
            if (schedule?.endTask?.task) {
                tasks.push(schedule.endTask.task)
            }
            return tasks
        }, [])
    }
    return []
}

function _deleteTask (task) {
    try {
        task.off('run')
        task.off('ended')
        task.off('started')
        task.off('stopped')
        task.stop()
        task = null
    } catch (error) {
        // Ignore task cleanup errors
    }
}

function deleteAllTasksFromSchedules (node, filter) {
    if (node.schedules) {
        node.schedules.forEach(schedule => {
            let skip = false
            if (filter) skip = (scheduleFilterMatch(schedule, filter) === false)

            if (!skip) {
                try {
                    const primaryTask = schedule?.primaryTask?.task
                    const endTask = schedule?.endTask?.task
                    if (primaryTask) {
                        _deleteTask(primaryTask)
                    }
                    if (endTask) {
                        _deleteTask(endTask)
                    }
                } catch (error) {
                    console.debug('deleteAllTasks', error)
                }
            }
        })
    }
}

function deleteSchedule (node, id) {
    const schedule = getSchedule(node, id)

    if (schedule) {
        const primaryTask = schedule?.primaryTask?.task
        const endTask = schedule?.endTask?.task
        if (primaryTask) {
            _deleteTask(primaryTask)
        }
        if (endTask) {
            _deleteTask(endTask)
        }
        node.schedules = node.schedules.filter(s => s && s.id !== id)
    }
}

function deleteAllSchedules (node, filter) {
    if (node.schedules) {
        node.schedules.forEach(schedule => {
            let skip = false
            if (filter) skip = (scheduleFilterMatch(schedule, filter) === false)
            if (!skip && schedule) {
                deleteSchedule(node, schedule.id)
            }
        })
    }
}

function removeEndTask (node, scheduleId) {
    const schedule = getSchedule(node, scheduleId)

    if (schedule) {
        const endTask = schedule?.endTask?.task
        if (endTask) {
            _deleteTask(endTask)
        }
    }
}

function deleteTask (node, id) {
    const task = getTask(node, id)
    if (task) {
        _deleteTask(task)
    }
}

function startSchedule (node, id) {
    const schedule = getSchedule(node, id)

    if (schedule) {
        if (!schedule.invalid) {
            const primaryTask = schedule?.primaryTask?.task
            const endTask = schedule?.endTask?.task
            if (primaryTask) {
                if (isTaskFinished(primaryTask)) {
                    primaryTask.node_count = 0
                }
                primaryTask.stop()
                primaryTask.start()
            }
            if (endTask) {
                if (isTaskFinished(endTask)) {
                    endTask.node_count = 0
                }
                endTask.stop()
                endTask.start()
            }
        } else {
            node.warn(`Schedule invalid ${id}`)
        }
    } else {
        node.warn(`No schedule found for ${id}`)
    }
}

function startAllSchedules (node, filter) {
    if (node.schedules) {
        node.schedules.forEach(schedule => {
            let skip = false
            if (filter) skip = (scheduleFilterMatch(schedule, filter) === false)
            if (!skip && schedule) {
                startSchedule(node, schedule.id)
            }
        })
    }
}

function stopSchedule (node, id, resetCounter = true) {
    const schedule = getSchedule(node, id)

    if (schedule) {
        const primaryTask = schedule?.primaryTask?.task
        const endTask = schedule?.endTask?.task
        if (primaryTask) {
            primaryTask.stop()
            if (resetCounter) { primaryTask.node_count = 0 }
        }
        if (endTask) {
            endTask.stop()
            if (resetCounter) { endTask.node_count = 0 }
        }
    } else {
        node.warn(`No schedule found for ${id}`)
    }
}

function stopAllSchedules (node, resetCounter, filter) {
    if (node.schedules) {
        node.schedules.forEach(schedule => {
            let skip = false
            if (filter) skip = (scheduleFilterMatch(schedule, filter) === false)
            if (!skip && schedule) {
                stopSchedule(node, schedule.id, resetCounter)
            }
        })
    }
}

function generateUiSchedule (schedule) {
    const uiSchedule = {
        ...schedule,
        primaryTask: schedule.primaryTask ? { ...schedule.primaryTask } : undefined,
        endTask: schedule.endTask ? { ...schedule.endTask } : undefined
    }

    delete uiSchedule.primaryTask?.task
    delete uiSchedule.endTask?.task

    return uiSchedule
}

function getUiSchedules (base, node) {
    return base.stores.state.getProperty(node.id, 'schedules') || []
}

function updateUISchedules (base, node, emitEvent = true) {
    const schedules = node.schedules || []
    const uiSchedules = schedules.map(schedule => generateUiSchedule(schedule))
    base.stores.state.set(base, node, null, 'schedules', uiSchedules)
    if (emitEvent) {
        const m = { ui_update: { schedules: uiSchedules } }
        base.emit('msg-input:' + node.id, m, node)
    }
    return uiSchedules
}

function updateSchedules (base, node, schedules = null) {
    if (schedules) {
        node.schedules = schedules
    }
    updateUISchedules(base, node)
}

function updateSchedule (base, node, schedule, emitEvent = true, eventName = 'update') {
    const { id } = schedule
    if (!id) {
        console.error("The updated object must have an 'id' property.")
        return
    }

    const index = node.schedules.findIndex(sch => sch.id === id)
    if (index !== -1) {
        node.schedules[index] = { ...node.schedules[index], ...schedule }
    } else {
        console.error(`Schedule with id ${id} not found.`)
        return
    }

    const uiSchedules = updateUISchedules(base, node)
    if (emitEvent) {
        const m = { ui_update: { schedules: uiSchedules }, event: eventName }
        base.emit('msg-input:' + node.id, m, node)
    }
}

function emitUiUpdate (base, node, uiSchedules, eventType) {
    const updateMessage = {
        ui_update: { schedules: uiSchedules },
        event: eventType
    }
    base.emit(`msg-input:${node.id}`, updateMessage, node)
}

function getNextSchedule (node) {
    if (node && node.schedules && Array.isArray(node.schedules)) {
        const now = new Date()
        let closestSchedule = null
        let closestTimeDifference = Infinity

        node.schedules.forEach(schedule => {
            if (schedule && schedule.primaryTask && schedule.primaryTask.nextDate) {
                const nextDate = new Date(schedule.primaryTask.nextDate)

                if (nextDate > now) {
                    const timeDifference = nextDate - now
                    if (timeDifference < closestTimeDifference) {
                        closestTimeDifference = timeDifference
                        closestSchedule = schedule
                    }
                }
            }
        })

        return closestSchedule
    }

    return null
}

function getNextScheduleTask (node) {
    if (node.schedules && Array.isArray(node.schedules)) {
        const now = new Date()
        let closestSchedule = null
        let closestTimeDifference = Infinity
        let taskType = ''

        node.schedules.forEach(schedule => {
            if (schedule.primaryTask && schedule.primaryTask.nextDate) {
                const primaryTaskNextDate = new Date(schedule.primaryTask.nextDate)

                if (primaryTaskNextDate > now) {
                    const primaryTaskTimeDifference = primaryTaskNextDate - now
                    if (primaryTaskTimeDifference < closestTimeDifference) {
                        closestTimeDifference = primaryTaskTimeDifference
                        closestSchedule = schedule
                        taskType = 'primary'
                    }
                }
            }

            if (schedule.endTask && schedule.endTask.nextDate) {
                const endTaskNextDate = new Date(schedule.endTask.nextDate)

                if (endTaskNextDate > now) {
                    const endTaskTimeDifference = endTaskNextDate - now
                    if (endTaskTimeDifference < closestTimeDifference) {
                        closestTimeDifference = endTaskTimeDifference
                        closestSchedule = schedule
                        taskType = 'end'
                    }
                }
            }
        })

        return { schedule: closestSchedule, type: taskType }
    }
    return null
}

function generateSolarDescription (node, cmd) {
    applyOptionDefaults(node, cmd)
    return _describeExpression(
        cmd.location, cmd.expressionType, cmd.timeZone || node.timeZone, cmd.offset,
        cmd.solarType, cmd.solarEvents, cmd.time, { ...cmd, localeData: node.localeData }, node.use24HourFormat, node.locale
    )
}

function generateDescription (node, cmd) {
    return _describeExpression(
        cmd.expression,
        cmd.expressionType,
        cmd.timeZone || node.timeZone,
        cmd.offset,
        cmd.solarType,
        cmd.solarEvents,
        cmd.time,
        { ...cmd, localeData: node.localeData },
        node.use24HourFormat,
        node.locale
    )
}

function generateIntervalDescription (node, interval, unit) {
    if (interval <= 0) {
        throw new Error('Interval must be a positive number.')
    }
    if (unit !== 'minute' && unit !== 'hour') {
        throw new Error('Unit must be either "minute" or "hour".')
    }

    let expression
    if (unit === 'minute') {
        expression = `*/${interval} * * * *`
    } else {
        expression = `0 */${interval} * * *`
    }

    return humanizeCron(expression, node.locale, node.use24HourFormat)
}

function generateScheduleObjectFromNodeOption (RED, node, opt) {
    const convertStringBoolean = (value) => {
        if (value === 'true' || value === true) {
            return true
        } else if (value === 'false' || value === false) {
            return false
        }
        return value
    }
    const commonSchedule = {
        id: opt.id || RED.util.generateId(),
        name: opt.name,
        enabled: opt.enabled !== undefined ? opt.enabled : true,
        topic: opt.topic,
        payloadValue: convertStringBoolean(opt.payload),
        payloadType: opt.payloadType,
        isStatic: true
    }

    switch (opt.expressionType) {
    case 'cron':
        return {
            ...commonSchedule,
            scheduleType: 'cron',
            startCronExpression: opt.expression,
            description: generateDescription(node, opt).description
        }
    case 'solar':
        return {
            ...commonSchedule,
            scheduleType: 'solar',
            solarEvent: opt.solarEvents,
            offset: opt.offset,
            description: generateSolarDescription(node, opt).description
        }
    case 'dates':
        return {
            ...commonSchedule,
            scheduleType: 'dates',
            expression: opt.expression,
            description: generateDescription(node, opt).description
        }
    default:
        return null
    }
}

function generateTaskCmd (RED, node, schedule) {
    if (!schedule) {
        console.error('Schedule is undefined or null')
        return null
    }

    let cmd = null
    const { payload: startPayload, payloadType: startPayloadType } =
        getPayloadAndType(schedule, 'payloadValue', true)

    function createCommand (expression, expressionType, additionalOptions = {}) {
        const command = {
            command: 'add',
            scheduleId: schedule.id,
            id:
                (schedule.primaryTask && schedule.primaryTask.id) ||
                schedule.primaryTaskId ||
                RED.util.generateId(),
            topic: schedule.topic,
            expression,
            expressionType,
            payload: startPayload,
            payloadType: startPayloadType,
            dontStartTheTask: !schedule.enabled,
            isDynamic: schedule.isDynamic || !schedule.isStatic,
            isStatic: schedule.isStatic,
            primary: true,
            ...additionalOptions
        }
        applyOptionDefaults(node, command)
        return command
    }

    if (schedule.scheduleType === 'time') {
        let startCronExpression = ''
        let expressionType = 'cron'
        let selfRenew = false

        switch (schedule.period) {
        case 'minutes': {
            if (isCronCompatible(schedule.minutesInterval, 'minute')) {
                startCronExpression = `*/${schedule.minutesInterval} * * * *`
            } else {
                expressionType = 'dates'
                selfRenew = true
                startCronExpression = generateDateSequence(schedule.minutesInterval, 'minute', 'both', 10)
            }
            if (schedule.timespan !== 'duration') {
                removeEndTask(node, schedule.id)
            }
            break
        }
        case 'hourly': {
            if (isCronCompatible(schedule.hourlyInterval, 'hour')) {
                startCronExpression = `0 */${schedule.hourlyInterval} * * *`
            } else {
                expressionType = 'dates'
                selfRenew = true
                startCronExpression = generateDateSequence(schedule.hourlyInterval, 'hour', 'both', 10)
            }
            if (schedule.timespan !== 'duration') {
                removeEndTask(node, schedule.id)
            }
            break
        }
        case 'daily': {
            if (Number(schedule.dailyInterval) > 1) {
                expressionType = 'dates'
                selfRenew = true
                startCronExpression = generateDayIntervalSequence(
                    Number(schedule.dailyInterval),
                    schedule.time,
                    getCurrentTimezone(node),
                    schedule.startDate || null,
                    5,
                    10
                )
            } else {
                const dailyDays = schedule.days.length === 7
                    ? '*'
                    : schedule.days.map((day) => day.substring(0, 3).toUpperCase()).join(',')
                const [hour, minute] = schedule.time.split(':')
                startCronExpression = `0 ${minute} ${hour} * * ${dailyDays}`
            }
            if (schedule.timespan !== 'time' && schedule.timespan !== 'solar') {
                removeEndTask(node, schedule.id)
            }
            break
        }
        case 'weekly': {
            const weeklyDays = schedule.days.map((day) => day.substring(0, 3).toUpperCase()).join(',')
            const [hour, minute] = schedule.time.split(':')
            startCronExpression = `0 ${minute} ${hour} * * ${weeklyDays}`
            if (schedule.timespan !== 'time' && schedule.timespan !== 'solar') {
                removeEndTask(node, schedule.id)
            }
            break
        }
        case 'monthly': {
            const hasLastDay = schedule.days.includes('Last')
            const otherDays = schedule.days.filter((day) => day !== 'Last').join(',')
            const monthlyDays = hasLastDay ? (otherDays ? `${otherDays},L` : 'L') : otherDays
            const [hour, minute] = schedule.time.split(':')
            startCronExpression = `0 ${minute} ${hour} ${monthlyDays} * *`
            if (schedule.timespan !== 'time' && schedule.timespan !== 'solar') {
                removeEndTask(node, schedule.id)
            }
            break
        }
        case 'yearly': {
            const [hour, minute] = schedule.time.split(':')
            const monthStr = typeof schedule.month === 'number' ? allMonths[schedule.month - 1] : schedule.month
            startCronExpression = `0 ${minute} ${hour} ${schedule.days} ${monthStr.substring(0, 3).toUpperCase()} *`
            if (schedule.timespan !== 'time' && schedule.timespan !== 'solar') {
                removeEndTask(node, schedule.id)
            }
            break
        }
        default:
            startCronExpression = '0 0 31 2 ? *'
        }

        if (startCronExpression) {
            const startCmd = createCommand(startCronExpression, expressionType, {
                ...(selfRenew ? { selfRenew } : {})
            })

            let description = ''
            if (expressionType === 'dates' && (schedule.period === 'minutes' || schedule.period === 'hourly')) {
                const interval = schedule.period === 'hourly' ? schedule.hourlyInterval : schedule.minutesInterval
                const unit = schedule.period === 'hourly' ? 'hour' : 'minute'
                description = generateIntervalDescription(node, interval, unit)
            } else if (expressionType === 'dates' && schedule.period === 'daily' && Number(schedule.dailyInterval) > 1) {
                const [hStr, mStr] = String(schedule.time || '00:00').split(':')
                let timeLabel
                if (node.use24HourFormat !== false) {
                    timeLabel = `${String(hStr).padStart(2, '0')}:${String(mStr).padStart(2, '0')}`
                } else {
                    const h = Number(hStr)
                    const suffix = h >= 12 ? 'PM' : 'AM'
                    timeLabel = `${h % 12 || 12}:${String(mStr).padStart(2, '0')} ${suffix}`
                }
                description = `Every ${schedule.dailyInterval} days, ${timeLabel}`
            } else {
                description = generateDescription(node, startCmd).description
            }
            schedule.description = abbreviateDays(description, node.localeData)
            cmd = startCmd
        } else {
            console.error('Invalid startCronExpression', startCronExpression)
        }
    } else if (schedule.scheduleType === 'solar') {
        if (schedule.timespan === false) {
            removeEndTask(node, schedule.id)
        }
        if (schedule.timespan === false || schedule.timespan === 'duration' || schedule.solarEventStart === true) {
            const solarCmd = createCommand(null, 'solar', {
                solarType: schedule.solarType || 'selected',
                solarEvents: schedule.solarEvent || schedule.solarEvents,
                solarDays: schedule.solarDays || null,
                offset: schedule.offset,
                locationType: 'fixed'
            })
            schedule.description = generateSolarDescription(node, solarCmd).description
            cmd = solarCmd
        } else if (schedule.timespan === 'solar') {
            const startCmd = createCommand(null, 'solar', {
                solarType: schedule.solarType || 'selected',
                solarEvents: schedule.solarEvent || schedule.solarEvents,
                solarDays: schedule.solarDays || null,
                offset: schedule.offset,
                locationType: 'fixed'
            })

            const { payload: endPayload, payloadType: endPayloadType } =
                getPayloadAndType(schedule, 'endPayloadValue', false)

            const endCmd = createCommand(null, 'solar', {
                id: schedule.endTaskId || RED.util.generateId(),
                solarType: schedule.solarType || 'selected',
                solarEvents: schedule.solarEventEnd,
                solarDays: schedule.solarDays || null,
                offset: schedule.offsetEnd,
                locationType: 'fixed',
                payload: endPayload,
                payloadType: endPayloadType,
                primary: false,
                endSchedule: true,
                command: 'add'
            })
            endCmd.primary = false

            schedule.description = generateSolarDescription(node, startCmd).description + ' - ' + generateSolarDescription(node, endCmd).description
            return [startCmd, endCmd]
        } else if (
            schedule.timespan === 'time' &&
            schedule.solarEventTimespanTime &&
            schedule.solarEventStart === false
        ) {
            const dailyDaysOfWeek =
                !schedule.solarDays || schedule.solarDays.length === 7
                    ? '*'
                    : schedule.solarDays.map((day) => day.substring(0, 3).toUpperCase()).join(',')
            const timeParts = schedule.solarEventTimespanTime.split(':')
            const timeCronExpression = `0 ${timeParts[1]} ${timeParts[0]} * * ${dailyDaysOfWeek}`
            const timeCmd = createCommand(timeCronExpression, 'cron', {
                solarTimespanSchedule: true,
                solarEventStart: schedule.solarEventStart
            })
            const description = generateDescription(node, timeCmd).description
            schedule.description = abbreviateDays(description, node.localeData)
            cmd = timeCmd
        }
    } else if (schedule.scheduleType === 'cron') {
        if (schedule.startCronExpression) {
            const cronCmd = createCommand(schedule.startCronExpression, 'cron')
            const description = generateDescription(node, cronCmd).description
            schedule.description = abbreviateDays(description, node.localeData)
            cmd = cronCmd
        } else {
            console.error('Invalid startCronExpression', schedule.startCronExpression)
        }
        if (schedule.timespan === false) {
            removeEndTask(node, schedule.id)
        }
    } else if (schedule.scheduleType === 'dates') {
        const datesCmd = {
            command: 'add',
            scheduleId: schedule.id,
            id:
                (schedule.primaryTask && schedule.primaryTask.id) ||
                schedule.primaryTaskId ||
                RED.util.generateId(),
            topic: schedule.topic,
            expression: schedule.expression,
            expressionType: 'dates',
            payload: startPayload,
            payloadType: schedule.payloadType || startPayloadType,
            dontStartTheTask: !schedule.enabled,
            isDynamic: schedule.isDynamic || !schedule.isStatic,
            isStatic: schedule.isStatic,
            primary: true
        }
        applyOptionDefaults(node, datesCmd)
        const description = generateDescription(node, datesCmd).description
        schedule.description = abbreviateDays(description, node.localeData)
        cmd = datesCmd
        if (schedule.timespan === false) {
            removeEndTask(node, schedule.id)
        }
    }

    return cmd
}

function generateSendMsg (node, msg, type, index) {
    const outputCount = node.outputs
    const fanOut = node.fanOut
    const hasScheduleOutputPin = !!((node.commandResponseMsgOutput === 'output2' || fanOut))
    let outputPinIndex = 0
    const cmdOutputPin = 0
    if (fanOut) {
        outputPinIndex = index > -1 ? index + 1 : 0
    }
    if (!fanOut && hasScheduleOutputPin) {
        outputPinIndex = 1
    }

    let idx = 0
    switch (type) {
    case 'static':
    case 'dynamic':
        idx = outputPinIndex
        break
    case 'command-response':
        idx = cmdOutputPin
        break
    }
    const arr = Array(outputCount || (idx + 1))
    arr.fill(null)
    arr[idx] = msg
    return arr
}

module.exports = {
    getTask,
    getSchedule,
    getScheduleByName,
    getScheduleById,
    getScheduleId,
    isScheduleEnabled,
    scheduleFilterMatch,
    getTasks,
    _deleteTask,
    deleteAllTasksFromSchedules,
    deleteSchedule,
    deleteAllSchedules,
    removeEndTask,
    deleteTask,
    startSchedule,
    startAllSchedules,
    stopSchedule,
    stopAllSchedules,
    generateUiSchedule,
    getUiSchedules,
    updateUISchedules,
    updateSchedules,
    updateSchedule,
    emitUiUpdate,
    getNextSchedule,
    getNextScheduleTask,
    generateSolarDescription,
    generateDescription,
    generateIntervalDescription,
    generateScheduleObjectFromNodeOption,
    generateTaskCmd,
    generateSendMsg
}
