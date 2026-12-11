function setNestedProperty (obj, propPath, value) {
    const parts = String(propPath).split('.')
    let target = obj
    for (let i = 0; i < parts.length - 1; i++) {
        const part = parts[i]
        if (!target[part] || typeof target[part] !== 'object') {
            target[part] = {}
        }
        target = target[part]
    }
    target[parts[parts.length - 1]] = value
}

function createHarness (options = {}) {
    let seq = 0
    const registeredTypes = {}
    const routes = {}
    const stateMap = new Map()
    const emitted = []
    const createdNodes = new Map()

    const base = {
        emitted,
        emit: (eventName, msg, node) => {
            emitted.push({ eventName, msg, nodeId: node?.id })
        },
        stores: {
            state: {
                set (_base, node, _msg, key, value) {
                    stateMap.set(`${node.id}:${key}`, value)
                },
                getProperty (nodeId, key) {
                    return stateMap.get(`${nodeId}:${key}`)
                }
            }
        }
    }

    const groups = new Map()
    let latestEvts = null
    if (options.withGroup !== false) {
        groups.set('group-1', {
            getBase: () => base,
            register: (_node, _config, evts) => {
                latestEvts = evts
            }
        })
    }

    const evaluateFn = options.evaluateNodeProperty || ((val, _type, _node, _msg, cb) => cb(null, val))

    const RED = {
        settings: options.settings || {},
        auth: {
            needsPermission: (perm) => (req, _res, next) => {
                if (req) req.checkedPermission = perm
                if (next) next()
            }
        },
        httpAdmin: {
            post: (routePath, _mw, handler) => {
                routes[routePath] = handler
            }
        },
        nodes: {
            registerType: (name, ctor) => {
                registeredTypes[name] = ctor
            },
            createNode: (node, config) => {
                node.id = config.id || `node-${++seq}`
                node.errors = []
                node.warnings = []
                node.sent = []
                node.statuses = []
                node.receivedCount = 0
                node.handlers = {}
                node.status = (s) => {
                    node.statuses.push(s)
                }
                node.send = (msg) => {
                    node.sent.push(msg)
                }
                node.receive = () => {
                    node.receivedCount++
                    if (options.onReceive) {
                        options.onReceive(node)
                    }
                }
                node.log = () => {}
                node.debug = () => {}
                node.warn = (msg) => {
                    node.warnings.push(msg)
                }
                node.error = (msg) => {
                    node.errors.push(msg)
                }
                node.on = (event, fn) => {
                    node.handlers[event] = fn
                }
                node.context = () => ({})
                createdNodes.set(node.id, node)
            },
            getNode: (id) => groups.get(id) || createdNodes.get(id) || null
        },
        log: {
            error: () => {},
            warn: () => {},
            info: () => {},
            debug: () => {}
        },
        util: {
            generateId: () => `id-${++seq}`,
            cloneMessage: (msg) => structuredClone(msg),
            setMessageProperty: (msg, prop, val) => {
                setNestedProperty(msg, prop, val)
            },
            evaluateNodeProperty: evaluateFn
        },
        _: options.translate || ((key) => key)
    }

    require('../../nodes/ui-scheduler.js')(RED)
    const SchedulerNode = registeredTypes['ui-scheduler']

    function createNode (config = {}) {
        const instance = {}
        SchedulerNode.call(instance, {
            id: config.id || `sched-${++seq}`,
            group: config.group === undefined ? 'group-1' : config.group,
            options: config.options === undefined ? [] : config.options,
            ...config
        })
        return { node: instance, evts: latestEvts, base }
    }

    return { RED, routes, base, emitted, createNode }
}

function closeNode (node) {
    return new Promise((resolve) => {
        if (node && node.doneStatusTimer) {
            clearTimeout(node.doneStatusTimer)
            node.doneStatusTimer = null
        }
        if (node && typeof node.handlers?.close === 'function') {
            node.handlers.close.call(node, resolve)
        } else {
            resolve()
        }
    })
}

function createMockRes () {
    return {
        statusCode: null,
        body: null,
        sendStatus (code) {
            this.statusCode = code
            return this
        },
        json (data) {
            this.statusCode = this.statusCode || 200
            this.body = data
            return this
        }
    }
}

module.exports = {
    createHarness,
    closeNode,
    createMockRes
}
