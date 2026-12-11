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
})
