const assert = require('node:assert/strict')
const { describe, it } = require('node:test')

const { DEFAULT_LOCALE_DATA } = require('../nodes/lib/constants.js')
const {
    deleteAllSchedules,
    deleteSchedule,
    generateSendMsg,
    generateTaskCmd,
    generateUiSchedule,
    getNextScheduleTask,
    getSchedule,
    getScheduleById,
    getScheduleByName,
    getScheduleId,
    getTask,
    getTasks,
    isScheduleEnabled,
    removeEndTask,
    scheduleFilterMatch,
    startAllSchedules,
    startSchedule,
    stopAllSchedules,
    stopSchedule
} = require('../nodes/lib/schedule-manager.js')

function createMockTask (id, overrides = {}) {
    return {
        id,
        starts: 0,
        stops: 0,
        offEvents: [],
        node_count: 0,
        node_limit: 0,
        start () {
            this.starts++
        },
        stop () {
            this.stops++
        },
        off (ev) {
            this.offEvents.push(ev)
        },
        ...overrides
    }
}

describe('nodes/lib/schedule-manager', () => {
    it('looks up schedules and tasks by id and name safely', () => {
        const t1 = createMockTask('task-1')
        const t2 = createMockTask('task-2')
        const s1 = {
            id: 'sched-1',
            name: 'Alpha',
            enabled: true,
            primaryTask: { task: t1 },
            endTask: { task: t2 }
        }
        const node = { schedules: [s1] }

        assert.equal(getTask(node, 'task-1'), t1)
        assert.equal(getTask(node, 'task-2'), t2)
        assert.equal(getTask(node, 'missing'), null)
        assert.equal(getSchedule(node, 'sched-1'), s1)
        assert.equal(getScheduleById(node, 'sched-1'), s1)
        assert.equal(getScheduleByName(node, 'Alpha'), s1)
        assert.equal(getScheduleId(node, 'Alpha'), 'sched-1')
        assert.equal(getScheduleId(node, 'Nope'), null)
        assert.equal(isScheduleEnabled(node, 'sched-1'), true)
        assert.deepEqual(getTasks(node), [t1, t2])
        assert.deepEqual(getTasks({}), [])
    })

    it('matches all schedule filter variants accurately', () => {
        const activeDyn = { enabled: true, isDynamic: true, isStatic: false, topic: 't1' }
        const inactiveStatic = { enabled: false, isDynamic: false, isStatic: true, topic: 't2' }

        assert.equal(scheduleFilterMatch(null, { type: 'all' }), false)
        assert.equal(scheduleFilterMatch(activeDyn, { type: 'all' }), true)
        assert.equal(scheduleFilterMatch(activeDyn, { type: 'dynamic' }), true)
        assert.equal(scheduleFilterMatch(activeDyn, { type: 'static' }), false)
        assert.equal(scheduleFilterMatch(inactiveStatic, { type: 'static' }), true)
        assert.equal(scheduleFilterMatch(activeDyn, { type: 'topic', topic: 't1' }), true)
        assert.equal(scheduleFilterMatch(activeDyn, { type: 'topic', topic: 't2' }), false)
        assert.equal(scheduleFilterMatch(activeDyn, { type: 'active' }), true)
        assert.equal(scheduleFilterMatch(inactiveStatic, { type: 'inactive' }), true)
        assert.equal(scheduleFilterMatch(activeDyn, { type: 'active-dynamic' }), true)
        assert.equal(scheduleFilterMatch(activeDyn, { type: 'active-static' }), false)
        assert.equal(scheduleFilterMatch(inactiveStatic, { type: 'inactive-static' }), true)
        assert.equal(scheduleFilterMatch(inactiveStatic, { type: 'inactive-dynamic' }), false)
        assert.equal(scheduleFilterMatch(activeDyn, { type: 'unknown' }), false)
    })

    it('routes outgoing messages across output1, output2, and fanOut pin configurations', () => {
        const msg = { payload: 'x' }

        const oneOutNode = { outputs: 1, fanOut: false, commandResponseMsgOutput: 'output1' }
        assert.deepEqual(generateSendMsg(oneOutNode, msg, 'dynamic', 1), [msg])
        assert.deepEqual(generateSendMsg(oneOutNode, msg, 'command-response'), [msg])

        const twoOutNode = { outputs: 2, fanOut: false, commandResponseMsgOutput: 'output2' }
        assert.deepEqual(generateSendMsg(twoOutNode, msg, 'command-response'), [msg, null])
        assert.deepEqual(generateSendMsg(twoOutNode, msg, 'static', 0), [null, msg])

        const fanOutNode = { outputs: 3, fanOut: true, commandResponseMsgOutput: 'fanOut' }
        assert.deepEqual(generateSendMsg(fanOutNode, msg, 'command-response'), [msg, null, null])
        assert.deepEqual(generateSendMsg(fanOutNode, msg, 'dynamic', 1), [null, null, msg])
    })

    it('generates task commands for time, solar, cron, and dates schedules', () => {
        let seq = 0
        const mockRED = { util: { generateId: () => `gen-${++seq}` } }
        const node = {
            locale: 'en',
            timeZone: 'UTC',
            use24HourFormat: true,
            defaultLocation: '51.5 -0.1',
            defaultLocationType: 'fixed',
            localeData: DEFAULT_LOCALE_DATA,
            schedules: []
        }

        const dailyCmd = generateTaskCmd(mockRED, node, {
            id: 'd1',
            name: 'Daily',
            topic: 't1',
            enabled: true,
            scheduleType: 'time',
            period: 'daily',
            time: '08:15',
            days: ['Monday', 'Wednesday'],
            timespan: false,
            payloadType: 'true',
            payloadValue: true,
            isStatic: false
        })
        assert.equal(dailyCmd.expressionType, 'cron')
        assert.equal(dailyCmd.expression, '0 15 08 * * MON,WED')

        const minutesNonCronCmd = generateTaskCmd(mockRED, node, {
            id: 'm1',
            name: 'Every7',
            topic: 't1',
            enabled: true,
            scheduleType: 'time',
            period: 'minutes',
            minutesInterval: 7,
            timespan: false,
            payloadType: 'true',
            payloadValue: true
        })
        assert.equal(minutesNonCronCmd.expressionType, 'dates')
        assert.equal(minutesNonCronCmd.selfRenew, true)

        const monthlyLastCmd = generateTaskCmd(mockRED, node, {
            id: 'mo1',
            name: 'Monthly',
            topic: 't1',
            enabled: true,
            scheduleType: 'time',
            period: 'monthly',
            days: [1, 'Last'],
            time: '12:00',
            timespan: false,
            payloadType: 'true',
            payloadValue: true
        })
        assert.equal(monthlyLastCmd.expression, '0 00 12 1,L * *')

        const yearlyCmd = generateTaskCmd(mockRED, node, {
            id: 'y1',
            name: 'Yearly',
            topic: 't1',
            enabled: true,
            scheduleType: 'time',
            period: 'yearly',
            month: 7,
            days: 4,
            time: '09:30',
            timespan: false,
            payloadType: 'true',
            payloadValue: true
        })
        assert.equal(yearlyCmd.expression, '0 30 09 4 JUL *')

        const solarSpanCmds = generateTaskCmd(mockRED, node, {
            id: 'sol1',
            name: 'SolarSpan',
            topic: 't1',
            enabled: true,
            scheduleType: 'solar',
            solarEvent: 'sunset',
            offset: 0,
            solarEventEnd: 'sunrise',
            offsetEnd: 0,
            timespan: 'solar',
            payloadType: 'true-false',
            payloadValue: true,
            endPayloadValue: false
        })
        assert.equal(Array.isArray(solarSpanCmds), true)
        assert.equal(solarSpanCmds.length, 2)
        assert.equal(solarSpanCmds[0].primary, true)
        assert.equal(solarSpanCmds[1].endSchedule, true)

        const cronCmd = generateTaskCmd(mockRED, node, {
            id: 'cr1',
            name: 'Cron',
            topic: 't1',
            enabled: true,
            scheduleType: 'cron',
            startCronExpression: '0 0 6 * * *',
            timespan: false,
            payloadType: 'true',
            payloadValue: true
        })
        assert.equal(cronCmd.expressionType, 'cron')
        assert.equal(cronCmd.expression, '0 0 6 * * *')
    })

    it('manages start, stop, delete, next-task selection, and UI schedule cloning', () => {
        const t1 = createMockTask('t1', { node_count: 3, node_limit: 3 })
        const t2 = createMockTask('t2')
        const t3 = createMockTask('t3')
        const soonDate = new Date(Date.now() + 60000).toISOString()
        const laterDate = new Date(Date.now() + 300000).toISOString()

        const s1 = {
            id: 's1',
            name: 'First',
            enabled: true,
            isStatic: true,
            isDynamic: false,
            primaryTask: { task: t1, nextDate: laterDate },
            endTask: { task: t2, nextDate: soonDate }
        }
        const s2 = {
            id: 's2',
            name: 'Second',
            enabled: true,
            isStatic: false,
            isDynamic: true,
            primaryTask: { task: t3, nextDate: laterDate }
        }
        const node = { schedules: [s1, s2], warnings: [], warn: (m) => node.warnings.push(m) }

        const next = getNextScheduleTask(node)
        assert.equal(next.schedule, s1)
        assert.equal(next.type, 'end')

        const uiCopy = generateUiSchedule(s1)
        assert.equal(uiCopy.primaryTask.task, undefined)
        assert.equal(s1.primaryTask.task, t1)

        startSchedule(node, 's1')
        assert.equal(t1.node_count, 0)
        assert.equal(t1.starts, 1)
        assert.equal(t2.starts, 1)

        stopAllSchedules(node, false, { type: 'dynamic' })
        assert.equal(t3.stops, 1)
        assert.equal(t1.stops, 1) // unchanged from startSchedule's initial stop

        stopSchedule(node, 's1', true)
        assert.equal(t1.stops, 2)

        startAllSchedules(node, { type: 'static' })
        assert.equal(t1.starts, 2)

        deleteAllSchedules(node, { type: 'dynamic' })
        assert.equal(node.schedules.length, 1)
        assert.equal(node.schedules[0].id, 's1')

        deleteSchedule(node, 's1')
        assert.equal(node.schedules.length, 0)
        assert.deepEqual(t1.offEvents, ['run', 'ended', 'started', 'stopped'])
    })

    it('generates task commands for every-X-days (#36) and preserves endTask for time-to-solar (#71)', () => {
        let seq = 0
        const mockRED = { util: { generateId: () => `gen-${++seq}` } }
        const node = {
            locale: 'en',
            localeData: DEFAULT_LOCALE_DATA,
            timeZone: 'UTC',
            use24HourFormat: true,
            defaultLocation: '52.52, 13.405',
            defaultLocationType: 'fixed',
            schedules: []
        }

        const every2DaysSchedule = {
            id: 'ed1',
            name: 'Every2',
            topic: 't1',
            enabled: true,
            scheduleType: 'time',
            period: 'daily',
            dailyInterval: 2,
            startDate: '2026-06-01',
            time: '14:15',
            timespan: false,
            payloadType: true,
            payloadValue: true
        }
        const edCmd = generateTaskCmd(mockRED, node, every2DaysSchedule)
        assert.equal(edCmd.expressionType, 'dates')
        assert.equal(edCmd.selfRenew, true)
        assert.equal(every2DaysSchedule.description, 'Every 2 days, 14:15')

        const mockEndTask = createMockTask('end-ts')
        const timeToSolarSchedule = {
            id: 'ts1',
            name: 'TimeToSolar',
            topic: 't1',
            enabled: true,
            scheduleType: 'time',
            period: 'daily',
            days: ['monday', 'friday'],
            time: '08:00',
            timespan: 'solar',
            solarEventEnd: 'sunset',
            offsetEnd: 0,
            payloadType: 'true_false',
            payloadValue: true,
            endPayloadValue: false,
            endTask: { id: 'end-ts', task: mockEndTask }
        }
        node.schedules.push(timeToSolarSchedule)
        const tsCmd = generateTaskCmd(mockRED, node, timeToSolarSchedule)
        assert.equal(tsCmd.expression, '0 00 08 * * MON,FRI')
        assert.equal(mockEndTask.stops, 0) // end task was not removed
        removeEndTask(node, 'ts1')
        assert.equal(mockEndTask.stops, 1)
    })
})
