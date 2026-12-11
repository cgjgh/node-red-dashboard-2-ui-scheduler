const fs = require('fs')
const path = require('path')

const { exportSchedule, updateScheduleNextStatus } = require('./cron-helpers.js')
const {
    generateTaskCmd,
    getSchedule,
    updateUISchedules
} = require('./schedule-manager.js')
const { parseCustomPayload, validateCustomPayload } = require('./validation.js')

function contextGet (context, contextKey, storeName) {
    return new Promise(function (resolve, reject) {
        context.get(contextKey, storeName, function (e, r) {
            if (e) {
                reject(e)
            } else {
                resolve(r)
            }
        })
    })
}

function contextSet (context, contextKey, value, storeName) {
    return new Promise(function (resolve, reject) {
        context.set(contextKey, value, storeName, function (e) {
            if (e) {
                reject(e)
            } else {
                resolve()
            }
        })
    })
}

function getStoreNames (RED) {
    const stores = ['NONE', 'local_file_system']
    if (!RED.settings.contextStorage) {
        return stores
    }
    if (typeof RED.settings.contextStorage !== 'object') {
        return stores
    }
    return [...stores, ...Object.keys(RED.settings.contextStorage)]
}

/**
 * Normalizes persisted state (v2 or legacy dynamicSchedules) into a uniform schedule array.
 *
 * @param {Object|null} state - Raw persisted state object.
 * @returns {{ schedules: Array, needsUpgrade: boolean }}
 */
function normalizeLegacyState (state) {
    if (!state) {
        return { schedules: [], needsUpgrade: false }
    }

    if (state.version === 2) {
        return {
            schedules: Array.isArray(state.schedules) ? state.schedules : [],
            needsUpgrade: false
        }
    }

    if (Array.isArray(state.dynamicSchedules) && state.dynamicSchedules.length > 0) {
        const schedules = []
        for (let iOpt = 0; iOpt < state.dynamicSchedules.length; iOpt++) {
            const opt = state.dynamicSchedules[iOpt]
            if (opt) {
                opt.name = opt.name || opt.topic
            }
            const schedule = opt?.schedule
            if (schedule) {
                if (schedule.hasDuration !== undefined) {
                    if (schedule.hasDuration === true) {
                        schedule.timespan = 'duration'
                    } else if (schedule.hasDuration === false) {
                        schedule.timespan = false
                    } else if (schedule.hasDuration === 'time') {
                        schedule.timespan = 'time'
                    }
                }
                if (schedule.hasEndTime !== undefined) {
                    if (schedule.hasEndTime === true) {
                        schedule.timespan = 'time'
                    } else if (schedule.hasEndTime === false) {
                        schedule.timespan = false
                    }
                }
                if (!schedule.timespan) {
                    schedule.timespan = false
                }
                schedules.push(schedule)
            }
        }
        return { schedules, needsUpgrade: true }
    }

    return { schedules: [], needsUpgrade: false }
}

function createPersistenceManager ({ RED, node, base, persistenceConfig, getTaskRunner }) {
    const { FSAvailable, persistPath, STORE_NAMES } = persistenceConfig

    function getPersistFilePath () {
        const fileName = `node-${node.id}.json`
        return path.join(persistPath, fileName)
    }

    function scheduleSerialisationFlush () {
        if (node.closing || node.postponeSerialisation) return
        if (node.serialisationTimer) {
            clearTimeout(node.serialisationTimer)
        }
        node.serialisationTimer = setTimeout(async () => {
            node.serialisationTimer = null
            if (node.closing || node.postponeSerialisation) return
            if (node.serialisationRequestBusy) {
                node.queuedSerialisationRequest = Date.now()
                return
            }
            node.serialisationRequestBusy = Date.now()
            node.queuedSerialisationRequest = null
            try {
                await serialise()
            } finally {
                node.serialisationRequestBusy = null
                if (node.queuedSerialisationRequest && !node.closing && !node.postponeSerialisation) {
                    scheduleSerialisationFlush()
                }
            }
        }, 500)
    }

    function requestSerialisation () {
        if (node.closing) {
            return
        }

        node.queuedSerialisationRequest = Date.now()
        if (!node.postponeSerialisation && !node.serialisationRequestBusy) {
            scheduleSerialisationFlush()
        }
    }

    function flushIfQueued () {
        if (node.queuedSerialisationRequest && !node.closing && !node.postponeSerialisation && !node.serialisationRequestBusy) {
            scheduleSerialisationFlush()
        }
    }

    async function serialise () {
        let filePath = ''
        try {
            if (!FSAvailable && node.storeName === 'local_file_system') {
                return
            }
            const schedules = node.schedules || []
            const exportedSchedules = schedules
                .filter((item) => !item.isStatic)
                .map((item) => exportSchedule(item))

            const scheduleStates = {
                version: 2,
                schedules: exportedSchedules,
                ...(node.dynamicTopics ? { topics: [...(node.topics || [])] } : {})
            }
            if (node.storeName === 'NONE') {
                return
            }

            if (node.storeName === 'local_file_system') {
                try {
                    filePath = getPersistFilePath()
                    const fileData = JSON.stringify(scheduleStates)
                    const tmpPath = `${filePath}.tmp`
                    await fs.promises.writeFile(tmpPath, fileData, 'utf8')
                    await fs.promises.rename(tmpPath, filePath)
                } catch (err) {
                    node.error(`An error occurred while writing state to file '${filePath}' - (${err.message})`)
                }
            } else {
                const contextKey = 'state'
                const storeName = node.storeName || 'default'
                if (!node.contextAvailable || STORE_NAMES.indexOf(storeName) === -1) {
                    return
                }
                await contextSet(node.context(), contextKey, scheduleStates, storeName)
            }
        } catch (e) {
            node.error(`Error saving persistence data. ${e.message}`)
        } finally {
            node.queuedSerialisationRequest = null
        }
    }

    async function deserialise () {
        let filePath = ''
        const sendSchedules = () => {
            const uiSchedules = base.stores.state.getProperty(node.id, 'schedules') || []
            const msg = {
                ui_update: {
                    schedules: uiSchedules,
                    ...(node.dynamicTopics ? { topics: node.topics } : {})
                },
                event: 'init'
            }
            base.emit('msg-input:' + node.id, msg, node)
        }

        const restoreState = async (state) => {
            if (!state) {
                sendSchedules()
                return
            }

            if (Array.isArray(state.topics) && state.topics.length > 0) {
                node.topics = [...state.topics]
                node.dynamicTopics = true
                base.stores.state.set(base, node, null, 'topics', node.topics)
            }

            const { schedules: stateSchedules, needsUpgrade } = normalizeLegacyState(state)
            let shouldPersistUpgrade = needsUpgrade
            const schedules = node.schedules || []
            const cmds = []

            stateSchedules.forEach(schedule => {
                if (schedule.id === undefined || schedule.id === null) {
                    schedule.id = RED.util.generateId()
                }

                if (Array.isArray(schedule.days)) {
                    schedule.days = schedule.days.map(day => {
                        if (typeof day !== 'string') return day
                        return day.toLowerCase() === 'last' ? 'Last' : day.toLowerCase()
                    })
                }

                if (Array.isArray(schedule.solarDays)) {
                    schedule.solarDays = schedule.solarDays.map(day =>
                        typeof day === 'string' ? day.toLowerCase() : day
                    )
                }

                if (schedule.payloadType === 'custom') {
                    const normalizedStart = parseCustomPayload(node, schedule.payloadValue)
                    if (normalizedStart !== null && normalizedStart !== schedule.payloadValue) {
                        schedule.payloadValue = normalizedStart
                        shouldPersistUpgrade = true
                    }
                    if (['duration', 'time', 'solar'].includes(schedule.timespan)) {
                        const normalizedEnd = parseCustomPayload(node, schedule.endPayloadValue)
                        if (normalizedEnd !== null && normalizedEnd !== schedule.endPayloadValue) {
                            schedule.endPayloadValue = normalizedEnd
                            shouldPersistUpgrade = true
                        }
                    }
                }

                const result = validateCustomPayload(RED, node, schedule)
                if (result.valid === false) {
                    schedule.invalid = true
                    schedule.enabled = false
                    node.warn(result.message)
                }

                const cmd = generateTaskCmd(RED, node, schedule)
                if (Array.isArray(cmd)) {
                    cmd.forEach(c => {
                        if (c.primary) schedule.primaryTaskId = c.id
                        if (c.endSchedule) schedule.endTaskId = c.id
                        cmds.push(c)
                    })
                } else if (cmd) {
                    if (cmd.primary) {
                        schedule.primaryTaskId = cmd.id
                    }
                    cmds.push(cmd)
                }

                const nodeSchedule = getSchedule(node, schedule.id)
                if (nodeSchedule) {
                    node.schedules[node.schedules.indexOf(nodeSchedule)] = schedule
                } else {
                    schedules.push(schedule)
                }
            })

            const taskRunner = getTaskRunner()
            if (cmds.length > 0 && taskRunner) {
                try {
                    await taskRunner.updateTask(node, cmds, null)
                    taskRunner.updateNextStatus(node, true)

                    schedules.forEach(msgSchedule => {
                        const schedule = getSchedule(node, msgSchedule.id)
                        if (schedule) {
                            updateScheduleNextStatus(node, schedule, false)
                        } else {
                            console.debug('Schedule not found in schedules')
                        }
                    })
                } catch (error) {
                    console.error(error)
                }
            }

            if (shouldPersistUpgrade) {
                requestSerialisation()
            }

            const uiSchedules = updateUISchedules(base, node)
            const m = {
                ui_update: {
                    uiSchedules,
                    ...(node.dynamicTopics ? { topics: node.topics } : {})
                },
                event: 'load'
            }
            base.emit('msg-input:' + node.id, m, node)
            if (taskRunner) {
                taskRunner.updateNodeNextInfo(node)
            }
        }

        try {
            if (!FSAvailable && node.storeName === 'local_file_system') {
                return
            }

            if (node.storeName === 'NONE') {
                sendSchedules()
                return
            }
            if (node.storeName === 'local_file_system') {
                filePath = getPersistFilePath()
                try {
                    const fileData = await fs.promises.readFile(filePath, 'utf8')
                    const data = JSON.parse(fileData)
                    const state = data?.state || data
                    await restoreState(state)
                } catch (readErr) {
                    if (readErr.code === 'ENOENT') {
                        sendSchedules()
                        RED.log.debug(`scheduler: no persistence data found for node '${node.id}'.`)
                    } else {
                        throw readErr
                    }
                }
            } else {
                const storeName = node.storeName || 'default'
                const contextKey = 'state'
                if (!node.contextAvailable || STORE_NAMES.indexOf(storeName) === -1) {
                    sendSchedules()
                    return
                }
                const state = await contextGet(node.context(), contextKey, storeName)
                await restoreState(state)
            }
        } catch (error) {
            sendSchedules()
            node.error(`scheduler: Error loading persistence data '${filePath}'. ${error.message}`)
        }
    }

    return {
        getPersistFilePath,
        flushIfQueued,
        requestSerialisation,
        serialise,
        deserialise
    }
}

module.exports = {
    contextGet,
    contextSet,
    getStoreNames,
    normalizeLegacyState,
    createPersistenceManager
}
