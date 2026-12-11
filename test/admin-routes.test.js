const assert = require('node:assert/strict')
const { describe, it } = require('node:test')

const { closeNode, createHarness, createMockRes } = require('./helpers/mock-red.js')

describe('nodes/lib/admin-routes', () => {
    it('handles POST /ui-schedulerinject/:id for valid, missing, and throwing nodes', async () => {
        let shouldThrow = false
        const { routes, createNode } = createHarness({
            onReceive: () => {
                if (shouldThrow) throw new Error('boom')
            }
        })
        const { node } = createNode({ id: 'inject-node' })

        try {
            const injectHandler = routes['/ui-schedulerinject/:id']
            assert.equal(typeof injectHandler, 'function')

            const okRes = createMockRes()
            injectHandler({ params: { id: 'inject-node' } }, okRes)
            assert.equal(okRes.statusCode, 200)
            assert.equal(node.receivedCount, 1)

            const missingRes = createMockRes()
            injectHandler({ params: { id: 'unknown-node' } }, missingRes)
            assert.equal(missingRes.statusCode, 404)

            shouldThrow = true
            const errRes = createMockRes()
            injectHandler({ params: { id: 'inject-node' } }, errRes)
            assert.equal(errRes.statusCode, 500)
            assert.equal(node.errors.length, 1)
        } finally {
            await closeNode(node)
        }
    })

    it('returns timezone list and dynamic schedules for GET-style POST admin operations', async () => {
        const { routes, createNode } = createHarness()
        const { node, evts } = createNode({
            id: 'dyn-node',
            topics: ['t1'],
            options: [
                {
                    id: 'static-1',
                    name: 'StaticOne',
                    topic: 't1',
                    enabled: true,
                    expressionType: 'cron',
                    expression: '0 0 8 * * *',
                    payloadType: 'true',
                    payload: true
                }
            ]
        })
        await new Promise(resolve => setTimeout(resolve, 20))

        try {
            await evts.onInput({
                payload: {
                    command: 'add',
                    schedule: {
                        name: 'DynOne',
                        topic: 't1',
                        enabled: true,
                        scheduleType: 'cron',
                        startCronExpression: '0 15 9 * * *',
                        timespan: false,
                        payloadType: true,
                        payloadValue: true
                    }
                }
            })

            const opHandler = routes['/ui-scheduler/:id/:operation']
            assert.equal(typeof opHandler, 'function')

            const tzRes = createMockRes()
            await opHandler({ params: { id: 'dyn-node', operation: 'tz' }, body: {} }, tzRes)
            assert.equal(tzRes.statusCode, 200)
            assert.ok(Array.isArray(tzRes.body) && tzRes.body.length > 0)

            const missingDynRes = createMockRes()
            await opHandler({ params: { id: 'no-such-node', operation: 'getDynamic' }, body: {} }, missingDynRes)
            assert.deepEqual(missingDynRes.body, [])

            const dynRes = createMockRes()
            await opHandler({ params: { id: 'dyn-node', operation: 'getDynamic' }, body: {} }, dynRes)
            assert.equal(dynRes.body.length, 1)
            assert.equal(dynRes.body[0].config.name, 'DynOne')
            assert.equal(dynRes.body[0].status.enabled, true)
        } finally {
            await closeNode(node)
        }
    })

    it('evaluates cron and solar expressionTip requests including fixed and env locations', async () => {
        const { routes } = createHarness({
            evaluateNodeProperty: (val, type, _node, _msg, cb) => {
                if (type === 'env' && val === 'SITE_COORDS') {
                    return cb(null, '40.7128 -74.0060')
                }
                return cb(null, val)
            }
        })
        const opHandler = routes['/ui-scheduler/:id/:operation']

        const cronRes = createMockRes()
        await opHandler({
            params: { id: 'any', operation: 'expressionTip' },
            body: { expressionType: 'cron', expression: '0 0 12 * * *', timeZone: 'UTC' }
        }, cronRes)
        assert.equal(cronRes.statusCode, 200)
        assert.ok(cronRes.body.description.includes('12:00'))
        assert.ok(cronRes.body.next)

        const fixedSolarRes = createMockRes()
        await opHandler({
            params: { id: 'any', operation: 'expressionTip' },
            body: {
                nodeId: 'n1',
                expressionType: 'solar',
                solarType: 'selected',
                solarEvents: 'sunrise',
                defaultLocationType: 'fixed',
                defaultLocation: '51.5074 -0.1278',
                offset: 5,
                timeZone: 'UTC'
            }
        }, fixedSolarRes)
        assert.equal(fixedSolarRes.statusCode, 200)
        assert.equal(fixedSolarRes.body.description, 'Sunrise')
        assert.ok(fixedSolarRes.body.next)

        const envSolarRes = createMockRes()
        await opHandler({
            params: { id: 'any', operation: 'expressionTip' },
            body: {
                nodeId: 'n1',
                expressionType: 'solar',
                solarType: 'selected',
                solarEvents: 'sunset',
                defaultLocationType: 'env',
                defaultLocation: 'SITE_LOC',
                env: [{ name: 'SITE_LOC', value: 'SITE_COORDS', type: 'env' }],
                timeZone: 'UTC'
            }
        }, envSolarRes)
        assert.equal(envSolarRes.statusCode, 200)
        assert.equal(envSolarRes.body.location, '40.7128 -74.0060')
        assert.equal(envSolarRes.body.description, 'Sunset')

        const placeholderSolarRes = createMockRes()
        await opHandler({
            params: { id: 'any', operation: 'expressionTip' },
            body: {
                nodeId: 'n1',
                expressionType: 'solar',
                solarType: 'selected',
                solarEvents: 'sunrise',
                location: '$' + '{MY_COORDS}',
                env: [{ name: 'MY_COORDS', value: '35.6762 139.6503', type: 'str' }],
                timeZone: 'UTC'
            }
        }, placeholderSolarRes)
        assert.equal(placeholderSolarRes.statusCode, 200)
        assert.equal(placeholderSolarRes.body.location, '35.6762 139.6503')
        assert.equal(placeholderSolarRes.body.description, 'Sunrise')
    })
})
