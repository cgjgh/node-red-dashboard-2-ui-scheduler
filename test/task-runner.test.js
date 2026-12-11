const assert = require('node:assert/strict')
const { describe, it } = require('node:test')

const { DEFAULT_LOCALE_DATA } = require('../nodes/lib/constants.js')
const { createTaskRunner, evaluateNodeProperty } = require('../nodes/lib/task-runner.js')

function createMockRED (evalOverride) {
    let idSeq = 0
    return {
        _: (key) => key,
        util: {
            generateId: () => `gen-id-${++idSeq}`,
            evaluateNodeProperty: evalOverride || ((val, _type, _node, _msg, cb) => cb(null, val)),
            setMessageProperty: (msg, prop, val) => {
                const parts = String(prop).split('.')
                let cur = msg
                for (let i = 0; i < parts.length - 1; i++) {
                    if (!cur[parts[i]] || typeof cur[parts[i]] !== 'object') cur[parts[i]] = {}
                    cur = cur[parts[i]]
                }
                cur[parts[parts.length - 1]] = val
            }
        }
    }
}

function createMockNode (overrides = {}) {
    return {
        id: 'node-1',
        locale: 'en',
        timeZone: 'UTC',
        use24HourFormat: true,
        outputField: 'payload',
        commandResponseMsgOutput: 'output1',
        outputs: 1,
        fanOut: false,
        topics: ['t1'],
        customPayloads: [{ id: 'cp-1', value: { cmd: 'CUSTOM' } }],
        localeData: DEFAULT_LOCALE_DATA,
        schedules: [],
        statuses: [],
        sent: [],
        errors: [],
        warnings: [],
        doneStatusTimer: null,
        closing: false,
        status (s) {
            this.statuses.push(s)
        },
        send (m) {
            this.sent.push(m)
        },
        error (e) {
            this.errors.push(e)
        },
        warn (w) {
            this.warnings.push(w)
        },
        debug () {},
        ...overrides
    }
}

describe('nodes/lib/task-runner', () => {
    it('evaluates node properties asynchronously and propagates errors', async () => {
        const okRed = createMockRED((val, type, _node, _msg, cb) => cb(null, `${type}:${val}`))
        const val = await evaluateNodeProperty(okRed, 'foo', 'flow', {}, {})
        assert.equal(val, 'flow:foo')

        const errRed = createMockRED((_val, _type, _node, _msg, cb) => cb(new Error('eval failed')))
        await assert.rejects(
            () => evaluateNodeProperty(errRed, 'bad', 'flow', {}, {}),
            /eval failed/
        )
    })

    it('sends messages with date, none, json, bin, custom, default, flow, and nested outputField', async () => {
        const red = createMockRED((val, type, _node, _msg, cb) => cb(null, `resolved:${type}:${val}`))
        const node = createMockNode({ outputField: 'data.out' })
        const schedule = { id: 's1', name: 'Job', topic: 't1', enabled: false, scheduleType: 'cron', startCronExpression: '0 * * * * *' }
        node.schedules.push(schedule)

        const stateMap = new Map()
        const base = {
            emit: () => {},
            stores: {
                state: {
                    set (_b, n, _m, key, val) {
                        stateMap.set(`${n.id}:${key}`, val)
                    },
                    getProperty (nodeId, key) {
                        return stateMap.get(`${nodeId}:${key}`)
                    }
                }
            }
        }
        const runner = createTaskRunner({ RED: red, node, base, getPersistence: () => null })

        try {
            const makeTask = (payloadType, payload) => ({
                id: 'task-1',
                scheduleId: 's1',
                name: 'Job',
                node_topic: 't1',
                node_expressionType: 'cron',
                node_expression: '0 * * * * *',
                node_payloadType: payloadType,
                node_payload: payload,
                node_count: 0,
                node_limit: 0,
                isDynamic: true,
                isRunning: false
            })

            await runner.sendMsg(node, makeTask('date', null), 1000, true)
            assert.equal(typeof node.sent.at(-1)[0].data.out, 'number')
            assert.equal(node.sent.at(-1)[0].manualTrigger, true)
            assert.equal(node.sent.at(-1)[0].scheduledEvent, false)

            await runner.sendMsg(node, makeTask('none', 'ignored'), 1000, false)
            assert.equal(node.sent.at(-1)[0].data.out, '')
            assert.equal(node.sent.at(-1)[0].scheduledEvent, true)

            await runner.sendMsg(node, makeTask('json', { a: 1 }), 1000, false)
            assert.deepEqual(node.sent.at(-1)[0].data.out, { a: 1 })

            await runner.sendMsg(node, makeTask('bin', [65, 66]), 1000, false)
            assert.ok(Buffer.isBuffer(node.sent.at(-1)[0].data.out))
            assert.equal(node.sent.at(-1)[0].data.out.toString(), 'AB')

            await runner.sendMsg(node, makeTask('custom', 'cp-1'), 1000, false)
            assert.deepEqual(node.sent.at(-1)[0].data.out, { cmd: 'CUSTOM' })

            await runner.sendMsg(node, makeTask('default', ''), 1000, false)
            assert.equal(node.sent.at(-1)[0].data.out.config.name, 'Job')
            assert.equal(node.sent.at(-1)[0].scheduler, undefined)

            await runner.sendMsg(node, makeTask('flow', 'myVar'), 1000, false, true)
            assert.equal(node.sent.at(-1)[0].data.out, 'resolved:flow:myVar')
            assert.equal(node.sent.at(-1)[0].intervalTrigger, true)

            schedule.topic = 'unknown-topic'
            await runner.sendMsg(node, makeTask('str', 'hi'), 1000, false)
            assert.ok(node.errors.some(e => String(e).includes('unknown-topic')))
        } finally {
            if (node.doneStatusTimer) {
                clearTimeout(node.doneStatusTimer)
                node.doneStatusTimer = null
            }
        }
    })

    it('dispatches active and inactive topic state messages according to node flags', async () => {
        const red = createMockRED()
        const activeTask = {
            id: 'p1',
            scheduleId: 's-act',
            node_topic: 't1',
            node_expressionType: 'cron',
            node_expression: '0 * * * * *',
            node_payloadType: 'bool',
            node_payload: true,
            isRunning: true,
            isDynamic: true
        }
        const inactiveEndTask = {
            id: 'e2',
            scheduleId: 's-inact',
            node_topic: 't2',
            node_expressionType: 'cron',
            node_expression: '0 * * * * *',
            node_payloadType: 'bool',
            node_payload: false,
            isRunning: true,
            isDynamic: true
        }

        const node = createMockNode({
            topics: ['t1', 't2'],
            sendActiveState: true,
            sendInactiveState: false,
            schedules: [
                { id: 's-act', name: 'A', topic: 't1', timespan: 'time', active: true, primaryTask: { task: activeTask } },
                { id: 's-inact', name: 'B', topic: 't2', timespan: 'time', active: false, endTask: { task: inactiveEndTask } }
            ]
        })

        const stateMap = new Map()
        const base = {
            emit: () => {},
            stores: {
                state: {
                    set (_b, n, _m, key, val) {
                        stateMap.set(`${n.id}:${key}`, val)
                    },
                    getProperty (nodeId, key) {
                        return stateMap.get(`${nodeId}:${key}`)
                    }
                }
            }
        }
        const runner = createTaskRunner({ RED: red, node, base, getPersistence: () => null })

        runner.sendTopicMsg(node, 12345)
        await new Promise(resolve => setImmediate(resolve))
        assert.equal(node.sent.length, 1)
        assert.equal(node.sent[0][0].topic, 't1')
        assert.equal(node.sent[0][0].intervalTrigger, true)

        node.sent = []
        node.sendInactiveState = true
        runner.sendTopicMsg(node, 12345, ['t2'])
        await new Promise(resolve => setImmediate(resolve))
        assert.equal(node.sent.length, 1)
        assert.equal(node.sent[0][0].topic, 't2')
    })

    it('keeps disabled cron, solar, and date schedules disabled during refreshTasks (#48)', async () => {
        const red = createMockRED()
        const node = createMockNode({
            defaultLocation: '51.5074, -0.1278',
            defaultLocationType: 'fixed',
            topics: ['t1']
        })
        const stateMap = new Map()
        const base = {
            emit: () => {},
            stores: {
                state: {
                    set (_b, n, _m, key, val) {
                        stateMap.set(`${n.id}:${key}`, val)
                    },
                    getProperty (nodeId, key) {
                        return stateMap.get(`${nodeId}:${key}`)
                    }
                }
            }
        }
        const runner = createTaskRunner({ RED: red, node, base, getPersistence: () => null })

        try {
            const disabledCron = {
                id: 's-cron-off',
                name: 'DisabledCron',
                topic: 't1',
                enabled: false,
                scheduleType: 'cron',
                startCronExpression: '0 0 9 * * *',
                timespan: false,
                payloadType: true,
                payloadValue: true,
                isDynamic: true
            }
            const enabledCron = {
                id: 's-cron-on',
                name: 'EnabledCron',
                topic: 't1',
                enabled: true,
                scheduleType: 'cron',
                startCronExpression: '0 0 10 * * *',
                timespan: false,
                payloadType: true,
                payloadValue: true,
                isDynamic: true
            }
            const disabledSolar = {
                id: 's-solar-off',
                name: 'DisabledSolar',
                topic: 't1',
                enabled: false,
                scheduleType: 'solar',
                solarEvent: 'sunrise',
                offset: 0,
                timespan: false,
                payloadType: true,
                payloadValue: true,
                isDynamic: true
            }

            await runner.submitSchedule([disabledCron, enabledCron, disabledSolar])
            assert.equal(node.schedules.find(s => s.id === 's-cron-off').enabled, false)
            assert.equal(node.schedules.find(s => s.id === 's-solar-off').enabled, false)
            assert.equal(node.schedules.find(s => s.id === 's-cron-on').enabled, true)

            await runner.refreshTasks(node)

            const afterDisabledCron = node.schedules.find(s => s.id === 's-cron-off')
            const afterDisabledSolar = node.schedules.find(s => s.id === 's-solar-off')
            const afterEnabledCron = node.schedules.find(s => s.id === 's-cron-on')
            assert.equal(afterDisabledCron.enabled, false)
            assert.equal(afterDisabledCron.primaryTask.task.isRunning, false)
            assert.equal(afterDisabledSolar.enabled, false)
            assert.equal(afterDisabledSolar.primaryTask.task.isRunning, false)
            assert.equal(afterEnabledCron.enabled, true)
            assert.equal(afterEnabledCron.primaryTask.task.isRunning, true)
        } finally {
            node.schedules.forEach(s => {
                s.primaryTask?.task?.stop()
                s.endTask?.task?.stop()
            })
            if (node.doneStatusTimer) {
                clearTimeout(node.doneStatusTimer)
                node.doneStatusTimer = null
            }
        }
    })

    it('dispatches inactive/end payload for disabled timespan schedules (#73, #63, #60, #34)', async () => {
        const red = createMockRED()
        const node = createMockNode({
            topics: ['t1'],
            sendActiveState: true,
            sendInactiveState: true,
            schedules: [
                {
                    id: 's-disabled-stopped-task',
                    name: 'StoppedPlan',
                    topic: 't1',
                    enabled: false,
                    timespan: 'time',
                    active: false,
                    payloadType: 'true_false',
                    payloadValue: true,
                    endPayloadValue: false,
                    endTask: {
                        task: {
                            id: 'e-stopped',
                            scheduleId: 's-disabled-stopped-task',
                            node_topic: 't1',
                            node_expressionType: 'dates',
                            node_payloadType: 'bool',
                            node_payload: false,
                            isRunning: false,
                            isDynamic: true
                        }
                    }
                }
            ]
        })

        const stateMap = new Map()
        const base = {
            emit: () => {},
            stores: {
                state: {
                    set (_b, n, _m, key, val) {
                        stateMap.set(`${n.id}:${key}`, val)
                    },
                    getProperty (nodeId, key) {
                        return stateMap.get(`${nodeId}:${key}`)
                    }
                }
            }
        }
        const runner = createTaskRunner({ RED: red, node, base, getPersistence: () => null })

        runner.sendTopicMsg(node, 12345)
        await new Promise(resolve => setImmediate(resolve))
        assert.equal(node.sent.length, 1)
        assert.equal(node.sent[0][0].topic, 't1')
        assert.equal(node.sent[0][0].payload, false)
        assert.equal(node.sent[0][0].intervalTrigger, true)

        // Also works for a timespan schedule created/loaded disabled without an endTask object
        node.sent = []
        node.schedules = [
            {
                id: 's-disabled-no-task',
                name: 'NeverStarted',
                topic: 't1',
                enabled: false,
                scheduleType: 'time',
                timespan: 'time',
                active: false,
                payloadType: 'custom',
                payloadValue: 'cp-1',
                endPayloadValue: 'cp-1',
                isDynamic: true
            }
        ]
        runner.sendTopicMsg(node, 12345)
        await new Promise(resolve => setImmediate(resolve))
        assert.equal(node.sent.length, 1)
        assert.deepEqual(node.sent[0][0].payload, { cmd: 'CUSTOM' })

        // Respects sendInactiveState = false
        node.sent = []
        node.sendInactiveState = false
        runner.sendTopicMsg(node, 12345)
        await new Promise(resolve => setImmediate(resolve))
        assert.equal(node.sent.length, 0)
    })

    it('treats 00:00-00:00 daily schedule as active full-day period (#51)', async () => {
        const red = createMockRED()
        const node = createMockNode({
            topics: ['t1'],
            timeZone: 'UTC'
        })
        const stateMap = new Map()
        const base = {
            emit: () => {},
            stores: {
                state: {
                    set (_b, n, _m, key, val) {
                        stateMap.set(`${n.id}:${key}`, val)
                    },
                    getProperty (nodeId, key) {
                        return stateMap.get(`${nodeId}:${key}`)
                    }
                }
            }
        }
        const runner = createTaskRunner({ RED: red, node, base, getPersistence: () => null })

        try {
            await runner.submitSchedule([
                {
                    id: 'full-day',
                    name: 'FullDay',
                    topic: 't1',
                    enabled: true,
                    scheduleType: 'time',
                    period: 'daily',
                    days: ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'],
                    time: '00:00',
                    endTime: '00:00',
                    timespan: 'time',
                    payloadType: 'true_false',
                    payloadValue: true,
                    endPayloadValue: false,
                    isDynamic: true
                }
            ])
            await new Promise(resolve => setImmediate(resolve))

            const sched = node.schedules.find(s => s.id === 'full-day')
            assert.equal(sched.active, true)
            assert.ok(sched.endTask?.nextDate)
            const diffMs = new Date(sched.endTask.nextDate).getTime() - new Date(sched.primaryTask.lastDate).getTime()
            assert.equal(diffMs, 24 * 60 * 60 * 1000)
        } finally {
            node.schedules.forEach(s => {
                s.primaryTask?.task?.stop()
                s.endTask?.task?.stop()
            })
            if (node.doneStatusTimer) {
                clearTimeout(node.doneStatusTimer)
                node.doneStatusTimer = null
            }
        }
    })

    it('updates node status cleanly for empty, stopped, upcoming, and done states', () => {
        const red = createMockRED()
        const node = createMockNode()
        const stateMap = new Map()
        const base = {
            emit: () => {},
            stores: {
                state: {
                    set (_b, n, _m, key, val) {
                        stateMap.set(`${n.id}:${key}`, val)
                    },
                    getProperty (nodeId, key) {
                        return stateMap.get(`${nodeId}:${key}`)
                    }
                }
            }
        }
        const runner = createTaskRunner({ RED: red, node, base, getPersistence: () => null })

        try {
            runner.updateNextStatus(node, true)
            assert.deepEqual(node.statuses.at(-1), {})

            node.schedules.push({ id: 's1', name: 'Stopped', primaryTask: {}, endTask: {} })
            runner.updateNextStatus(node, true)
            assert.deepEqual(node.statuses.at(-1), { fill: 'grey', shape: 'dot', text: 'All stopped' })

            node.schedules[0].isStatic = true
            node.schedules[0].primaryTask.nextDate = new Date(Date.now() + 60000).toISOString()
            runner.updateNextStatus(node, true)
            assert.equal(node.statuses.at(-1).fill, 'blue')
            assert.equal(node.statuses.at(-1).shape, 'ring')
            assert.ok(node.statuses.at(-1).text.startsWith('Stopped-'))

            runner.updateDoneStatus(node, {})
            assert.equal(node.statuses.at(-1).fill, 'green')
            assert.equal(node.statusUpdatePending, true)
            assert.ok(node.doneStatusTimer)
        } finally {
            if (node.doneStatusTimer) {
                clearTimeout(node.doneStatusTimer)
                node.doneStatusTimer = null
            }
        }
    })

    it('blocks duplicate output messages per topic until value changes unless manually triggered (#49)', async () => {
        const red = createMockRED()
        const node = createMockNode({
            topics: ['t1', 't2'],
            blockDuplicateMessages: true,
            lastSentPayloads: new Map(),
            customPayloads: [
                { id: 'cp-on', value: { state: 'ON' } },
                { id: 'cp-off', value: { state: 'OFF' } }
            ]
        })
        const base = {
            emit: () => {},
            stores: { state: { set: () => {}, getProperty: () => [] } }
        }
        node.schedules.push({ id: 's1', name: 'S1', topic: 't1', enabled: true })
        node.schedules.push({ id: 's2', name: 'S2', topic: 't2', enabled: true })
        const runner = createTaskRunner({ RED: red, node, base, getPersistence: () => null })

        try {
            const taskT1True = {
                scheduleId: 's1',
                name: 'S1',
                node_topic: 't1',
                node_expressionType: 'cron',
                node_payloadType: 'bool',
                node_payload: true,
                isDynamic: true
            }
            const taskT1False = { ...taskT1True, node_payload: false }
            const taskT2True = { ...taskT1True, scheduleId: 's2', name: 'S2', node_topic: 't2' }
            const taskT1CustomOn = { ...taskT1True, node_payloadType: 'custom', node_payload: 'cp-on' }

            await runner.sendMsg(node, taskT1True, 1000, false, true)
            await runner.sendMsg(node, taskT1True, 2000, false, true) // blocked duplicate
            await runner.sendMsg(node, taskT2True, 2500, false, true) // separate topic allowed
            await runner.sendMsg(node, taskT1False, 3000, false, true) // changed value allowed
            await runner.sendMsg(node, taskT1False, 4000, false, true) // blocked duplicate
            await runner.sendMsg(node, taskT1False, 5000, true, false) // manualTrigger bypasses block
            await runner.sendMsg(node, taskT1CustomOn, 6000, false, true) // object payload allowed
            await runner.sendMsg(node, taskT1CustomOn, 7000, false, true) // object duplicate blocked

            assert.equal(node.sent.length, 5)
            assert.deepEqual(
                node.sent.map(arr => ({ topic: arr[0].topic, payload: arr[0].payload, manual: Boolean(arr[0].manualTrigger) })),
                [
                    { topic: 't1', payload: true, manual: false },
                    { topic: 't2', payload: true, manual: false },
                    { topic: 't1', payload: false, manual: false },
                    { topic: 't1', payload: false, manual: true },
                    { topic: 't1', payload: { state: 'ON' }, manual: false }
                ]
            )
        } finally {
            if (node.doneStatusTimer) {
                clearTimeout(node.doneStatusTimer)
                node.doneStatusTimer = null
            }
        }
    })

    it('schedules solar end task after next start for time-to-solar timespans (#71)', async () => {
        const red = createMockRED()
        const node = createMockNode({
            topics: ['t1'],
            timeZone: 'UTC',
            defaultLocation: '52.52, 13.405',
            defaultLocationType: 'fixed'
        })
        const stateMap = new Map()
        const base = {
            emit: () => {},
            stores: {
                state: {
                    set (_b, n, _m, key, val) {
                        stateMap.set(`${n.id}:${key}`, val)
                    },
                    getProperty (nodeId, key) {
                        return stateMap.get(`${nodeId}:${key}`)
                    }
                }
            }
        }
        const runner = createTaskRunner({ RED: red, node, base, getPersistence: () => null })

        try {
            await runner.submitSchedule([
                {
                    id: 'time-solar-1',
                    name: 'TimeToSolar',
                    topic: 't1',
                    enabled: true,
                    scheduleType: 'time',
                    period: 'daily',
                    days: ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'],
                    time: '08:00',
                    timespan: 'solar',
                    solarEventEnd: 'sunset',
                    offsetEnd: 0,
                    payloadType: 'true_false',
                    payloadValue: true,
                    endPayloadValue: false,
                    isDynamic: true
                }
            ])
            await new Promise(resolve => setImmediate(resolve))

            const sched = node.schedules.find(s => s.id === 'time-solar-1')
            assert.ok(sched.primaryTask?.nextDate)
            assert.ok(sched.endTask?.nextDate)
            assert.equal(sched.endTask.task.node_expressionType, 'solar')
            assert.equal(sched.endTask.task.node_solarEvents, 'sunset')
            if (!sched.active) {
                assert.ok(new Date(sched.endTask.nextDate) > new Date(sched.primaryTask.nextDate))
            }
        } finally {
            node.schedules.forEach(s => {
                s.primaryTask?.task?.stop()
                s.endTask?.task?.stop()
            })
            if (node.doneStatusTimer) {
                clearTimeout(node.doneStatusTimer)
                node.doneStatusTimer = null
            }
        }
    })
})
