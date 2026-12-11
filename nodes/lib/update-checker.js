const semver = require('semver')

const { UPDATE_CHECK_TTL_MS } = require('./constants.js')

const updateCheckCache = new Map()

function clearUpdateCheckCache () {
    updateCheckCache.clear()
}

/**
 * Checks for updates of a specified npm package by comparing the current version
 * with the latest version available on the npm registry.
 *
 * @param {string} currentVersion - The current version of the package.
 * @param {string} packageName - The name of the package to check for updates.
 * @param {function} callback - A callback function receiving update status or null on failure.
 * @param {Object} [options={}] - Optional settings (`fetchImpl`, `bypassCache`).
 */
async function checkForUpdate (currentVersion, packageName, callback, options = {}) {
    const { fetchImpl = globalThis.fetch, bypassCache = false } = options
    const cacheKey = `${packageName}@${currentVersion}`
    if (!bypassCache) {
        const cached = updateCheckCache.get(cacheKey)
        if (cached && (Date.now() - cached.timestamp) < UPDATE_CHECK_TTL_MS) {
            callback(cached.result)
            return
        }
    }

    try {
        const url = `https://registry.npmjs.org/${encodeURIComponent(packageName)}/latest`
        const response = await fetchImpl(url, {
            signal: globalThis.AbortSignal.timeout(5000),
            headers: { Accept: 'application/json' }
        })
        if (!response.ok) {
            callback(null)
            return
        }
        const data = await response.json()
        const latestVersion = typeof data?.version === 'string' ? data.version.trim() : null
        if (!latestVersion || !semver.valid(latestVersion)) {
            callback(null)
            return
        }
        const isUpdateAvailable = semver.lt(currentVersion, latestVersion)
        const result = {
            isUpdateAvailable,
            currentVersion,
            latestVersion
        }
        if (!bypassCache) {
            updateCheckCache.set(cacheKey, { timestamp: Date.now(), result })
        }
        callback(result)
    } catch (error) {
        callback(null)
    }
}

module.exports = {
    checkForUpdate,
    clearUpdateCheckCache
}
