const assert = require('node:assert/strict')
const { describe, it } = require('node:test')

const { clearUpdateCheckCache } = require('../nodes/lib/update-checker.js')

const { closeNode, createHarness } = require('./helpers/mock-red.js')

const sampleCronSchedule = (name, overrides = {}) => ({
    name,
    topic: 't1',
    enabled: true,
    scheduleType: 'cron',
    startCronExpression: '0 0 9 * * *',
    timespan: false,
    payloadType: true,
    payloadValue: true,
    ...overrides
})

describe('nodes/lib/command-handler', () => {
    it('adds, updates, and warns on invalid schedules via add/update commands', async () => {
        const { createNode } = createHarness()
        const { node, evts } = createNode({ topics: ['t1', 't2'] })

        try {
            await evts.onInput({
                payload: {
                    command: 'add',
                    schedule: sampleCronSchedule('Morning')
                }
            })
            assert.equal(node.schedules.length, 1)
            assert.equal(node.schedules[0].name, 'Morning')
            assert.equal(node.schedules[0].isDynamic, true)

            const addedId = node.schedules[0].id
            await evts.onInput({
                payload: {
                    command: 'update',
                    schedule: sampleCronSchedule('Morning', { id: addedId, startCronExpression: '0 30 9 * * *' })
                }
            })
            assert.equal(node.schedules.length, 1)
            assert.equal(node.schedules[0].startCronExpression, '0 30 9 * * *')

            await evts.onInput({
                payload: {
                    command: 'add',
                    schedule: { name: 'Bad', topic: 't1', scheduleType: 'cron', startCronExpression: 'not valid' }
                }
            })
            assert.equal(node.schedules.length, 1)
            assert.ok(node.warnings.length > 0)
        } finally {
            await closeNode(node)
        }
    })

    it('handles status, export, debug, next, describe, and control-topic validation', async () => {
        const { createNode } = createHarness()
        const { node, evts } = createNode({
            topics: ['t1'],
            commandResponseMsgOutput: 'output2'
        })

        try {
            await evts.onInput({
                payload: {
                    command: 'add',
                    schedule: sampleCronSchedule('JobA')
                }
            })

            node.sent = []
            await evts.onInput({ topic: 'status', payload: 'JobA' })
            assert.equal(node.sent.length, 1)
            assert.equal(node.sent[0][0].payload.result.config.name, 'JobA')
            assert.equal(node.sent[0][1], null)

            await evts.onInput({ topic: 'status', payload: 'MissingJob' })
            assert.equal(node.sent.at(-1)[0].error, 'MissingJob not found')

            await evts.onInput({ topic: 'export', payload: 'JobA' })
            assert.equal(node.sent.at(-1)[0].payload.result.config.name, 'JobA')

            await evts.onInput({ topic: 'export', payload: 'MissingJob' })
            assert.equal(node.sent.at(-1)[0].error, 'MissingJob not found')

            await evts.onInput({ topic: 'debug', payload: 'JobA' })
            assert.equal(node.sent.at(-1)[0].payload.name, 'JobA')
            assert.ok(node.sent.at(-1)[0].payload.primary)

            await evts.onInput({ topic: 'next', payload: {} })
            assert.equal(node.sent.at(-1)[0].payload.name, 'JobA')
            assert.ok(node.sent.at(-1)[0].payload.next)

            await evts.onInput({
                payload: {
                    command: 'describe',
                    expressionType: 'cron',
                    expression: '0 15 10 * * *'
                }
            })
            assert.equal(node.sent.at(-1)[0].payload.result.valid, true)

            // Control topic expecting string name rejects non-string payload
            await evts.onInput({ topic: 'status', payload: 123 })
            assert.ok(node.errors.some(e => String(e).includes("Control topic 'status'")))
        } finally {
            await closeNode(node)
        }
    })

    it('handles bulk filter commands, pause/start/stop, and remove/clear', async () => {
        const { createNode } = createHarness()
        const { node, evts } = createNode({
            topics: ['t1', 't2'],
            options: [
                {
                    id: 'static-1',
                    name: 'StaticJob',
                    topic: 't1',
                    enabled: true,
                    expressionType: 'cron',
                    expression: '0 0 8 * * *',
                    payloadType: 'true',
                    payload: true
                }
            ]
        })

        // Allow startup IIFE to add static schedule before bulk commands
        await new Promise(resolve => setTimeout(resolve, 20))

        try {
            await evts.onInput({
                payload: {
                    command: 'add',
                    schedule: sampleCronSchedule('DynJob', { topic: 't2', enabled: true })
                }
            })
            assert.equal(node.schedules.length, 2)

            node.sent = []
            await evts.onInput({ topic: 'list-all', payload: {} })
            assert.equal(node.sent.at(-1)[0].payload.result.length, 2)

            await evts.onInput({ topic: 'status-all-dynamic', payload: {} })
            assert.equal(node.sent.at(-1)[0].payload.result.length, 1)
            assert.equal(node.sent.at(-1)[0].payload.result[0].config.name, 'DynJob')

            await evts.onInput({ topic: 'export-all-static', payload: {} })
            assert.equal(node.sent.at(-1)[0].payload.result.length, 1)
            assert.equal(node.sent.at(-1)[0].payload.result[0].name, 'StaticJob')

            await evts.onInput({ topic: 'debug-all', payload: {} })
            assert.equal(node.sent.at(-1)[0].payload.length, 2)

            await evts.onInput({ topic: 'pause-all', payload: {} })
            assert.equal(node.schedules.every(s => !s.primaryTask.task.isRunning), true)

            await evts.onInput({ topic: 'start-all', payload: {} })
            assert.equal(node.schedules.every(s => s.primaryTask.task.isRunning), true)

            await evts.onInput({ topic: 'stop', payload: 'DynJob' })
            const dyn = node.schedules.find(s => s.name === 'DynJob')
            assert.equal(dyn.primaryTask.task.isRunning, false)

            await evts.onInput({ topic: 'remove', payload: 'DynJob' })
            assert.equal(node.schedules.length, 1)
            assert.equal(node.schedules[0].name, 'StaticJob')

            await evts.onInput({ topic: 'clear', payload: {} })
            assert.equal(node.schedules.length, 0)
        } finally {
            await closeNode(node)
        }
    })

    it('formats next command with node timeZone and use24HourFormat (#62) and emits inactive state when only timespan schedule is disabled (#73)', async () => {
        const { createNode } = createHarness()
        const { node, evts } = createNode({
            topics: ['t1'],
            timeZone: 'Australia/Sydney',
            use24HourFormat: true,
            locale: 'en',
            sendActiveState: true,
            sendInactiveState: true
        })

        try {
            await evts.onInput({
                payload: {
                    command: 'add',
                    schedule: {
                        name: 'AllDay',
                        topic: 't1',
                        enabled: true,
                        scheduleType: 'time',
                        period: 'daily',
                        days: ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'],
                        time: '17:28',
                        endTime: '17:28',
                        timespan: 'time',
                        payloadType: 'true_false',
                        payloadValue: true,
                        endPayloadValue: false
                    }
                }
            })
            await new Promise(resolve => setTimeout(resolve, 20))
            const addedId = node.schedules[0].id

            node.sent = []
            await evts.onInput({ topic: 'next', payload: {} })
            const nextPayload = node.sent.at(-1)[0].payload
            assert.equal(nextPayload.timeZone, 'Australia/Sydney')
            assert.ok(nextPayload.nextLocal.includes('17:28:00'), `expected 24h time in ${nextPayload.nextLocal}`)

            node.sent = []
            await evts.beforeSend({
                action: 'setEnabled',
                payload: { id: addedId, enabled: false }
            })
            await new Promise(resolve => setImmediate(resolve))
            assert.ok(node.sent.length >= 1)
            assert.equal(node.sent.at(-1)[0].topic, 't1')
            assert.equal(node.sent.at(-1)[0].payload, false)
        } finally {
            await closeNode(node)
        }
    })

    it('triggers individual and bulk schedules on fanOut pins and reports missing triggers', async () => {
        const { createNode } = createHarness()
        const { node, evts } = createNode({
            topics: ['t1', 't2'],
            commandResponseMsgOutput: 'fanOut'
        })

        try {
            await evts.onInput({
                payload: [
                    { command: 'add', schedule: sampleCronSchedule('First', { topic: 't1' }) },
                    { command: 'add', schedule: sampleCronSchedule('Second', { topic: 't2' }) }
                ]
            })

            node.sent = []
            await evts.onInput({ topic: 'trigger', payload: 'Second' })
            await new Promise(resolve => setImmediate(resolve))
            assert.equal(node.sent.length, 1)
            assert.equal(node.sent[0][0], null)
            assert.equal(node.sent[0][1], null)
            assert.equal(node.sent[0][2].manualTrigger, true)
            assert.equal(node.sent[0][2].scheduledEvent, false)

            node.sent = []
            await evts.onInput({ topic: 'trigger-all', payload: {} })
            await new Promise(resolve => setImmediate(resolve))
            assert.equal(node.sent.length, 2)

            const errMsg = { topic: 'trigger', payload: 'DoesNotExist' }
            await evts.onInput(errMsg)
            assert.match(errMsg.error.message, /Cannot find schedule named 'DoesNotExist'/)
        } finally {
            await closeNode(node)
        }
    })

    it('processes UI beforeSend actions: submit, setEnabled, requestStatus, describe, exportSchedule, and remove', async () => {
        const { createNode, emitted } = createHarness()
        const customObj = { value: 42 }
        const { node, evts } = createNode({
            topics: ['t1'],
            customPayloads: [{ id: 'custom-1', value: customObj }]
        })

        try {
            await evts.beforeSend({
                action: 'submit',
                payload: {
                    schedules: [
                        sampleCronSchedule('UiJob', {
                            id: 'ui-1',
                            payloadType: 'custom',
                            payloadValue: 'custom-1'
                        })
                    ]
                }
            })
            assert.equal(node.schedules.length, 1)

            await evts.beforeSend({
                action: 'setEnabled',
                payload: { id: 'ui-1', enabled: false }
            })
            assert.equal(node.schedules[0].primaryTask.task.isRunning, false)

            await evts.beforeSend({
                action: 'setEnabled',
                payload: { ids: ['ui-1'], enabled: true }
            })
            assert.equal(node.schedules[0].primaryTask.task.isRunning, true)

            await evts.beforeSend({
                action: 'requestStatus',
                payload: { id: 'ui-1' }
            })
            assert.ok(emitted.some(e => e.msg.event === 'update'))

            await evts.beforeSend({
                action: 'describe',
                payload: { cronExpression: '0 0 12 * * *' }
            })
            const described = emitted.find(e => e.msg.event === 'describe')
            assert.ok(described)
            assert.equal(described.msg.payload.cronExpression.valid, true)

            await evts.beforeSend({
                action: 'exportSchedule',
                payload: { id: 'ui-1' }
            })
            const exported = emitted.find(e => e.msg.event === 'export-schedule')
            assert.ok(exported)
            assert.deepEqual(exported.msg.payload.exportResult.payloadValue, customObj)

            await evts.beforeSend({
                action: 'remove',
                payload: { id: 'ui-1' }
            })
            assert.equal(node.schedules.length, 0)
        } finally {
            await closeNode(node)
        }
    })

    it('uses cache for silent checkUpdate and bypasses cache for manual checkUpdate', async () => {
        const { createNode, emitted } = createHarness()
        const { node, evts } = createNode({ topics: ['t1'] })
        const originalFetch = globalThis.fetch
        let fetchCount = 0

        clearUpdateCheckCache()
        globalThis.fetch = async () => {
            fetchCount++
            return {
                ok: true,
                json: async () => ({ version: '9.9.9' })
            }
        }

        try {
            await evts.beforeSend({ action: 'checkUpdate', silent: true })
            await new Promise(resolve => setTimeout(resolve, 20))
            assert.equal(fetchCount, 1)

            // Silent repeat uses cached result without fetching again
            await evts.beforeSend({ action: 'checkUpdate', silent: true })
            await new Promise(resolve => setTimeout(resolve, 20))
            assert.equal(fetchCount, 1)

            // Manual checkUpdate (!silent) bypasses cache and triggers fresh fetch
            await evts.beforeSend({ action: 'checkUpdate' })
            await new Promise(resolve => setTimeout(resolve, 20))
            assert.equal(fetchCount, 2)

            const updateEvents = emitted.filter(e => e.msg.event === 'updateCheck')
            assert.equal(updateEvents.length, 3)
            assert.equal(updateEvents[0].msg.silent, true)
            assert.equal(updateEvents[2].msg.silent, undefined)
        } finally {
            globalThis.fetch = originalFetch
            clearUpdateCheckCache()
            await closeNode(node)
        }
    })

    it('supports set-topics, add-topics, remove-topics, and list-topics commands (#41)', async () => {
        const { createNode, emitted, base } = createHarness()
        const { node, evts } = createNode({
            topics: ['Initial'],
            commandResponseMsgOutput: 'output1'
        })

        try {
            await evts.onInput({ topic: 'list-topics', payload: {} })
            assert.equal(node.sent.length, 1)
            assert.deepEqual(node.sent[0][0].payload.result, ['Initial'])

            node.sent = []
            await evts.onInput({ topic: 'set-topics', payload: ['  Kitchen ', 'Living Room', 'Kitchen', ''] })
            assert.deepEqual(node.topics, ['Kitchen', 'Living Room'])
            assert.equal(node.dynamicTopics, true)
            assert.deepEqual(base.stores.state.getProperty(node.id, 'topics'), ['Kitchen', 'Living Room'])
            assert.deepEqual(node.sent[0][0].payload.result, ['Kitchen', 'Living Room'])
            assert.ok(emitted.some(e => e.msg.event === 'topics-update' && JSON.stringify(e.msg.ui_update.topics) === '["Kitchen","Living Room"]'))

            node.sent = []
            await evts.onInput({ topic: 'add-topics', payload: 'Office' })
            assert.deepEqual(node.topics, ['Kitchen', 'Living Room', 'Office'])
            assert.deepEqual(node.sent[0][0].payload.result, ['Kitchen', 'Living Room', 'Office'])

            node.sent = []
            await evts.onInput({ payload: { command: 'remove-topics', topics: ['Living Room'] } })
            assert.deepEqual(node.topics, ['Kitchen', 'Office'])
            assert.deepEqual(node.sent[0][0].payload.result, ['Kitchen', 'Office'])

            // Cannot remove all topics
            node.sent = []
            await evts.onInput({ topic: 'remove-topics', payload: ['Kitchen', 'Office'] })
            assert.deepEqual(node.topics, ['Kitchen', 'Office'])
            assert.match(node.sent[0][0].error, /Cannot remove all topics/)

            // Empty set-topics returns error
            node.sent = []
            await evts.onInput({ topic: 'set-topics', payload: ['   '] })
            assert.deepEqual(node.topics, ['Kitchen', 'Office'])
            assert.match(node.sent[0][0].error, /At least one valid topic/)
        } finally {
            await closeNode(node)
        }
    })
})
