const fs = require('fs')
const path = require('path')

const cronosjs = require('cronosjs-extended')
const analytics = require('node-debug-analytics')

const { version, name: packageName } = require('../package.json')

const { registerAdminRoutes } = require('./lib/admin-routes.js')
const { createCommandHandler } = require('./lib/command-handler.js')
const { SCHEDULER_DIR } = require('./lib/constants.js')
const { updateScheduleNextStatus } = require('./lib/cron-helpers.js')
const { createLocaleData, setLocale } = require('./lib/i18n.js')
const { createPersistenceManager, getStoreNames } = require('./lib/persistence.js')
const {
    _deleteTask,
    deleteAllTasksFromSchedules,
    generateScheduleObjectFromNodeOption,
    generateTaskCmd,
    getSchedule,
    getTasks,
    getUiSchedules
} = require('./lib/schedule-manager.js')
const { createTaskRunner } = require('./lib/task-runner.js')
const { checkForUpdate } = require('./lib/update-checker.js')

module.exports = function (RED) {
    let userDir = ''
    let persistPath = ''
    let FSAvailable = false
    let hasContextStores = false
    const STORE_NAMES = getStoreNames(RED)
    // when running tests, RED.settings.userDir & RED.settings.settingsFile (amongst others) are undefined
    const testMode = typeof RED.settings.userDir === 'undefined' && typeof RED.settings.settingsFile === 'undefined'
    if (testMode) {
        FSAvailable = false
        hasContextStores = false
    } else {
        userDir = RED.settings.userDir || ''
        persistPath = path.join(userDir, SCHEDULER_DIR)
        try {
            if (!fs.existsSync(persistPath)) {
                fs.mkdirSync(persistPath)
            }
            FSAvailable = fs.existsSync(persistPath)
        } catch (e) {
            if (e.code !== 'EEXIST') {
                RED.log.error(`scheduler: Error creating persistence folder '${persistPath}'. ${e.message}`)
                FSAvailable = false
            }
        }
        hasContextStores = STORE_NAMES.length > 2
    }

    const persistenceConfig = {
        FSAvailable,
        persistPath,
        STORE_NAMES
    }

    function SchedulerNode (config) {
        RED.nodes.createNode(this, config)
        const node = this
        const group = RED.nodes.getNode(config.group)
        if (!group) {
            node.error('No group configured')
            return
        }
        const base = group.getBase()

        // set locale
        config.locale = setLocale(config, RED.settings.lang)
        node.locale = config.locale
        node.localeData = createLocaleData(RED, node.locale)

        node.payloadType = config.payloadType || config.type || 'default'
        node.payload = config.payload
        node.crontab = config.crontab
        node.outputField = config.outputField || 'payload'
        node.timeZone = config.timeZone
        node.use24HourFormat = config.use24HourFormat
        config.firstDayOfWeek = config.firstDayOfWeek || 'sunday'

        node.options = config.options
        node.commandResponseMsgOutput = config.commandResponseMsgOutput || 'output1'
        node.defaultLocation = config.defaultLocation
        node.defaultLocationType = config.defaultLocationType
        node.outputs = config.outputs || 1
        node.sendStateInterval = config.sendStateInterval
        node.sendActiveState = config.sendActiveState
        node.sendInactiveState = config.sendInactiveState
        node.blockDuplicateMessages = Boolean(config.blockDuplicateMessages)
        node.lastSentPayloads = new Map()
        node.dynamicTopics = false
        node.topics = config.topics || ['Topic 1']
        node.customPayloads = config.customPayloads || []
        node.fanOut = false

        node.queuedSerialisationRequest = null
        node.serialisationRequestBusy = null
        node.postponeSerialisation = true
        node.serialisationTimer = null
        node.startupStatusTimer = null
        node.doneStatusTimer = null
        node.sendStateTask = null
        node.closing = false
        node.contextAvailable = hasContextStores

        // set ui option defaults
        config.uiOptionTime = config.uiOptionTime ?? true
        config.uiOptionSolar = config.uiOptionSolar ?? true
        config.uiOptionCron = config.uiOptionCron ?? true
        config.uiOptionPeriod = config.uiOptionPeriod ?? 'daily'
        config.uiOptionMinute = config.uiOptionMinute ?? true
        config.uiOptionHour = config.uiOptionHour ?? true
        config.uiOptionDay = config.uiOptionDay ?? true
        config.uiOptionWeek = config.uiOptionWeek ?? true
        config.uiOptionMonth = config.uiOptionMonth ?? true
        config.uiOptionYear = config.uiOptionYear ?? true
        config.uiOptionTopic = config.uiOptionTopic ?? true
        config.uiOptionTimespan = config.uiOptionTimespan ?? true
        config.uiOptionCustomOutput = config.uiOptionCustomOutput ?? true
        config.uiOptionNewTimePicker = config.uiOptionNewTimePicker ?? false

        if (!testMode) {
            checkForUpdate(version, packageName, (result) => {
                if (result) {
                    node.updateAvailable = config.updateAvailable = result.isUpdateAvailable
                    node.currentVersion = config.currentVersion = result.currentVersion
                    node.latestVersion = config.latestVersion = result.latestVersion
                    const m = { payload: { updateResult: { ...result } } }
                    base.emit('msg-input:' + node.id, m, node)
                }
            })
        }

        const hasStoreNameProperty = Object.prototype.hasOwnProperty.call(config, 'storeName') && typeof config.storeName === 'string'
        if (hasStoreNameProperty) {
            node.storeName = config.storeName
        } else {
            node.storeName = 'local_file_system'
        }

        if (node.storeName && node.storeName !== 'local_file_system' && STORE_NAMES.indexOf(node.storeName) < 0) {
            node.warn(`Invalid store name specified '${node.storeName}' - state will not be persisted for this node`)
            node.contextAvailable = false
        }

        if (config.commandResponseMsgOutput === 'output2') {
            node.outputs = 2
        } else if (config.commandResponseMsgOutput === 'fanOut') {
            node.outputs = 1 + (node.topics ? node.topics.length : 0)
            node.fanOut = true
        } else {
            config.commandResponseMsgOutput = 'output1'
        }
        node.statusUpdatePending = false

        let taskRunner = null
        const persistence = createPersistenceManager({
            RED,
            node,
            base,
            persistenceConfig,
            getTaskRunner: () => taskRunner
        })
        taskRunner = createTaskRunner({
            RED,
            node,
            base,
            getPersistence: () => persistence
        })
        const commandHandler = createCommandHandler({
            RED,
            node,
            config,
            base,
            version,
            packageName,
            taskRunner,
            persistence
        })

        const MAX_CLOCK_DIFF = Number(RED.settings.scheduler_MAX_CLOCK_DIFF || process.env.scheduler_MAX_CLOCK_DIFF || 5000)
        const clockMonitor = setInterval(async function timeChecker () {
            const oldTime = timeChecker.oldTime || new Date()
            const newTime = new Date()
            const timeDiff = newTime - oldTime
            timeChecker.oldTime = newTime
            if (Math.abs(timeDiff) >= MAX_CLOCK_DIFF) {
                node.log('System Time Change Detected - refreshing schedules! If the system time was not changed then this typically occurs due to blocking code elsewhere in your application')
                await taskRunner.refreshTasks(node)
            }
        }, 1000)

        ;(async function () {
            try {
                node.status({})
                node.nextDate = null

                if (!node.options) {
                    node.status({ fill: 'grey', shape: 'dot', text: 'Nothing set' })
                    return
                }

                node.tasks = []
                node.schedules = []
                const schedules = node.schedules
                base.stores.state.set(base, node, null, 'schedules', [])
                base.stores.state.set(base, node, null, 'topics', node.topics)
                const cmds = []
                for (let iOpt = 0; iOpt < node.options.length; iOpt++) {
                    const opt = node.options[iOpt]
                    const schedule = generateScheduleObjectFromNodeOption(RED, node, opt)
                    schedule.timespan = false
                    const cmd = generateTaskCmd(RED, node, schedule)
                    if (cmd) {
                        if (cmd.primary) {
                            schedule.primaryTaskId = cmd.id
                        }
                        cmds.push(cmd)
                    }

                    const nodeSchedule = getSchedule(node, schedule.id)
                    if (nodeSchedule) {
                        node.schedules[node.schedules.indexOf(nodeSchedule)] = schedule
                    } else {
                        node.schedules.push(schedule)
                    }
                    node.statusUpdatePending = true
                }

                if (cmds.length > 0) {
                    try {
                        await taskRunner.updateTask(node, cmds, null)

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

                await persistence.deserialise()
                if (node.closing) return

                node.startupStatusTimer = setTimeout(() => {
                    node.startupStatusTimer = null
                    if (!node.closing) {
                        taskRunner.updateNextStatus(node, true)
                    }
                }, 200)
                if (node.sendActiveState || node.sendInactiveState) {
                    const seconds = Number(node.sendStateInterval) || 60
                    const expression = cronosjs.CronosExpression.parse(`*/${seconds} * * * * *`)
                    if (node.sendStateTask) {
                        _deleteTask(node.sendStateTask)
                    }
                    node.sendStateTask = new cronosjs.CronosTask(expression)
                    node.sendStateTask
                        .on('run', (timestamp) => {
                            taskRunner.sendTopicMsg(node, timestamp)
                        })
                        .start()
                }

                taskRunner.sendTopicMsg(node, Date.now())

                if (!testMode) {
                    const data = { ...config }
                    data.schedules = getUiSchedules(base, node)
                    data.id = node.id
                    data.version = version
                    data.timeZone = config.timeZone || Intl.DateTimeFormat().resolvedOptions().timeZone
                    analytics(data, 'AKfycbyl1LXSmMQlJRXZ9cDt9PeeUUS34QeYHD2MdGDaw_X-4aXOlH3UCeYMXeBzO0HKN8wt')
                }
                node.postponeSerialisation = false
                persistence.flushIfQueued()
            } catch (err) {
                if (node.schedules) {
                    const tasks = getTasks(node)
                    tasks.forEach(task => task.stop())
                }
                node.status({ fill: 'red', shape: 'dot', text: 'Error creating schedule' })
                node.error(err)
            }
        })()

        node.on('close', async function (done) {
            node.closing = true
            node.postponeSerialisation = true
            if (node.serialisationTimer) {
                clearTimeout(node.serialisationTimer)
                node.serialisationTimer = null
            }
            if (node.startupStatusTimer) {
                clearTimeout(node.startupStatusTimer)
                node.startupStatusTimer = null
            }
            if (node.doneStatusTimer) {
                clearTimeout(node.doneStatusTimer)
                node.doneStatusTimer = null
            }
            if (node.sendStateTask) {
                _deleteTask(node.sendStateTask)
                node.sendStateTask = null
            }
            deleteAllTasksFromSchedules(node)
            if (node.lastSentPayloads) node.lastSentPayloads.clear()
            if (clockMonitor) clearInterval(clockMonitor)
            if (done && typeof done === 'function') done()
        })

        group.register(node, config, commandHandler.evts)
    }

    registerAdminRoutes(RED)
    RED.nodes.registerType('ui-scheduler', SchedulerNode)
}
