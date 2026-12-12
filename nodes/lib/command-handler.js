const { controlTopics } = require('./constants.js')
const {
    _describeExpression,
    applyOptionDefaults,
    exportSchedule,
    getScheduleStatus,
    getTaskStatus,
    updateScheduleNextStatus
} = require('./cron-helpers.js')
const { formatShortDateTimeWithTZ } = require('./date-utils.js')
const { abbreviateDays } = require('./i18n.js')
const {
    deleteAllSchedules,
    deleteSchedule,
    emitUiUpdate,
    generateSendMsg,
    getNextScheduleTask,
    getSchedule,
    getScheduleByName,
    getScheduleId,
    scheduleFilterMatch,
    startAllSchedules,
    startSchedule,
    stopAllSchedules,
    stopSchedule,
    updateSchedule,
    updateSchedules,
    updateUISchedules
} = require('./schedule-manager.js')
const { checkForUpdate } = require('./update-checker.js')
const {
    cleanSchedule,
    getCustomPayload,
    validateSchedule
} = require('./validation.js')

function buildDebugResult (node, schedule) {
    const result = {}
    const { primaryTask, endTask, name, enabled, topic } = schedule
    result.name = name
    result.enabled = enabled
    result.topic = topic

    const processTask = (task, key) => {
        if (task) {
            const thisDebug = getTaskStatus(node, task, { includeSolarStateOffset: true })
            Object.assign(thisDebug, {
                name: task.name,
                topic: task.node_topic,
                expressionType: task.node_expressionType,
                expression: task.node_expression,
                location: task.node_location,
                offset: task.node_offset,
                solarType: task.node_solarType,
                solarEvents: task.node_solarEvents
            })
            result[key] = thisDebug
        }
    }

    processTask(primaryTask?.task, 'primary')
    processTask(endTask?.task, 'end')
    return result
}

function normalizeTopicList (input) {
    const rawList = Array.isArray(input) ? input : (typeof input === 'string' ? [input] : [])
    const seen = new Set()
    const normalized = []
    for (const entry of rawList) {
        if (typeof entry !== 'string') continue
        const trimmed = entry.trim()
        if (trimmed && !seen.has(trimmed)) {
            seen.add(trimmed)
            normalized.push(trimmed)
        }
    }
    return normalized
}

function createCommandHandler ({ RED, node, config, base, version, packageName, taskRunner, persistence }) {
    function applyTopicsUpdate (nextTopics) {
        node.topics = nextTopics
        config.topics = nextTopics
        node.dynamicTopics = true
        base.stores.state.set(base, node, null, 'topics', node.topics)
        base.emit(`msg-input:${node.id}`, { ui_update: { topics: node.topics }, event: 'topics-update' }, node)
        persistence.requestSerialisation()
    }
    function removeSchedule (msg) {
        if (!msg?.payload?.id) {
            console.warn('No schedule ID provided for removal.')
            return
        }

        deleteSchedule(node, msg.payload.id)
        taskRunner.updateNextStatus(node, true)
        persistence.requestSerialisation()

        const uiSchedules = updateUISchedules(base, node)
        emitUiUpdate(base, node, uiSchedules, 'remove')
        taskRunner.sendTopicMsg(node, new Date())
    }

    function setScheduleEnabled (msg) {
        const handleTask = (id, enabled) => {
            enabled ? startSchedule(node, id) : stopSchedule(node, id)
            taskRunner.updateNextStatus(node, true)
        }

        if (Array.isArray(msg?.payload?.ids)) {
            msg.payload.ids.forEach(id => handleTask(id, msg.payload.enabled))
        } else if (msg?.payload?.id) {
            handleTask(msg.payload.id, msg.payload.enabled)
        }
        taskRunner.sendTopicMsg(node, new Date())
        persistence.requestSerialisation()
    }

    function requestScheduleStatus (msg) {
        if (!msg?.payload?.id) {
            console.warn('No schedule ID provided for status request.')
            return
        }

        const schedule = getSchedule(node, msg.payload.id)
        if (schedule) {
            updateSchedule(base, node, updateScheduleNextStatus(node, schedule))
            taskRunner.updateNextStatus(node, true)
        } else {
            console.warn(`Schedule not found for ID: ${msg.payload.id}`)
        }
    }

    function exportUISchedule (msg) {
        if (!msg?.payload?.id) {
            console.warn('No schedule ID provided for status request.')
            return
        }

        const schedule = getSchedule(node, msg.payload.id)
        if (schedule) {
            const exportedSchedule = exportSchedule(schedule)
            if (exportedSchedule) {
                const modifiedSchedule = { ...exportedSchedule }
                delete modifiedSchedule.id
                delete modifiedSchedule.primaryTaskId
                delete modifiedSchedule.endTaskId
                if (modifiedSchedule.payloadType === 'custom') {
                    modifiedSchedule.payloadValue = getCustomPayload(node, modifiedSchedule.payloadValue)
                    if (modifiedSchedule.endPayloadValue) {
                        modifiedSchedule.endPayloadValue = getCustomPayload(node, modifiedSchedule.endPayloadValue)
                    }
                }

                const m = { payload: { exportResult: modifiedSchedule }, event: 'export-schedule' }
                base.emit(`msg-input:${node.id}`, m, node)
            }
        } else {
            console.warn(`Schedule not found for ID: ${msg.payload.id}`)
        }
    }

    function describeExpression (msg) {
        if (!msg?.payload?.cronExpression) {
            console.warn('No cronExpression found in the payload.')
            return
        }

        try {
            const cmd = {
                expression: msg.payload.cronExpression,
                expressionType: 'cron'
            }

            applyOptionDefaults(node, cmd)

            const cronExpression = _describeExpression(
                cmd.expression,
                cmd.expressionType,
                cmd.timeZone || node.timeZone,
                cmd.offset,
                cmd.solarType,
                cmd.solarEvents,
                null,
                { ...cmd, localeData: node.localeData },
                node.use24HourFormat,
                node.locale
            )

            if (cronExpression.description) {
                cronExpression.description = abbreviateDays(cronExpression.description, node.localeData)
            }

            cronExpression.expression = msg.payload.cronExpression

            if (Array.isArray(cronExpression.nextDates) && cronExpression.nextDates.length > 0) {
                cronExpression.nextDates = cronExpression.nextDates.map(dateString => {
                    const date = new Date(dateString)
                    return formatShortDateTimeWithTZ(date, node.timeZone, node.use24HourFormat, node.locale)
                })
            }

            const message = { payload: { cronExpression }, event: 'describe' }
            base.emit(`msg-input:${node.id}`, message, node)
        } catch (error) {
            console.error('Error in describeExpression:', error)
            node.error(error)
        }
    }

    async function handleInput (msg) {
        const controlTopic = controlTopics.find(ct => ct.command === msg.topic)
        let payload = msg.payload
        if (controlTopic) {
            if (controlTopic.payloadIsTopics) {
                if (typeof payload === 'string') {
                    payload = {
                        command: controlTopic.command,
                        topics: [payload]
                    }
                } else if (Array.isArray(payload)) {
                    payload = {
                        command: controlTopic.command,
                        topics: payload
                    }
                } else if (payload && typeof payload === 'object') {
                    payload = {
                        command: controlTopic.command,
                        ...payload
                    }
                } else {
                    node.error(`Invalid payload! Control topic '${msg.topic}' expects a topic string, array of topics, or object`, msg)
                    return
                }
            } else if (controlTopic.payloadIsName) {
                if (!payload || typeof payload !== 'string') {
                    node.error(`Invalid payload! Control topic '${msg.topic}' expects the name of the schedule to be in msg.payload`, msg)
                    return
                }
                payload = {
                    command: controlTopic.command,
                    name: payload
                }
            } else {
                payload = {
                    command: controlTopic.command,
                    ...payload
                }
            }
        }

        if (typeof payload !== 'object') {
            return
        }

        try {
            let input = payload
            if (Array.isArray(payload) === false) {
                input = [input]
            }
            const cmdResponse = function (responseMsg) {
                return generateSendMsg(node, responseMsg, 'command-response')
            }
            for (let i = 0; i < input.length; i++) {
                const cmd = input[i]
                const action = cmd.command || ''
                const newMsg = RED.util.cloneMessage(msg)
                newMsg.payload = { command: cmd, result: {} }
                const cmdAll = action.endsWith('-all')
                const cmdAllStatic = action.endsWith('-all-static')
                const cmdAllDynamic = action.endsWith('-all-dynamic')
                const cmdTopic = action.endsWith('-topic')
                const cmdActive = action.endsWith('-active')
                const cmdInactive = action.endsWith('-inactive')
                const cmdActiveDynamic = action.includes('-active-dynamic')
                const cmdActiveStatic = action.includes('-active-static')
                const cmdInactiveDynamic = action.includes('-inactive-dynamic')
                const cmdInactiveStatic = action.includes('-inactive-static')

                let cmdFilter = null
                const actionParts = action.split('-')
                let mainAction = actionParts[0]
                if (actionParts.length > 1) mainAction += '-'

                if (cmdAllDynamic) {
                    cmdFilter = { type: 'dynamic' }
                } else if (cmdAllStatic) {
                    cmdFilter = { type: 'static' }
                } else if (cmdTopic) {
                    cmdFilter = { type: 'topic' }
                } else if (cmdActive) {
                    cmdFilter = { type: 'active' }
                } else if (cmdInactive) {
                    cmdFilter = { type: 'inactive' }
                } else if (cmdActiveDynamic) {
                    cmdFilter = { type: 'active-dynamic' }
                } else if (cmdActiveStatic) {
                    cmdFilter = { type: 'active-static' }
                } else if (cmdInactiveDynamic) {
                    cmdFilter = { type: 'inactive-dynamic' }
                } else if (cmdInactiveStatic) {
                    cmdFilter = { type: 'inactive-static' }
                }
                if (cmd.topic && cmd.topic !== '') {
                    if (!cmdFilter) cmdFilter = {}
                    cmdFilter.topic = cmd.topic
                }

                if (action === 'set-topics') {
                    const nextTopics = normalizeTopicList(cmd.topics ?? cmd.topic)
                    if (nextTopics.length === 0) {
                        node.warn('set-topics requires at least one non-empty topic string', msg)
                        newMsg.error = 'At least one valid topic is required'
                    } else {
                        applyTopicsUpdate(nextTopics)
                        newMsg.payload.result = [...node.topics]
                    }
                    return cmdResponse(newMsg)
                }
                if (action === 'add-topics') {
                    const toAdd = normalizeTopicList(cmd.topics ?? cmd.topic)
                    const current = Array.isArray(node.topics) ? node.topics : []
                    const merged = normalizeTopicList([...current, ...toAdd])
                    if (merged.length !== current.length) {
                        applyTopicsUpdate(merged)
                    }
                    newMsg.payload.result = [...(node.topics || [])]
                    return cmdResponse(newMsg)
                }
                if (action === 'remove-topics') {
                    const toRemove = new Set(normalizeTopicList(cmd.topics ?? cmd.topic))
                    const current = Array.isArray(node.topics) ? node.topics : []
                    const remaining = current.filter(t => !toRemove.has(t))
                    if (remaining.length === 0) {
                        node.warn('remove-topics cannot remove all topics from scheduler', msg)
                        newMsg.error = 'Cannot remove all topics'
                    } else {
                        if (remaining.length !== current.length) {
                            applyTopicsUpdate(remaining)
                        }
                        newMsg.payload.result = [...node.topics]
                    }
                    return cmdResponse(newMsg)
                }
                if (action === 'list-topics') {
                    newMsg.payload.result = [...(node.topics || [])]
                    return cmdResponse(newMsg)
                }

                switch (mainAction) {
                case 'trigger': {
                    const schedule = getScheduleByName(node, cmd.name)
                    if (!schedule) throw new Error(`Manual Trigger failed. Cannot find schedule named '${cmd.name}'`)
                    const primaryTask = schedule?.primaryTask?.task
                    if (primaryTask) {
                        taskRunner.sendMsg(node, primaryTask, Date.now(), true)
                    }
                    break
                }
                case 'trigger-':
                    if (node.schedules) {
                        node.schedules.forEach(schedule => {
                            if (schedule && (cmdAll || scheduleFilterMatch(schedule, cmdFilter))) {
                                const primaryTask = schedule?.primaryTask?.task
                                if (primaryTask) {
                                    taskRunner.sendMsg(node, primaryTask, Date.now(), true)
                                }
                            }
                        })
                    }
                    break
                case 'describe': {
                    const exp = (cmd.expressionType === 'solar') ? cmd.location : cmd.expression
                    applyOptionDefaults(node, cmd)
                    newMsg.payload.result = _describeExpression(exp, cmd.expressionType, cmd.timeZone || node.timeZone, cmd.offset, cmd.solarType, cmd.solarEvents, cmd.time, { includeSolarStateOffset: true, locationType: node.node_locationType, localeData: node.localeData }, node.use24HourFormat, node.locale)
                    return cmdResponse(newMsg)
                }
                case 'status': {
                    const schedule = getScheduleByName(node, cmd.name)
                    if (schedule) {
                        newMsg.payload.result.config = exportSchedule(schedule)
                        newMsg.payload.result.status = getScheduleStatus(node, schedule, true)
                    } else {
                        newMsg.error = `${cmd.name} not found`
                    }
                    taskRunner.updateNextStatus(node, true)
                    return cmdResponse(newMsg)
                }
                case 'export': {
                    const schedule = getScheduleByName(node, cmd.name)
                    if (schedule) {
                        newMsg.payload.result.config = exportSchedule(schedule)
                    } else {
                        newMsg.error = `${cmd.name} not found`
                    }
                    return cmdResponse(newMsg)
                }
                case 'refresh':
                    await taskRunner.refreshTasks(node)
                    break
                case 'list-':
                case 'status-': {
                    const results = []
                    if (node.schedules) {
                        node.schedules.forEach(schedule => {
                            if (schedule && (cmdAll || scheduleFilterMatch(schedule, cmdFilter))) {
                                results.push({
                                    config: exportSchedule(schedule),
                                    status: getScheduleStatus(node, schedule, true)
                                })
                            }
                        })
                    }
                    newMsg.payload.result = results
                    return cmdResponse(newMsg)
                }
                case 'export-': {
                    const results = []
                    if (node.schedules) {
                        node.schedules.forEach(schedule => {
                            if (schedule && (cmdAll || scheduleFilterMatch(schedule, cmdFilter))) {
                                results.push(exportSchedule(schedule))
                            }
                        })
                    }
                    newMsg.payload.result = results
                    return cmdResponse(newMsg)
                }
                case 'add':
                case 'update': {
                    if (cmd && cmd.schedule) {
                        const inputSchedules = Array.isArray(cmd.schedule) ? cmd.schedule : [cmd.schedule]
                        const schedules = []
                        inputSchedules.forEach(schedule => {
                            if (schedule) {
                                const validationResult = validateSchedule(RED, node, schedule)
                                if (validationResult.valid) {
                                    const cleanedSchedule = cleanSchedule(node, schedule, getScheduleId)
                                    if (cleanedSchedule) {
                                        schedules.push(cleanedSchedule)
                                    }
                                } else {
                                    node.warn(validationResult.message + ' for ' + JSON.stringify(schedule))
                                }
                            }
                        })
                        if (schedules.length) {
                            taskRunner.submitSchedule(schedules)
                        }
                    }
                    break
                }
                case 'clear':
                case 'remove-':
                case 'delete-':
                    deleteAllSchedules(node, cmdFilter)
                    taskRunner.updateNextStatus(node, true)
                    updateSchedules(base, node)
                    persistence.requestSerialisation()
                    break
                case 'remove':
                case 'delete': {
                    const targetId = getScheduleId(node, cmd.name) || cmd.id || cmd.name
                    deleteSchedule(node, targetId)
                    taskRunner.updateNextStatus(node, true)
                    updateSchedules(base, node)
                    taskRunner.sendTopicMsg(node, new Date())
                    persistence.requestSerialisation()
                    break
                }
                case 'start':
                    startSchedule(node, getScheduleId(node, cmd.name))
                    taskRunner.updateNextStatus(node, true)
                    updateSchedules(base, node)
                    taskRunner.sendTopicMsg(node, new Date())
                    persistence.requestSerialisation()
                    break
                case 'start-':
                    startAllSchedules(node, cmdFilter)
                    taskRunner.updateNextStatus(node, true)
                    updateSchedules(base, node)
                    taskRunner.sendTopicMsg(node, new Date())
                    persistence.requestSerialisation()
                    break
                case 'stop':
                case 'pause':
                    stopSchedule(node, getScheduleId(node, cmd.name), cmd.command === 'stop')
                    taskRunner.updateNextStatus(node, true)
                    updateSchedules(base, node)
                    taskRunner.sendTopicMsg(node, new Date())
                    persistence.requestSerialisation()
                    break
                case 'stop-':
                case 'pause-': {
                    const resetCounter = cmd.command.startsWith('stop-')
                    stopAllSchedules(node, resetCounter, cmdFilter)
                    taskRunner.updateNextStatus(node, true)
                    updateSchedules(base, node)
                    taskRunner.sendTopicMsg(node, new Date())
                    persistence.requestSerialisation()
                    break
                }
                case 'next':
                    newMsg.payload = null
                    if (node.schedules && node.schedules.length) {
                        const nextTask = getNextScheduleTask(node)
                        if (nextTask) {
                            const primary = nextTask.type === 'primary'
                            const schedule = nextTask.schedule
                            const status = getScheduleStatus(node, schedule, false)
                            if (status) {
                                const nextDate = primary ? schedule.primaryTask?.nextDate : schedule.endTask?.nextDate
                                newMsg.payload = {
                                    name: schedule.name,
                                    topic: schedule.topic,
                                    next: nextDate,
                                    nextLocal: formatShortDateTimeWithTZ(nextDate, node.timeZone, node.use24HourFormat, node.locale),
                                    timeZone: status.timeZone,
                                    when: primary ? schedule.primaryTask?.nextDescription : schedule.endTask?.nextDescription,
                                    msUntil: new Date(nextDate).valueOf() - new Date().valueOf(),
                                    description: primary ? schedule.primaryTask?.description : schedule.endTask?.description
                                }
                            }
                        }
                    }
                    if (!newMsg.payload) {
                        newMsg.payload = {}
                    }
                    return cmdResponse(newMsg)
                case 'debug': {
                    const schedule = getScheduleByName(node, cmd.name)
                    if (schedule) {
                        newMsg.payload = buildDebugResult(node, schedule)
                        return cmdResponse(newMsg)
                    }
                    break
                }
                case 'debug-': {
                    const schedules = node.schedules || []
                    newMsg.payload = schedules.map(schedule => buildDebugResult(node, schedule))
                    return cmdResponse(newMsg)
                }
                }
            }
        } catch (error) {
            msg.error = error
            return msg
        }
        return msg
    }

    const beforeSend = async function (msg) {
        if (msg.action) {
            if (msg.action === 'submit') {
                if (!msg?.payload?.schedules) return
                taskRunner.submitSchedule(msg.payload?.schedules)
            } else if (msg.action === 'remove') {
                removeSchedule(msg)
            } else if (msg.action === 'setEnabled') {
                setScheduleEnabled(msg)
            } else if (msg.action === 'requestStatus') {
                requestScheduleStatus(msg)
            } else if (msg.action === 'describe') {
                describeExpression(msg)
            } else if (msg.action === 'checkUpdate') {
                checkForUpdate(version, packageName, (result) => {
                    if (result) {
                        node.updateAvailable = config.updateAvailable = result.isUpdateAvailable
                        node.currentVersion = config.currentVersion = result.currentVersion
                        node.latestVersion = config.latestVersion = result.latestVersion

                        const m = { payload: { updateResult: { ...result } }, event: 'updateCheck' }
                        if (msg.silent) {
                            m.silent = true
                        }
                        base.emit('msg-input:' + node.id, m, node)
                    }
                }, { bypassCache: !msg.silent })
            } else if (msg.action === 'exportSchedule') {
                exportUISchedule(msg)
            } else {
                console.warn('Unknown action', msg.action)
            }

            if (msg.ui_update) {
                const update = msg.ui_update
                if (typeof update.label !== 'undefined') {
                    base.stores.state.set(base, node, msg, 'label', update.label)
                }
                if (typeof update.schedules !== 'undefined') {
                    base.stores.state.set(base, node, msg, 'schedules', update.schedules)
                }
                if (Array.isArray(update.topics)) {
                    base.stores.state.set(base, node, msg, 'topics', update.topics)
                }
            }
        }
        return msg
    }

    const evts = {
        onAction: true,
        beforeSend,
        onInput: async function (msg) {
            msg = await beforeSend(msg)
            const handledMsg = await handleInput(msg)
            if (handledMsg && Array.isArray(handledMsg)) {
                node.send(handledMsg)
            }
        }
    }

    return {
        handleInput,
        beforeSend,
        evts
    }
}

module.exports = {
    createCommandHandler
}
