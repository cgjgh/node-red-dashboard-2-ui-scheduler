const assert = require('node:assert/strict')
const { beforeEach, describe, it } = require('node:test')

const { checkForUpdate, clearUpdateCheckCache } = require('../nodes/lib/update-checker.js')

function runCheck (currentVersion, packageName, options) {
    return new Promise((resolve) => {
        checkForUpdate(currentVersion, packageName, resolve, options)
    })
}

describe('nodes/lib/update-checker', () => {
    beforeEach(() => {
        clearUpdateCheckCache()
    })

    it('detects when a newer version is available and caches the result', async () => {
        let calls = 0
        const fetchImpl = async () => {
            calls++
            return {
                ok: true,
                json: async () => ({ version: '4.0.0' })
            }
        }

        const first = await runCheck('3.3.7', 'test-pkg', { fetchImpl })
        assert.deepEqual(first, {
            isUpdateAvailable: true,
            currentVersion: '3.3.7',
            latestVersion: '4.0.0'
        })
        assert.equal(calls, 1)

        const second = await runCheck('3.3.7', 'test-pkg', { fetchImpl })
        assert.deepEqual(second, first)
        assert.equal(calls, 1)
    })

    it('reports no update when already on latest version', async () => {
        const res = await runCheck('3.3.7', 'test-pkg', {
            bypassCache: true,
            fetchImpl: async () => ({
                ok: true,
                json: async () => ({ version: '3.3.7' })
            })
        })
        assert.equal(res.isUpdateAvailable, false)
    })

    it('returns null gracefully on HTTP error or network rejection', async () => {
        const httpErr = await runCheck('3.3.7', 'test-pkg', {
            bypassCache: true,
            fetchImpl: async () => ({ ok: false, status: 503 })
        })
        assert.equal(httpErr, null)

        const netErr = await runCheck('3.3.7', 'test-pkg', {
            bypassCache: true,
            fetchImpl: async () => { throw new Error('offline') }
        })
        assert.equal(netErr, null)
    })
})
