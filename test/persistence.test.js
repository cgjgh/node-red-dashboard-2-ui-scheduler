const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { describe, it } = require('node:test')

const {
    createPersistenceManager,
    normalizeLegacyState
} = require('../nodes/lib/persistence.js')

describe('nodes/lib/persistence', () => {
    it('normalizes v2, legacy dynamicSchedules, and empty/null states', () => {
        assert.deepEqual(normalizeLegacyState(null), { schedules: [], needsUpgrade: false })
        assert.deepEqual(normalizeLegacyState({}), { schedules: [], needsUpgrade: false })

        const v2 = normalizeLegacyState({
            version: 2,
            schedules: [{ id: 's1', name: 'S1' }]
        })
        assert.equal(v2.needsUpgrade, false)
        assert.equal(v2.schedules.length, 1)

        const legacy = normalizeLegacyState({
            dynamicSchedules: [
                { topic: 'T1', schedule: { name: 'A', hasDuration: true } },
                { name: 'B', schedule: { name: 'B', hasDuration: false } },
                { name: 'C', schedule: { name: 'C', hasDuration: 'time' } },
                { name: 'D', schedule: { name: 'D', hasEndTime: true } },
                { name: 'E', schedule: { name: 'E', hasEndTime: false } }
            ]
        })
        assert.equal(legacy.needsUpgrade, true)
        assert.deepEqual(legacy.schedules.map(s => s.timespan), ['duration', false, 'time', 'time', false])
    })

    it('performs atomic serialise and deserialise roundtrip in temp directory', async () => {
        const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ui-scheduler-persist-'))
        try {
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
            const RED = {
                log: { debug: () => {} },
                util: { generateId: () => 'gen-1' },
                _: (k) => k
            }
            const node = {
                id: 'persist-node',
                storeName: 'local_file_system',
                closing: false,
                postponeSerialisation: false,
                contextAvailable: false,
                schedules: [
                    {
                        id: 'dyn-1',
                        name: 'Dynamic 1',
                        topic: 'Topic 1',
                        enabled: true,
                        scheduleType: 'cron',
                        startCronExpression: '0 */5 * * * *',
                        timespan: false,
                        payloadType: true,
                        payloadValue: true,
                        isDynamic: true
                    },
                    {
                        id: 'stat-1',
                        name: 'Static 1',
                        topic: 'Topic 1',
                        enabled: true,
                        scheduleType: 'cron',
                        startCronExpression: '0 0 * * * *',
                        isStatic: true
                    }
                ],
                warn: () => {},
                error: (msg) => { throw new Error(msg) }
            }

            let updatedCmds = null
            const taskRunner = {
                updateTask: async (_node, cmds) => { updatedCmds = cmds },
                updateNextStatus: () => {},
                updateNodeNextInfo: () => {}
            }

            const manager = createPersistenceManager({
                RED,
                node,
                base,
                persistenceConfig: {
                    FSAvailable: true,
                    persistPath: tmpDir,
                    STORE_NAMES: ['NONE', 'local_file_system']
                },
                getTaskRunner: () => taskRunner
            })

            await manager.serialise()

            const persistFile = manager.getPersistFilePath()
            assert.equal(fs.existsSync(persistFile), true)
            assert.equal(fs.existsSync(`${persistFile}.tmp`), false)

            const saved = JSON.parse(fs.readFileSync(persistFile, 'utf8'))
            assert.equal(saved.version, 2)
            assert.equal(saved.schedules.length, 1)
            assert.equal(saved.schedules[0].id, 'dyn-1')

            // Reset node.schedules and restore via deserialise
            node.schedules = []
            await manager.deserialise()
            assert.equal(node.schedules.length, 1)
            assert.equal(node.schedules[0].id, 'dyn-1')
            assert.ok(Array.isArray(updatedCmds) && updatedCmds.length === 1)
        } finally {
            fs.rmSync(tmpDir, { recursive: true, force: true })
        }
    })

    it('queues legacy v1 -> v2 upgrade during postponeSerialisation and preserves Last and non-array days', async () => {
        const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ui-scheduler-upgrade-'))
        const node = {
            id: 'legacy-node',
            storeName: 'local_file_system',
            closing: false,
            postponeSerialisation: true,
            serialisationTimer: null,
            queuedSerialisationRequest: null,
            serialisationRequestBusy: null,
            contextAvailable: false,
            locale: 'en',
            timeZone: 'UTC',
            use24HourFormat: true,
            schedules: [],
            warn: () => {},
            error: (msg) => { throw new Error(msg) }
        }

        try {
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
            const RED = {
                log: { debug: () => {} },
                util: { generateId: (() => { let n = 0; return () => `gen-${++n}` })() },
                _: (k) => k
            }
            const taskRunner = {
                updateTask: async () => {},
                updateNextStatus: () => {},
                updateNodeNextInfo: () => {}
            }

            const manager = createPersistenceManager({
                RED,
                node,
                base,
                persistenceConfig: {
                    FSAvailable: true,
                    persistPath: tmpDir,
                    STORE_NAMES: ['NONE', 'local_file_system']
                },
                getTaskRunner: () => taskRunner
            })

            const legacyState = {
                dynamicSchedules: [
                    {
                        name: 'Monthly Last',
                        schedule: {
                            id: 'm1',
                            name: 'Monthly Last',
                            topic: 'Topic 1',
                            enabled: true,
                            scheduleType: 'time',
                            period: 'monthly',
                            days: [1, 'last', 'Monday'],
                            time: '09:00',
                            hasEndTime: false,
                            payloadType: true,
                            payloadValue: true
                        }
                    },
                    {
                        name: 'Yearly Number',
                        schedule: {
                            id: 'y1',
                            name: 'Yearly Number',
                            topic: 'Topic 1',
                            enabled: true,
                            scheduleType: 'time',
                            period: 'yearly',
                            month: 3,
                            days: 15,
                            time: '10:00',
                            hasDuration: false,
                            payloadType: true,
                            payloadValue: true
                        }
                    }
                ]
            }

            fs.writeFileSync(manager.getPersistFilePath(), JSON.stringify(legacyState), 'utf8')

            await manager.deserialise()

            assert.ok(node.queuedSerialisationRequest)
            assert.equal(node.serialisationTimer, null)
            assert.deepEqual(node.schedules[0].days, [1, 'Last', 'monday'])
            assert.equal(node.schedules[1].days, 15)

            node.postponeSerialisation = false
            manager.flushIfQueued()
            assert.ok(node.serialisationTimer)

            await new Promise(resolve => setTimeout(resolve, 600))
            const upgraded = JSON.parse(fs.readFileSync(manager.getPersistFilePath(), 'utf8'))
            assert.equal(upgraded.version, 2)
            assert.equal(upgraded.schedules.length, 2)
        } finally {
            if (node.serialisationTimer) {
                clearTimeout(node.serialisationTimer)
                node.serialisationTimer = null
            }
            fs.rmSync(tmpDir, { recursive: true, force: true })
        }
    })

    it('auto-heals legacy object custom payloads on deserialise without invalidating (#66)', async () => {
        const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ui-scheduler-custom-heal-'))
        const node = {
            id: 'heal-node',
            storeName: 'local_file_system',
            closing: false,
            postponeSerialisation: true,
            serialisationTimer: null,
            queuedSerialisationRequest: null,
            serialisationRequestBusy: null,
            contextAvailable: false,
            locale: 'en',
            timeZone: 'UTC',
            use24HourFormat: true,
            customPayloads: [
                { id: 'cp-start', label: 'Start', value: { cmd: 'ON' }, type: 'json' },
                { id: 'cp-end', label: 'End', value: { cmd: 'OFF' }, type: 'json' }
            ],
            schedules: [],
            warn: () => {},
            error: (msg) => { throw new Error(msg) }
        }

        try {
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
            const RED = {
                log: { debug: () => {} },
                util: { generateId: () => 'gen-heal' },
                _: (k) => k
            }
            const taskRunner = {
                updateTask: async () => {},
                updateNextStatus: () => {},
                updateNodeNextInfo: () => {}
            }

            const manager = createPersistenceManager({
                RED,
                node,
                base,
                persistenceConfig: {
                    FSAvailable: true,
                    persistPath: tmpDir,
                    STORE_NAMES: ['NONE', 'local_file_system']
                },
                getTaskRunner: () => taskRunner
            })

            fs.writeFileSync(manager.getPersistFilePath(), JSON.stringify({
                version: 2,
                schedules: [
                    {
                        id: 's-heal',
                        name: 'Healed',
                        topic: 'Topic 1',
                        enabled: true,
                        scheduleType: 'cron',
                        startCronExpression: '0 0 9 * * *',
                        timespan: 'duration',
                        duration: 10,
                        payloadType: 'custom',
                        payloadValue: { id: 'cp-start', label: 'Start', value: { cmd: 'ON' }, type: 'json' },
                        endPayloadValue: { cmd: 'OFF' }
                    }
                ]
            }), 'utf8')

            await manager.deserialise()

            assert.equal(node.schedules[0].invalid, undefined)
            assert.equal(node.schedules[0].enabled, true)
            assert.equal(node.schedules[0].payloadValue, 'cp-start')
            assert.equal(node.schedules[0].endPayloadValue, 'cp-end')
            assert.ok(node.queuedSerialisationRequest)
        } finally {
            if (node.serialisationTimer) {
                clearTimeout(node.serialisationTimer)
                node.serialisationTimer = null
            }
            fs.rmSync(tmpDir, { recursive: true, force: true })
        }
    })

    it('serialises and deserialises dynamicTopics across restarts (#41)', async () => {
        const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ui-scheduler-topics-'))
        const node = {
            id: 'topics-node',
            storeName: 'local_file_system',
            closing: false,
            postponeSerialisation: false,
            serialisationTimer: null,
            queuedSerialisationRequest: null,
            serialisationRequestBusy: null,
            contextAvailable: false,
            topics: ['Alpha', 'Beta'],
            dynamicTopics: true,
            schedules: [],
            warn: () => {},
            error: (msg) => { throw new Error(msg) }
        }

        try {
            const emitted = []
            const stateMap = new Map()
            const base = {
                emit: (evt, msg) => emitted.push({ evt, msg }),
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
            const RED = {
                log: { debug: () => {} },
                util: { generateId: () => 'gen-t' },
                _: (k) => k
            }
            const manager = createPersistenceManager({
                RED,
                node,
                base,
                persistenceConfig: {
                    FSAvailable: true,
                    persistPath: tmpDir,
                    STORE_NAMES: ['NONE', 'local_file_system']
                },
                getTaskRunner: () => null
            })

            await manager.serialise()
            const persisted = JSON.parse(fs.readFileSync(manager.getPersistFilePath(), 'utf8'))
            assert.deepEqual(persisted.topics, ['Alpha', 'Beta'])

            // Reset node state and deserialise
            node.topics = ['Default']
            node.dynamicTopics = false
            await manager.deserialise()

            assert.equal(node.dynamicTopics, true)
            assert.deepEqual(node.topics, ['Alpha', 'Beta'])
            assert.deepEqual(stateMap.get(`${node.id}:topics`), ['Alpha', 'Beta'])
            const loadMsg = emitted.find(e => e.msg.event === 'load')
            assert.deepEqual(loadMsg.msg.ui_update.topics, ['Alpha', 'Beta'])
        } finally {
            if (node.serialisationTimer) {
                clearTimeout(node.serialisationTimer)
                node.serialisationTimer = null
            }
            fs.rmSync(tmpDir, { recursive: true, force: true })
        }
    })
})
