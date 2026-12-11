const assert = require('node:assert/strict')
const { describe, it } = require('node:test')

const { DEFAULT_LOCALE_DATA } = require('../nodes/lib/constants.js')
const { createTaskRunner, evaluateNodeProperty } = require('../nodes/lib/task-runner.js')

function createMockRED (evalOverride) {
    return {
        _: (key) => key,
        util: {
            generateId: () => 'gen-id',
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

        const base = { emit: () => {}, stores: { state: { set: () => {} } } }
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

        const base = { emit: () => {}, stores: { state: { set: () => {} } } }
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

    it('updates node status cleanly for empty, stopped, upcoming, and done states', () => {
        const red = createMockRED()
        const node = createMockNode()
        const base = { emit: () => {}, stores: { state: { set: () => {} } } }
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
})
