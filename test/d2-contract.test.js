const assert = require('node:assert/strict')
const path = require('node:path')
const { describe, it } = require('node:test')

const { assertValidD2Package } = require('@cgjgh/node-red-dashboard-2-test-kit/bundle')

describe('ui-scheduler Dashboard 2.0 contract', () => {
    it('passes assertValidD2Package()', () => {
        const summary = assertValidD2Package(path.resolve(__dirname, '..'))
        assert.equal(summary.valid, true)
        assert.equal(summary.widgets[0].component, 'UIScheduler')
    })
})
