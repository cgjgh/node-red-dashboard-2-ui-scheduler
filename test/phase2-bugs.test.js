const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { describe, it } = require('node:test')

function createHarness (options = {}) {
    let seq = 0
    const registeredTypes = {}
    const stateMap = new Map()
    const base = {
        emit: () => {},
        stores: {
            state: {
                set (_base, node, _msg, key, value) {
                    stateMap.set(`${node.id}:${key}`, value)
                },
                getProperty (nodeId, key) {
                    return stateMap.get(`${nodeId}:${key}`)
                }
            }
        }
    }

    const groups = new Map()
    let latestEvts = null
    if (options.withGroup !== false) {
        groups.set('group-1', {
            getBase: () => base,
            register: (_node, _config, evts) => {
                latestEvts = evts
            }
        })
    }

    const RED = {
        settings: options.settings || {},
        auth: {
            needsPermission: () => (_req, _res, next) => next && next()
        },
        httpAdmin: {
            post: () => {}
        },
        nodes: {
            registerType: (name, ctor) => {
                registeredTypes[name] = ctor
            },
            createNode: (node, config) => {
                node.id = config.id || `node-${++seq}`
                node.errors = []
                node.warnings = []
                node.handlers = {}
                node.status = () => {}
                node.send = () => {}
                node.log = () => {}
                node.debug = () => {}
                node.warn = (msg) => {
                    node.warnings.push(msg)
                }
                node.error = (msg) => {
                    node.errors.push(msg)
                }
                node.on = (event, fn) => {
                    node.handlers[event] = fn
                }
                node.context = () => ({})
            },
            getNode: (id) => groups.get(id) || null
        },
        log: {
            error: () => {},
            warn: () => {},
            info: () => {},
            debug: () => {}
        },
        util: {
            generateId: () => `id-${++seq}`,
            cloneMessage: (msg) => structuredClone(msg),
            setMessageProperty: (msg, prop, val) => {
                msg[prop] = val
            },
            evaluateNodeProperty: (val, _type, _node, _msg, cb) => cb(null, val)
        },
        _: options.translate || ((key) => key)
    }

    require('../nodes/ui-scheduler.js')(RED)
    const SchedulerNode = registeredTypes['ui-scheduler']

    function createNode (config = {}) {
        const instance = {}
        SchedulerNode.call(instance, {
            id: config.id || `sched-${++seq}`,
            group: config.group === undefined ? 'group-1' : config.group,
            options: [],
            ...config
        })
        return { node: instance, evts: latestEvts }
    }

    return { createNode }
}

function closeNode (node) {
    return new Promise((resolve) => {
        if (typeof node.handlers?.close === 'function') {
            node.handlers.close.call(node, resolve)
        } else {
            resolve()
        }
    })
}

describe('phase 2 bug, leak, and isolation fixes', () => {
    it('logs an error and exits cleanly when group is missing', () => {
        const { createNode } = createHarness({ withGroup: false })
        const { node } = createNode({ group: 'missing-group' })

        assert.deepEqual(node.errors, ['No group configured'])
    })

    it('clears timers and stops sendStateTask on node close', async () => {
        const { createNode } = createHarness()
        const { node } = createNode({
            sendActiveState: true,
            sendStateInterval: 60
        })

        try {
            // Allow async init IIFE to register startup timer & sendStateTask
            await new Promise((resolve) => setTimeout(resolve, 20))
            assert.ok(node.sendStateTask, 'sendStateTask should be created when sendActiveState is enabled')

            await closeNode(node)
            assert.equal(node.closing, true)
            assert.equal(node.sendStateTask, null)
            assert.equal(node.serialisationTimer, null)
            assert.equal(node.startupStatusTimer, null)
        } finally {
            await closeNode(node)
        }
    })

    it('isolates localeData and contextAvailable across multiple nodes', async () => {
        const translations = {
            'ui-scheduler.solarEvents.sunrise': 'Sonnenaufgang',
            'ui-scheduler.days.monday': 'Montag',
            'ui-scheduler.days.monday.short': 'Mo',
            'ui-scheduler.label.future': 'in {time}',
            'ui-scheduler.label.past': 'vor {time}',
            'ui-scheduler.label.never': 'Nie',
            'ui-scheduler.label.lessThanASecond': 'Weniger als eine Sekunde'
        }
        const { createNode } = createHarness({
            settings: {
                userDir: undefined,
                settingsFile: undefined,
                contextStorage: { default: {}, memoryOnly: {} }
            },
            translate: (key) => translations[key] || key
        })

        const { node: nodeDe } = createNode({ id: 'n-de', locale: 'de', storeName: 'default' })
        const { node: nodeInvalidStore } = createNode({ id: 'n-bad', locale: 'en', storeName: 'nonexistent_store' })

        try {
            assert.equal(nodeDe.locale, 'de')
            assert.equal(nodeInvalidStore.locale, 'en')
            assert.notEqual(nodeDe.localeData, nodeInvalidStore.localeData)
            assert.equal(nodeInvalidStore.contextAvailable, false)
            assert.equal(nodeDe.localeData.never, 'Nie')
        } finally {
            await closeNode(nodeDe)
            await closeNode(nodeInvalidStore)
        }
    })

    it('validates yearly month/day limits and cron startCronExpression via add command', async () => {
        const { createNode } = createHarness()
        const { node, evts } = createNode({ options: [], topics: ['t1'] })

        try {
            await new Promise((resolve) => setTimeout(resolve, 20))

            // Valid leap-day yearly schedule using string month
            await evts.onInput({
                payload: {
                    command: 'add',
                    schedule: {
                        name: 'leap-day',
                        topic: 't1',
                        enabled: true,
                        scheduleType: 'time',
                        period: 'yearly',
                        month: 'february',
                        days: 29,
                        time: '09:00',
                        timespan: false,
                        payloadType: true,
                        payloadValue: true
                    }
                }
            })
            await new Promise((resolve) => setTimeout(resolve, 20))
            assert.equal(node.warnings.length, 0)
            assert.equal(node.schedules.length, 1)
            assert.equal(node.schedules[0].month, 'february')

            // Invalid Feb 30 should warn and not be added
            await evts.onInput({
                payload: {
                    command: 'add',
                    schedule: {
                        name: 'bad-feb',
                        topic: 't1',
                        enabled: true,
                        scheduleType: 'time',
                        period: 'yearly',
                        month: 'february',
                        days: 30,
                        time: '09:00',
                        timespan: false,
                        payloadType: true,
                        payloadValue: true
                    }
                }
            })
            assert.equal(node.warnings.length, 1)
            assert.equal(node.schedules.length, 1)

            // Invalid April 31 using numeric month should warn and not be added
            await evts.onInput({
                payload: {
                    command: 'add',
                    schedule: {
                        name: 'bad-apr',
                        topic: 't1',
                        enabled: true,
                        scheduleType: 'time',
                        period: 'yearly',
                        month: 4,
                        days: 31,
                        time: '09:00',
                        timespan: false,
                        payloadType: true,
                        payloadValue: true
                    }
                }
            })
            assert.equal(node.warnings.length, 2)
            assert.equal(node.schedules.length, 1)

            // Cron schedule using startCronExpression should validate and preserve startCronExpression
            await evts.onInput({
                payload: {
                    command: 'add',
                    schedule: {
                        name: 'cron-sched',
                        topic: 't1',
                        enabled: true,
                        scheduleType: 'cron',
                        startCronExpression: '0 */5 * * * *',
                        timespan: false,
                        payloadType: true,
                        payloadValue: true
                    }
                }
            })
            await new Promise((resolve) => setTimeout(resolve, 20))
            assert.equal(node.warnings.length, 2)
            assert.equal(node.schedules.length, 2)
            assert.equal(node.schedules[1].startCronExpression, '0 */5 * * * *')
        } finally {
            await closeNode(node)
        }
    })

    it('scopes every CSS rule in ui-scheduler.css under .nrdb2-ui-scheduler', () => {
        const cssPath = path.resolve(__dirname, '..', 'ui', 'stylesheets', 'ui-scheduler.css')
        const css = fs.readFileSync(cssPath, 'utf8')
        const stripped = css.replace(/\/\*[\s\S]*?\*\//g, '')
        const selectors = stripped
            .split('}')
            .map(block => block.split('{')[0].trim())
            .filter(Boolean)

        assert.ok(selectors.length > 0, 'CSS should contain selector blocks')
        for (const selector of selectors) {
            assert.ok(
                selector.startsWith('.nrdb2-ui-scheduler'),
                `Selector "${selector}" must be scoped under .nrdb2-ui-scheduler`
            )
        }
    })
})
