const cronosjs = require('cronosjs-extended')

const {
    applyOptionDefaults,
    exportSchedule,
    getScheduleStatus,
    isTaskFinished,
    updateScheduleNextStatus,
    validateOpt
} = require('./cron-helpers.js')
const {
    formatShortDateTimeWithTZ,
    getNextTimeOccurrence,
    isCronCompatible,
    isObject,
    isValidDateObject,
    parseDateSequence
} = require('./date-utils.js')
const {
    deleteSchedule,
    deleteTask,
    emitUiUpdate,
    generateSendMsg,
    generateSolarDescription,
    generateTaskCmd,
    getNextScheduleTask,
    getSchedule,
    getScheduleById,
    getTask,
    getTasks,
    getUiSchedules,
    isScheduleEnabled,
    updateSchedule,
    updateSchedules
} = require('./schedule-manager.js')
const { parseSolarTimes } = require('./solar.js')
const { getPayloadAndType } = require('./validation.js')

function isSamePayloadValue (a, b) {
    if (a === b) return true
    if (Buffer.isBuffer(a) && Buffer.isBuffer(b)) {
        return a.equals(b)
    }
    if (a && b && typeof a === 'object' && typeof b === 'object') {
        try {
            return JSON.stringify(a) === JSON.stringify(b)
        } catch (e) {
            return false
        }
    }
    return false
}

function evaluateNodeProperty (RED, value, type, node, msg) {
    return new Promise(function (resolve, reject) {
        RED.util.evaluateNodeProperty(value, type, node, msg, function (e, r) {
            if (e) {
                reject(e)
            } else {
                resolve(r)
            }
        })
    })
}

function createTaskRunner ({ RED, node, base, getPersistence }) {
    const updateNodeNextInfo = (targetNode) => {
        const { schedule, type } = getNextScheduleTask(targetNode)
        if (schedule && type) {
            const indicator = schedule?.isStatic ? 'ring' : 'dot'
            targetNode.nextDate = type === 'primary' ? schedule?.primaryTask?.nextDate : schedule?.endTask?.nextDate
            targetNode.nextEvent = `${schedule.name}-${type === 'primary' ? RED._('ui-scheduler.label.start') : RED._('ui-scheduler.label.end')}`
            targetNode.nextIndicator = indicator
        } else {
            targetNode.nextDate = null
            targetNode.nextEvent = ''
            targetNode.nextIndicator = ''
        }
    }

    function updateNextStatus (targetNode, force) {
        const now = new Date()
        updateNodeNextInfo(targetNode, now)
        if (targetNode.statusUpdatePending === true) {
            if (force) {
                targetNode.statusUpdatePending = false
            } else {
                return
            }
        }

        if (targetNode.schedules && targetNode.schedules.length) {
            const indicator = targetNode.nextIndicator || 'dot'
            if (targetNode.nextDate) {
                const d = formatShortDateTimeWithTZ(targetNode.nextDate, targetNode.timeZone, targetNode.use24HourFormat, targetNode.locale) || 'Never'
                targetNode.status({ fill: 'blue', shape: indicator, text: (targetNode.nextEvent || 'Next') + ': ' + d })
            } else if (targetNode.schedules && targetNode.schedules.length) {
                targetNode.status({ fill: 'grey', shape: indicator, text: 'All stopped' })
            } else {
                targetNode.status({})
            }
        } else {
            targetNode.status({})
        }
    }

    const updateDoneStatus = (targetNode, task) => {
        let indicator = 'dot'
        if (task) {
            indicator = targetNode.nextIndicator || 'dot'
        }
        targetNode.status({ fill: 'green', shape: indicator, text: RED._('ui-scheduler.label.done') + ': ' + formatShortDateTimeWithTZ(Date.now(), targetNode.timeZone, targetNode.use24HourFormat, targetNode.locale) })
        const now = new Date()
        updateNodeNextInfo(targetNode, now)
        const next = targetNode.nextDate ? new Date(targetNode.nextDate).valueOf() : (Date.now() + 5001)
        const msTillNext = next - now
        if (msTillNext > 5000) {
            targetNode.statusUpdatePending = true
            if (targetNode.doneStatusTimer) {
                clearTimeout(targetNode.doneStatusTimer)
            }
            targetNode.doneStatusTimer = setTimeout(function () {
                targetNode.doneStatusTimer = null
                if (!targetNode.closing) {
                    targetNode.statusUpdatePending = false
                    updateNextStatus(targetNode, true)
                }
            }, 4000)
        }
    }

    const sendMsg = async (targetNode, task, cronTimestamp, manualTrigger, intervalTrigger = false) => {
        const schedule = getScheduleById(targetNode, task.scheduleId)
        const msg = { scheduler: {} }
        msg.topic = schedule.topic || task.node_topic
        msg.scheduler.triggerTimestamp = cronTimestamp
        const se = task.node_expressionType === 'solar' ? targetNode.nextEvent : ''
        msg.scheduler.status = getScheduleStatus(targetNode, schedule, true)
        if (se) msg.scheduler.status.solarEvent = se
        msg.scheduler.config = exportSchedule(schedule)
        if (manualTrigger) msg.manualTrigger = true
        if (intervalTrigger) msg.intervalTrigger = true
        msg.scheduledEvent = !msg.manualTrigger
        const taskType = task.isDynamic ? 'dynamic' : 'static'

        const index = targetNode.topics.findIndex(topic => {
            if (schedule.topic) {
                return topic === schedule.topic
            }
            return topic === task.node_topic
        })
        if (index === -1) {
            targetNode.error(`Topic "${schedule.topic || task.node_topic}" not found for ${schedule.name || task.name}`)
        }

        if (!intervalTrigger) {
            const indicator = targetNode.nextIndicator || 'dot'
            targetNode.status({ fill: 'green', shape: indicator, text: 'Schedule Started' })
        }
        try {
            let outputPayload
            if (task.node_payloadType !== 'flow' && task.node_payloadType !== 'global') {
                if ((task.node_payloadType == null && task.node_payload === '') || task.node_payloadType === 'date') {
                    outputPayload = Date.now()
                } else if (task.node_payloadType == null) {
                    outputPayload = task.node_payload
                } else if (task.node_payloadType === 'none') {
                    outputPayload = ''
                } else if (task.node_payloadType === 'json' && isObject(task.node_payload)) {
                    outputPayload = task.node_payload
                } else if (task.node_payloadType === 'bin' && Array.isArray(task.node_payload)) {
                    outputPayload = Buffer.from(task.node_payload)
                } else if (task.node_payloadType === 'custom' && task.node_payload) {
                    const customPayload = targetNode.customPayloads.find(payload => payload.id === task.node_payload)
                    outputPayload = customPayload ? customPayload.value : ''
                } else if (task.node_payloadType === 'default') {
                    outputPayload = msg.scheduler
                    delete msg.scheduler
                } else {
                    outputPayload = await evaluateNodeProperty(RED, task.node_payload, task.node_payloadType, targetNode, msg)
                }
            } else {
                outputPayload = await evaluateNodeProperty(RED, task.node_payload, task.node_payloadType, targetNode, msg)
            }

            if (!targetNode.lastSentPayloads) {
                targetNode.lastSentPayloads = new Map()
            }
            const topicKey = msg.topic || ''
            if (targetNode.blockDuplicateMessages && !manualTrigger) {
                if (
                    targetNode.lastSentPayloads.has(topicKey) &&
                    isSamePayloadValue(targetNode.lastSentPayloads.get(topicKey), outputPayload)
                ) {
                    if (!intervalTrigger) { updateDoneStatus(targetNode, task) }
                    return
                }
            }
            targetNode.lastSentPayloads.set(topicKey, outputPayload)

            RED.util.setMessageProperty(msg, targetNode.outputField, outputPayload, true)
            targetNode.send(generateSendMsg(targetNode, msg, taskType, index))
            if (!intervalTrigger) { updateDoneStatus(targetNode, task) }
        } catch (err) {
            targetNode.error(err, msg)
        }
    }

    function sendTopicMsg (targetNode, timestamp, topics = []) {
        const schedules = targetNode.schedules || []
        const topicTasks = {}

        schedules.forEach((schedule) => {
            if (schedule && !schedule.invalid && (schedule.timespan !== false)) {
                const isActive = Boolean(schedule.active) && schedule.enabled !== false
                let task = null

                if (topics.includes(schedule.topic) || topics.length === 0) {
                    if (isActive && (!topicTasks[schedule.topic] || !topicTasks[schedule.topic].active)) {
                        task = schedule.primaryTask?.task
                        if (task && task.isRunning) {
                            topicTasks[schedule.topic] = { task, active: true, running: true }
                        }
                    } else if (!isActive) {
                        let candidateTask = schedule.endTask?.task || null
                        const isRunningEndTask = Boolean(candidateTask && candidateTask.isRunning)

                        if (!candidateTask) {
                            const { payload: endPayload, payloadType: endPayloadType } = getPayloadAndType(schedule, 'endPayloadValue', false)
                            candidateTask = {
                                scheduleId: schedule.id,
                                name: schedule.name,
                                node_topic: schedule.topic,
                                node_expressionType: schedule.scheduleType === 'solar' ? 'solar' : 'dates',
                                node_payload: endPayload,
                                node_payloadType: endPayloadType,
                                isDynamic: schedule.isDynamic !== false,
                                isRunning: false
                            }
                        }

                        if (!topicTasks[schedule.topic] || (!topicTasks[schedule.topic].active && !topicTasks[schedule.topic].running && isRunningEndTask)) {
                            topicTasks[schedule.topic] = { task: candidateTask, active: false, running: isRunningEndTask }
                        }
                    }
                }
            }
        })

        Object.keys(topicTasks).forEach((topic) => {
            const taskData = topicTasks[topic]
            if (taskData) {
                const { task, active } = taskData
                if (active && targetNode.sendActiveState) {
                    sendMsg(targetNode, task, timestamp, false, true)
                } else if (!active && targetNode.sendInactiveState) {
                    sendMsg(targetNode, task, timestamp, false, true)
                }
            }
        })
    }

    async function updateTask (targetNode, options, msg) {
        if (!options || typeof options !== 'object') {
            targetNode.warn('schedule settings are not valid', msg)
            return null
        }

        if (!Array.isArray(options)) {
            options = [options]
        }

        for (let index = 0; index < options.length; index++) {
            const opt = options[index]
            opt.payloadType = opt.payloadType || opt.type
            if (opt.payloadType == null && typeof opt.payload === 'string' && opt.payload.length) {
                opt.payloadType = 'str'
            }
            opt.payloadType = opt.payloadType || 'default'
            delete opt.type
            try {
                validateOpt(opt)
            } catch (error) {
                targetNode.warn(error, msg)
                return
            }
        }

        for (let index = 0; index < options.length; index++) {
            const opt = options[index]
            const task = getTask(targetNode, opt.id)
            const isDynamic = !task || task.isDynamic
            let opCount = 0
            let modified = false
            if (task) {
                modified = true
                opCount = task.node_count || 0
                deleteTask(targetNode, opt.id)
            }
            const taskCount = targetNode.tasks ? targetNode.tasks.length : 0
            const taskIndex = task && targetNode.fanOut ? (task.node_index || 0) : taskCount
            const t = await createTask(targetNode, opt, taskIndex, !isDynamic)
            if (t) {
                if (modified) t.node_modified = true
                t.node_count = opCount
                t.isDynamic = isDynamic
            }
        }
    }

    async function createTask (targetNode, opt, index, _static) {
        opt = opt || {}
        try {
            targetNode.debug(`createTask - index: ${index}, static: ${_static}, opt: ${JSON.stringify(opt)}`)
        } catch (error) {
            targetNode.error(error)
        }
        applyOptionDefaults(targetNode, opt, index)
        try {
            validateOpt(opt)
        } catch (error) {
            targetNode.warn(error)
            const indicator = _static ? 'dot' : 'ring'
            targetNode.status({ fill: 'red', shape: indicator, text: error.message })
            return null
        }
        const cronOpts = targetNode.timeZone ? { timezone: targetNode.timeZone } : undefined
        let task
        if (opt.expressionType === 'cron') {
            const expression = cronosjs.CronosExpression.parse(opt.expression, cronOpts)
            task = new cronosjs.CronosTask(expression)
        } else if (opt.expressionType === 'solar') {
            if (targetNode.defaultLocationType === 'env' || targetNode.defaultLocationType === 'fixed') {
                opt.locationType = targetNode.defaultLocationType
                opt.location = await evaluateNodeProperty(RED, targetNode.defaultLocation, targetNode.defaultLocationType, targetNode)
            } else {
                opt.location = await evaluateNodeProperty(RED, opt.location, 'str', targetNode)
            }
            const ds = parseSolarTimes(opt)
            task = ds.task
            task.node_solarEventTimes = ds.solarEventTimes
        } else {
            const ds = parseDateSequence(opt.expression)
            task = ds.task
        }
        task.isStatic = _static
        task.id = opt.id
        task.scheduleId = opt.scheduleId
        task.primary = opt.primary
        task.selfRenew = opt.selfRenew
        task.node_topic = opt.topic
        task.node_expressionType = opt.expressionType
        task.node_expression = opt.expression
        task.node_payloadType = opt.payloadType
        task.node_payload = opt.payload
        task.node_count = opt.count || 0
        task.node_locationType = opt.locationType
        task.node_location = opt.location
        task.node_solarType = opt.solarType
        task.node_solarEvents = opt.solarEvents
        task.node_offset = opt.offset
        task.node_opt = opt
        task.node_limit = opt.limit || 0

        task.stop()
        task.on('run', (timestamp) => {
            const now = new Date()
            targetNode.status({ fill: 'green', shape: 'dot', text: formatShortDateTimeWithTZ(timestamp, targetNode.timeZone, targetNode.use24HourFormat, targetNode.locale) })
            targetNode.debug(`running '${task.name}' ~ '${task.node_topic}'\n now time ${new Date()}\n crontime ${new Date(timestamp)}`)
            const indicator = task.isDynamic ? 'ring' : 'dot'
            targetNode.status({ fill: 'green', shape: indicator, text: 'Running ' + formatShortDateTimeWithTZ(timestamp, targetNode.timeZone, targetNode.use24HourFormat, targetNode.locale) })

            let schedule = getScheduleById(targetNode, task.scheduleId)
            if (schedule) {
                targetNode.debug(`started '${task.name}' ~ '${task.node_topic}'`)
                process.nextTick(function () {
                    updateNextStatus(targetNode)
                })
                schedule = updateScheduleNextStatus(targetNode, schedule)

                if (task.primary) {
                    if (!schedule.timespan) {
                        delete schedule.active
                        delete schedule.currentStartTime
                    } else {
                        schedule.active = true
                        schedule.currentStartTime = now
                    }
                } else {
                    const nextStartDate = schedule?.primaryTask?.nextDate || new Date()

                    if (task.node_expressionType === 'cron' && schedule.scheduleType === 'solar') {
                        const { payload: endPayload, payloadType: endPayloadType } = getPayloadAndType(schedule, 'endPayloadValue', false)

                        const solarCmd = {
                            command: 'add',
                            id: schedule.endTaskId || RED.util.generateId(),
                            scheduleId: schedule.id,
                            topic: schedule.topic,
                            expressionType: 'solar',
                            solarType: 'selected',
                            solarEvents: schedule.solarEvent,
                            solarDays: null,
                            date: nextStartDate,
                            offset: schedule.offset,
                            locationType: 'fixed',
                            payload: endPayload,
                            payloadType: endPayloadType,
                            dontStartTheTask: !schedule.enabled,
                            endSchedule: true,
                            limit: 1
                        }
                        const description = generateSolarDescription(targetNode, solarCmd)
                        if (description && description.lastEventTimeOffset) {
                            if (schedule?.primaryTask?.lastDate > description.lastEventTimeOffset) {
                                schedule.active = true
                                schedule.currentStartTime = now
                                updateTask(targetNode, solarCmd, null)
                            } else {
                                schedule.active = false
                                schedule.currentStartTime = null
                            }
                        }
                    }
                    if (schedule.timespan === 'duration') {
                        const duration = schedule.duration * 60 * 1000
                        const nextEndDate = new Date(nextStartDate.getTime() + duration)

                        if (nextEndDate > now) {
                            const { payload: endPayload, payloadType: endPayloadType } = getPayloadAndType(schedule, 'endPayloadValue', false)

                            const endCmd = {
                                command: 'add',
                                id: schedule.endTaskId || RED.util.generateId(),
                                scheduleId: schedule.id,
                                topic: task.node_topic,
                                expression: nextEndDate,
                                payload: endPayload,
                                type: endPayloadType,
                                dontStartTheTask: !schedule.enabled,
                                endSchedule: true,
                                limit: 1
                            }

                            updateTask(targetNode, endCmd, null)
                        }
                    } else if (schedule.timespan === 'time') {
                        let nextEndDate = null

                        if (isValidDateObject(schedule?.primaryTask?.lastDate)) {
                            const nextEndTimeOccurrence = getNextTimeOccurrence(targetNode, nextStartDate, schedule.solarEventTimespanTime || schedule.endTime)
                            if (now < nextEndTimeOccurrence) {
                                nextEndDate = nextEndTimeOccurrence
                            }
                        }

                        if (nextEndDate) {
                            const { payload: endPayload, payloadType: endPayloadType } = getPayloadAndType(schedule, 'endPayloadValue', false)

                            const endCmd = {
                                command: 'add',
                                id: schedule.endTaskId || RED.util.generateId(),
                                scheduleId: schedule.id,
                                topic: task.node_topic,
                                expression: nextEndDate,
                                payload: endPayload,
                                type: endPayloadType,
                                dontStartTheTask: !schedule.enabled,
                                endSchedule: true,
                                limit: 1
                            }

                            updateTask(targetNode, endCmd, null)
                        }
                    } else if (schedule.timespan === 'solar') {
                        const { payload: endPayload, payloadType: endPayloadType } = getPayloadAndType(schedule, 'endPayloadValue', false)

                        const endCmd = {
                            command: 'add',
                            id: schedule.endTaskId || RED.util.generateId(),
                            scheduleId: schedule.id,
                            topic: task.node_topic,
                            expressionType: 'solar',
                            solarType: 'selected',
                            solarEvents: schedule.solarEventEnd,
                            solarDays: null,
                            date: nextStartDate,
                            offset: schedule.offsetEnd,
                            locationType: 'fixed',
                            payload: endPayload,
                            payloadType: endPayloadType,
                            dontStartTheTask: !schedule.enabled,
                            endSchedule: true,
                            limit: 1
                        }

                        updateTask(targetNode, endCmd, null)
                    }

                    schedule.active = false
                    schedule.currentStartTime = null
                }
                updateSchedule(base, targetNode, schedule)

                if (isTaskFinished(task)) {
                    if (task?.selfRenew) {
                        process.nextTick(async function () {
                            if (schedule) {
                                const cmd = generateTaskCmd(RED, targetNode, schedule)
                                await updateTask(targetNode, cmd, null)
                            }
                        })
                    } else {
                        process.nextTick(function () {
                            task.stop()
                            updateNextStatus(targetNode)
                        })
                    }
                    return
                }
                task.node_count = task.node_count + 1
                sendMsg(targetNode, task, timestamp)
                process.nextTick(async function () {
                    if (task.node_expressionType === 'solar') {
                        await updateTask(targetNode, task.node_opt, null)
                        schedule = updateScheduleNextStatus(targetNode, schedule)
                        updateSchedule(base, targetNode, schedule)
                    }
                    const needsIntervalRenew = schedule.scheduleType === 'time' &&
                        ['hourly', 'minutes'].includes(schedule.period) &&
                        !isCronCompatible(
                            schedule.period === 'hourly' ? schedule.hourlyInterval : schedule.minutesInterval,
                            schedule.period === 'hourly' ? 'hour' : 'minute'
                        )
                    const needsDailyIntervalRenew = schedule.scheduleType === 'time' &&
                        schedule.period === 'daily' &&
                        Number(schedule.dailyInterval) > 1
                    if (needsIntervalRenew || needsDailyIntervalRenew) {
                        if (!schedule.primaryTask?.nextDates?.length || schedule.primaryTask?.nextDates?.length <= 1) {
                            const cmd = generateTaskCmd(RED, targetNode, schedule)
                            await updateTask(targetNode, cmd, null)
                        }
                    }
                })
            }
        })
            .on('ended', () => {
                targetNode.debug(`ended '${task.name}' ~ '${task.node_topic}'`)
                updateNextStatus(targetNode)
            })
            .on('started', () => {
                let schedule = getScheduleById(targetNode, task.scheduleId)
                if (schedule) {
                    schedule.enabled = true

                    const now = new Date()
                    schedule = updateScheduleNextStatus(targetNode, schedule)
                    targetNode.debug(`started '${task.name}' ~ '${task.node_topic}'`)
                    process.nextTick(function () {
                        updateNextStatus(targetNode)
                    })

                    if (task.primary) {
                        if (schedule.timespan === false) {
                            delete schedule.active
                            delete schedule.currentStartTime
                        }

                        if (task.node_expressionType === 'cron' && schedule.scheduleType === 'solar') {
                            const { payload: endPayload, payloadType: endPayloadType } = getPayloadAndType(schedule, 'endPayloadValue', false)

                            const solarCmd = {
                                command: 'add',
                                id: schedule.endTaskId || RED.util.generateId(),
                                scheduleId: schedule.id,
                                topic: schedule.topic,
                                expressionType: 'solar',
                                solarType: 'selected',
                                solarEvents: schedule.solarEvent,
                                solarDays: null,
                                offset: schedule.offset,
                                locationType: 'fixed',
                                payload: endPayload,
                                payloadType: endPayloadType,
                                dontStartTheTask: !schedule.enabled,
                                endSchedule: true,
                                limit: 1
                            }
                            const description = generateSolarDescription(targetNode, solarCmd)
                            if (description && description.lastEventTimeOffset) {
                                if (schedule?.primaryTask?.lastDate > description.lastEventTimeOffset) {
                                    schedule.active = true
                                    schedule.currentStartTime = schedule?.primaryTask?.lastDate
                                    updateTask(targetNode, solarCmd, null)
                                } else {
                                    schedule.active = false
                                    schedule.currentStartTime = null
                                    solarCmd.date = new Date(schedule?.primaryTask?.nextDate)
                                    updateTask(targetNode, solarCmd, null)
                                }
                            }
                        } else if (schedule.timespan === 'duration') {
                            const duration = schedule.duration * 60 * 1000
                            let nextEndDate = new Date(new Date(schedule?.primaryTask?.lastDate).getTime() + duration)

                            if (nextEndDate > now) {
                                schedule.active = true
                                schedule.currentStartTime = schedule?.primaryTask?.lastDate
                            } else {
                                nextEndDate = new Date(new Date(schedule?.primaryTask?.nextDate).getTime() + duration)
                                schedule.active = false
                                schedule.currentStartTime = null
                            }

                            const { payload: endPayload, payloadType: endPayloadType } = getPayloadAndType(schedule, 'endPayloadValue', false)

                            const endCmd = {
                                command: 'add',
                                id: schedule.endTaskId || RED.util.generateId(),
                                scheduleId: schedule.id,
                                topic: task.node_topic,
                                expression: nextEndDate,
                                payload: endPayload,
                                type: endPayloadType,
                                dontStartTheTask: !schedule.enabled,
                                endSchedule: true,
                                limit: 1
                            }

                            updateTask(targetNode, endCmd, null)
                        } else if (schedule.timespan === 'time') {
                            let nextEndDate = null

                            if (isValidDateObject(schedule?.primaryTask?.lastDate)) {
                                const nextEndTimeOccurrence = getNextTimeOccurrence(targetNode, schedule?.primaryTask?.lastDate, schedule.solarEventTimespanTime || schedule.endTime)
                                if (now < nextEndTimeOccurrence) {
                                    nextEndDate = nextEndTimeOccurrence
                                    if (schedule.primaryTask.nextDate >= nextEndDate) {
                                        schedule.active = true
                                        schedule.currentStartTime = schedule?.primaryTask?.lastDate
                                    } else {
                                        schedule.active = false
                                        schedule.currentStartTime = null
                                    }
                                }
                            }

                            if (!nextEndDate) {
                                nextEndDate = getNextTimeOccurrence(targetNode, schedule?.primaryTask?.nextDate, schedule.solarEventTimespanTime || schedule.endTime)
                                schedule.active = false
                                schedule.currentStartTime = null
                            }
                            if (nextEndDate) {
                                const { payload: endPayload, payloadType: endPayloadType } = getPayloadAndType(schedule, 'endPayloadValue', false)

                                const endCmd = {
                                    command: 'add',
                                    id: schedule.endTaskId || RED.util.generateId(),
                                    scheduleId: schedule.id,
                                    topic: task.node_topic,
                                    expression: nextEndDate,
                                    payload: endPayload,
                                    type: endPayloadType,
                                    dontStartTheTask: !schedule.enabled,
                                    endSchedule: true,
                                    limit: 1
                                }

                                updateTask(targetNode, endCmd, null)
                            } else {
                                schedule.active = false
                                schedule.currentStartTime = null
                            }
                        } else if (schedule.timespan === 'solar') {
                            const { payload: endPayload, payloadType: endPayloadType } = getPayloadAndType(schedule, 'endPayloadValue', false)

                            const endCmd = {
                                command: 'add',
                                id: schedule.endTaskId || RED.util.generateId(),
                                scheduleId: schedule.id,
                                topic: task.node_topic,
                                expressionType: 'solar',
                                solarType: 'selected',
                                solarEvents: schedule.solarEventEnd,
                                solarDays: null,
                                date: now,
                                offset: schedule.offsetEnd,
                                locationType: 'fixed',
                                payload: endPayload,
                                payloadType: endPayloadType,
                                dontStartTheTask: !schedule.enabled,
                                endSchedule: true,
                                limit: 1
                            }

                            const endDescription = generateSolarDescription(targetNode, endCmd)
                            if (endDescription && endDescription.lastEventTimeOffset) {
                                if (schedule?.primaryTask?.lastDate > endDescription.lastEventTimeOffset) {
                                    schedule.active = true
                                    schedule.currentStartTime = schedule?.primaryTask?.lastDate
                                } else {
                                    schedule.active = false
                                    schedule.currentStartTime = null
                                    if (isValidDateObject(schedule?.primaryTask?.nextDate)) {
                                        endCmd.date = new Date(schedule.primaryTask.nextDate)
                                    }
                                }
                            } else {
                                schedule.active = false
                                schedule.currentStartTime = null
                                if (isValidDateObject(schedule?.primaryTask?.nextDate)) {
                                    endCmd.date = new Date(schedule.primaryTask.nextDate)
                                }
                            }

                            updateTask(targetNode, endCmd, null)
                        }
                    }
                    schedule = updateScheduleNextStatus(targetNode, schedule)
                    updateSchedule(base, targetNode, schedule)
                }
            })
            .on('stopped', () => {
                targetNode.debug(`stopped '${task.name}' ~ '${task.node_topic}'`)
                updateNextStatus(targetNode)
                if (task.primary === true) {
                    let schedule = getScheduleById(targetNode, task.scheduleId)
                    if (schedule) {
                        schedule.enabled = false

                        schedule = updateScheduleNextStatus(targetNode, schedule)

                        if (schedule.timespan === 'duration' || schedule.timespan === 'time' || schedule.timespan === 'solar') {
                            schedule.active = false
                            schedule.currentStartTime = null
                        }
                        updateSchedule(base, targetNode, schedule)
                    }
                }
            })

        task.stop()
        const schedule = getScheduleById(targetNode, task.scheduleId)
        if (schedule) {
            if (!schedule.primaryTask) {
                schedule.primaryTask = {}
            }
            if (!schedule.endTask) {
                schedule.endTask = {}
            }

            if (task.primary === true) {
                schedule.primaryTask.task = task
            } else {
                schedule.endTaskId = task.id
                schedule.endTask.task = task
            }
            updateSchedule(base, targetNode, schedule)
        }

        if (opt.dontStartTheTask !== true) {
            task.start()
        }

        return task
    }

    async function refreshTasks (targetNode) {
        const tasks = getTasks(targetNode)
        if (tasks) {
            try {
                if (!tasks || !tasks.length) { return null }

                const tasksToRefresh = tasks.filter(function (task) {
                    return Boolean(isScheduleEnabled(targetNode, task.scheduleId)) && !isTaskFinished(task) && Boolean(task._sequence || task._expression)
                })
                if (!tasksToRefresh || !tasksToRefresh.length) {
                    return null
                }
                for (let index = 0; index < tasksToRefresh.length; index++) {
                    const task = tasksToRefresh[index]
                    if (!isScheduleEnabled(targetNode, task.scheduleId)) {
                        continue
                    }
                    if (task.node_expressionType === 'cron') {
                        task.stop()
                        task.start()
                    } else {
                        const schedule = getScheduleById(targetNode, task.scheduleId)
                        if (!schedule || !schedule.enabled) {
                            continue
                        }
                        let cmd = null
                        if (task?.selfRenew) {
                            cmd = generateTaskCmd(RED, targetNode, schedule)
                        }
                        const taskOpt = cmd || { ...task.node_opt, dontStartTheTask: !schedule.enabled }
                        await updateTask(targetNode, taskOpt, null)
                    }
                }
            } catch (e) {
                // Ignore refresh errors
            }
            updateNextStatus(targetNode)
        }
    }

    function processSchedules (scheduleArray, schedules) {
        const commands = []
        scheduleArray.forEach(schedule => {
            schedule.id = schedule.id ?? RED.util.generateId()
            schedule.isDynamic = schedule.isStatic !== true

            const existingSchedule = getSchedule(node, schedule.id)
            if (existingSchedule) {
                deleteSchedule(node, existingSchedule.id)
            }

            const cmds = generateTaskCmd(RED, node, schedule)
            if (Array.isArray(cmds)) {
                cmds.forEach(cmd => {
                    if (cmd.primary) schedule.primaryTaskId = cmd.id
                    if (cmd.endSchedule) schedule.endTaskId = cmd.id
                    commands.push(cmd)
                })
            } else if (cmds) {
                if (cmds.primary) schedule.primaryTaskId = cmds.id
                commands.push(cmds)
            }

            schedules = node.schedules
            schedules.push(schedule)
        })
        return commands
    }

    async function handleScheduleCommands (scheduleCommands, inputSchedule) {
        try {
            await updateTask(node, scheduleCommands, inputSchedule)
            updateNextStatus(node, true)
            const persistence = getPersistence()
            if (persistence) {
                persistence.requestSerialisation()
            }

            inputSchedule.forEach(({ id }) => {
                const schedule = getSchedule(node, id)
                if (schedule) {
                    updateScheduleNextStatus(node, schedule, false)
                } else {
                    console.warn(`Schedule not found for ID: ${id}`)
                }
            })
        } catch (error) {
            console.error('Error processing schedule commands:', error)
            throw error
        }
    }

    async function submitSchedule (inputSchedule) {
        if (!inputSchedule) return
        if (!Array.isArray(inputSchedule)) inputSchedule = [inputSchedule]
        try {
            const schedules = node.schedules || []
            const scheduleCommands = processSchedules(inputSchedule, schedules)

            updateSchedules(base, node)
            emitUiUpdate(base, node, getUiSchedules(base, node), 'submit')

            if (scheduleCommands.length > 0) {
                await handleScheduleCommands(scheduleCommands, inputSchedule)
            }

            emitUiUpdate(base, node, getUiSchedules(base, node), 'submit_status')
            sendTopicMsg(node, new Date())
        } catch (error) {
            console.error('Error in submitSchedule:', error)
            node.error(error)
        }
    }

    return {
        createTask,
        updateTask,
        refreshTasks,
        sendMsg,
        sendTopicMsg,
        updateDoneStatus,
        updateNextStatus,
        updateNodeNextInfo,
        submitSchedule,
        handleScheduleCommands,
        processSchedules
    }
}

module.exports = {
    evaluateNodeProperty,
    createTaskRunner
}
