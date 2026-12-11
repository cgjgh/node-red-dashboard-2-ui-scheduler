const assert = require('node:assert/strict')
const { describe, it } = require('node:test')

function createMockRed () {
    const routes = {}
    const registeredTypes = {}

    const RED = {
        settings: {},
        auth: {
            needsPermission: () => (req, res, next) => next && next()
        },
        httpAdmin: {
            post: (route, ...handlers) => {
                routes[route] = handlers[handlers.length - 1]
            }
        },
        nodes: {
            registerType: (name, constructorFn) => {
                registeredTypes[name] = constructorFn
            },
            getNode: () => null
        },
        log: {
            error: () => {},
            warn: () => {},
            info: () => {},
            debug: () => {}
        },
        _: (key) => key
    }

    return { RED, routes, registeredTypes }
}

function createMockRes () {
    const res = {
        statusCode: 200,
        body: null,
        json (data) {
            this.body = data
            return this
        },
        sendStatus (code) {
            this.statusCode = code
            return this
        }
    }
    return res
}

describe('ui-scheduler node registration and admin routes', () => {
    it('registers the ui-scheduler node type and admin routes', () => {
        const { RED, routes, registeredTypes } = createMockRed()
        const initNode = require('../nodes/ui-scheduler.js')
        initNode(RED)

        assert.equal(typeof registeredTypes['ui-scheduler'], 'function')
        assert.equal(typeof routes['/ui-schedulerinject/:id'], 'function')
        assert.equal(typeof routes['/ui-scheduler/:id/:operation'], 'function')
    })

    it('returns timezone list for tz admin operation', async () => {
        const { RED, routes } = createMockRed()
        require('../nodes/ui-scheduler.js')(RED)

        const req = { params: { id: 'test-node', operation: 'tz' }, body: {} }
        const res = createMockRes()

        await routes['/ui-scheduler/:id/:operation'](req, res)

        assert.ok(Array.isArray(res.body) && res.body.length > 0)
        const tzNames = res.body.map(entry => entry.tz)
        assert.ok(tzNames.includes('Europe/London'))
        assert.ok(tzNames.includes('America/New_York'))
    })

    it('returns cron description and next date for expressionTip admin operation', async () => {
        const { RED, routes } = createMockRed()
        require('../nodes/ui-scheduler.js')(RED)

        const req = {
            params: { id: 'test-node', operation: 'expressionTip' },
            body: {
                expression: '0 0 12 * * *',
                expressionType: 'cron'
            }
        }
        const res = createMockRes()

        await routes['/ui-scheduler/:id/:operation'](req, res)

        assert.ok(res.body && typeof res.body === 'object')
        assert.equal(typeof res.body.description, 'string')
        assert.ok(res.body.description.length > 0)
        assert.ok(res.body.next, 'next occurrence should be present')
    })
})
