const { DEFAULT_LOCALE_DATA } = require('./constants.js')
const {
    _describeExpression,
    exportSchedule,
    getScheduleStatus
} = require('./cron-helpers.js')
const { evaluateNodeProperty } = require('./task-runner.js')
const timeZones = require('./timezones.json')

function registerAdminRoutes (RED) {
    RED.httpAdmin.post('/ui-schedulerinject/:id', RED.auth.needsPermission('ui-scheduler.write'), function (req, res) {
        const node = RED.nodes.getNode(req.params.id)
        if (node != null) {
            try {
                node.receive()
                res.sendStatus(200)
            } catch (err) {
                res.sendStatus(500)
                node.error(RED._('inject.failed', { error: err.toString() }))
            }
        } else {
            res.sendStatus(404)
        }
    })

    RED.httpAdmin.post('/ui-scheduler/:id/:operation', RED.auth.needsPermission('ui-scheduler.read'), async function (req, res) {
        try {
            const operation = req.params.operation
            const node = RED.nodes.getNode(req.params.id)
            if (operation === 'expressionTip') {
                const timeZone = req.body.timeZone ? req.body.timeZone : undefined
                const expressionType = req.body.expressionType ? req.body.expressionType : undefined
                const opts = { expression: req.body.expression }
                if (timeZone) opts.timezone = timeZone
                if (expressionType) {
                    opts.expressionType = expressionType
                    if (opts.expressionType === 'solar') {
                        opts.solarType = req.body.solarType || ''
                        opts.solarEvents = req.body.solarEvents || ''
                        let pos = ''
                        const fakeNode = () => ({
                            id: req.body.nodeId,
                            _flow: {}
                        })

                        if (req.body.defaultLocationType === 'env') {
                            if (req.body.env) {
                                for (let index = 0; index < req.body.env.length; index++) {
                                    const envVar = req.body.env[index]
                                    if (envVar.name === req.body.defaultLocation) {
                                        pos = await evaluateNodeProperty(RED, envVar.value, envVar.type, fakeNode())
                                        break
                                    }
                                }
                            }
                            if (!pos && node) {
                                pos = await evaluateNodeProperty(RED, node.defaultLocation, node.defaultLocationType, node)
                            }
                        } else if (req.body.defaultLocationType === 'fixed') {
                            if (node) {
                                pos = await evaluateNodeProperty(RED, req.body.defaultLocation, req.body.defaultLocationType, node)
                            } else {
                                pos = await evaluateNodeProperty(RED, req.body.defaultLocation, req.body.defaultLocationType, fakeNode())
                            }
                        } else {
                            let loc = (req.body.location + '').trim()
                            let locType = 'str'
                            if (/\$\{(.+)\}/.test(loc)) {
                                locType = 'env'
                                loc = /\$\{(.+)\}/.exec(loc)[1]
                            }
                            if (locType === 'env') {
                                for (let index = 0; index < req.body.env.length; index++) {
                                    const envVar = req.body.env[index]
                                    if (envVar.name === loc) {
                                        pos = await evaluateNodeProperty(RED, envVar.value, envVar.type, node || fakeNode())
                                        break
                                    }
                                }
                            } else {
                                pos = await evaluateNodeProperty(RED, loc, 'str', node || fakeNode())
                            }
                        }
                        opts.location = pos || ''
                        opts.offset = req.body.offset || 0
                    }
                }
                const exp = (opts.expressionType === 'solar') ? opts.location : opts.expression
                const h = _describeExpression(exp, opts.expressionType, opts.timezone, opts.offset, opts.solarType, opts.solarEvents, null, {
                    locationType: opts.locationType || opts.defaultLocationType,
                    defaultLocationType: opts.defaultLocationType,
                    defaultLocation: opts.defaultLocation,
                    localeData: node ? node.localeData : DEFAULT_LOCALE_DATA
                })
                let r = null
                if (opts.expressionType === 'solar') {
                    const times = h.eventTimes && h.eventTimes.slice(1)
                    r = {
                        ...opts,
                        description: h.description,
                        next: h.nextEventTimeOffset,
                        nextEventDesc: h.nextEvent,
                        prettyNext: h.prettyNext,
                        nextDates: times
                    }
                } else {
                    const times = h.nextDates && h.nextDates.slice(1)
                    r = {
                        ...opts,
                        description: h.description,
                        next: h.nextDate,
                        nextEventDesc: h.nextDescription,
                        prettyNext: h.prettyNext,
                        nextDates: times
                    }
                }

                res.json(r)
            } else if (operation === 'getDynamic') {
                if (!node) {
                    res.json([])
                    return
                }
                const dynSchedules = node.schedules.filter(schedule => schedule && schedule.isStatic !== true)
                const exp = (schedule) => ({
                    config: exportSchedule(schedule),
                    status: getScheduleStatus(node, schedule, true)
                })
                const dynSchedulesExp = dynSchedules.map(exp)

                res.json(dynSchedulesExp)
            } else if (operation === 'tz') {
                res.json(timeZones)
            }
        } catch (err) {
            res.sendStatus(500)
            console.debug(err)
        }
    })
}

module.exports = {
    registerAdminRoutes
}
