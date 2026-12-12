/* eslint-disable no-undef */
describe('UIScheduler Component', () => {
    beforeEach(() => {
        cy.deployFixture('dashboard-scheduler')
        cy.intercept('POST', '/dashboard/socket.io/*').as('socketIoPost')
        cy.visit('/dashboard/page1')
        cy.wait('@socketIoPost')
        cy.get('[data-cy="no-schedules"]').should('be.visible')
    })

    it('should render the UIScheduler component', () => {
        cy.get('[data-cy="scheduler-container"]').should('exist')
        cy.get('[data-cy="scheduler-title"]').contains('Scheduler')
    })

    it('can add new schedule and verify it is added to the table', () => {
        cy.get('[data-cy="no-schedules"]').should('be.visible')
        cy.get('[data-cy="new-schedule-btn"]')
            .should('be.visible')
            .and('not.be.disabled')

        cy.get('[data-cy="new-schedule-btn"]').click()
        cy.get('[data-cy="schedule-dialog"]').should('be.visible')
        cy.get('[data-cy="schedule-dialog-title"]').contains('New Schedule')

        cy.get('[data-cy="schedule-name-input"] input').type('{selectall}{del}Test Schedule')

        cy.get('[data-cy="save-schedule-btn"]').click()

        cy.get('[data-cy="schedule-table"] tbody').within(() => {
            cy.contains('[data-cy="schedule-row"]', 'Test Schedule').should('exist')
        })
    })

    it('should toggle schedule enabled state', () => {
        cy.contains('button', 'Add Schedule').should('be.visible').click()

        cy.get('[data-cy="schedule-row"]').first().within(() => {
            cy.get('[data-cy="schedule-row-enable-switch"]').click()
            cy.get('[data-cy="schedule-row-enable-switch"]').should('not.have.class', 'v-input--is-checked')
        })
    })

    it('should edit an existing schedule', () => {
        cy.contains('button', 'Add Schedule').should('be.visible').click()
        cy.wait('@socketIoPost')

        cy.get('[data-cy="schedule-row"]').should('have.length.at.least', 1)
        cy.get('[data-cy="schedule-row"]').first().click()
        cy.get('[data-cy="edit-schedule-btn"]').click()
        cy.get('[data-cy="schedule-dialog"]').should('be.visible')
        cy.get('[data-cy="schedule-dialog-title"]').contains('Edit Schedule')
    })

    it('should delete a schedule', () => {
        cy.contains('button', 'Add Schedule').should('be.visible').click()
        cy.wait('@socketIoPost')

        cy.get('[data-cy="schedule-row"]').should('have.length.at.least', 1)
        cy.get('[data-cy="schedule-row"]').first().click()
        cy.get('[data-cy="edit-schedule-btn"]').click()
        cy.get('[data-cy="schedule-dialog"]').should('be.visible')
        cy.get('[data-cy="delete-schedule-btn"]').click()
        cy.get('[data-cy="delete-dialog"]').contains('Are you sure you want to delete this schedule?').should('be.visible')
        cy.get('[data-cy="confirm-delete-btn"]').click()
        cy.get('[data-cy="no-schedules"]').contains('No Schedules')
    })

    it('should export a schedule', () => {
        cy.contains('button', 'Add Schedule').should('be.visible').click()
        cy.wait('@socketIoPost')

        cy.get('[data-cy="schedule-row"]').should('have.length.at.least', 1)
        cy.get('[data-cy="schedule-row"]').first().click()
        cy.get('[data-cy="edit-schedule-btn"]').click()
        cy.get('[data-cy="schedule-dialog"]').should('be.visible')
        cy.get('[data-cy="export-schedule-btn"]').click()
        cy.get('[data-cy="export-dialog"]').contains('Export Schedule').should('be.visible')
        cy.clickAndWait(cy.get('[data-cy="copy-export-btn"]'))
        cy.get('[data-cy="export-copied-alert"]').contains('Copied to clipboard')
    })

    it('should import a schedule', () => {
        cy.get('[data-cy="no-schedules"]').should('be.visible')
        cy.get('[data-cy="new-schedule-btn"]')
            .should('be.visible')
            .and('not.be.disabled')

        cy.get('[data-cy="new-schedule-btn"]').click()
        cy.get('[data-cy="schedule-dialog"]').should('be.visible')
        cy.get('[data-cy="schedule-dialog-title"]').contains('New Schedule')
        cy.get('[data-cy="import-schedule-btn"]').click()
        cy.get('[data-cy="import-dialog"]').contains('Import Schedule').should('be.visible')
        const scheduleJSON = '{"name": "Test Schedule", "topic": "Topic 1", "enabled": true, "scheduleType": "time", "period": "daily", "time": "00:00", "timespan": false, "days": ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"], "payloadType": true, "payloadValue": true, "isDynamic": true}'

        cy.get('[data-cy="import-schedule-textarea"] textarea').first().invoke('val', scheduleJSON).trigger('input')
        cy.get('[data-cy="confirm-import-btn"]').click()
        cy.get('[data-cy="save-schedule-btn"]').click()

        cy.get('[data-cy="schedule-table"] tbody').within(() => {
            cy.contains('[data-cy="schedule-row"]', 'Test Schedule').should('exist')
        })
    })

    it('should copy exported schedule when navigator.clipboard is unavailable (#40)', () => {
        cy.window().then((win) => {
            Object.defineProperty(win.navigator, 'clipboard', {
                value: undefined,
                configurable: true
            })
            win.document.execCommand = cy.stub().returns(true).as('execCommandCopy')
        })

        cy.contains('button', 'Add Schedule').should('be.visible').click()
        cy.wait('@socketIoPost')
        cy.get('[data-cy="schedule-row"]').first().click()
        cy.get('[data-cy="edit-schedule-btn"]').click()
        cy.get('[data-cy="export-schedule-btn"]').click()
        cy.get('[data-cy="copy-export-btn"]').should('not.be.disabled').click()

        cy.get('@execCommandCopy').should('have.been.calledWith', 'copy')
        cy.get('[data-cy="export-copied-alert"]').contains('Copied to clipboard').should('be.visible')
    })

    it('should allow hour-only updates and unrestricted end time in new time picker (#5)', () => {
        cy.deployFixture('dashboard-scheduler', [
            {
                id: '33ac17d273a52d97',
                mode: 'merge',
                data: {
                    uiOptionNewTimePicker: true,
                    use24HourFormat: true
                }
            }
        ])
        cy.intercept('POST', '/dashboard/socket.io/*').as('socketIoPost')
        cy.visit('/dashboard/page1')
        cy.wait('@socketIoPost')
        cy.get('[data-cy="no-schedules"]').should('be.visible')

        cy.get('[data-cy="new-schedule-btn"]').click()
        cy.get('[data-cy="schedule-dialog"]').should('be.visible')
        cy.get('[data-cy="schedule-name-input"] input').type('{selectall}{del}Overnight Picker')
        cy.get('[data-cy="schedule-dialog"]').contains('button', 'End Time').click()

        // Start Time picker: select hour 11 only (no minute click), then close dialog
        cy.get('[data-cy="schedule-dialog"]').contains('.v-field', 'Start Time').click()
        cy.get('.v-time-picker').should('be.visible')
        cy.get('.v-time-picker-clock__item').contains(/^11$/).click({ force: true })
        cy.get('body').type('{esc}')
        cy.get('[data-cy="schedule-dialog"]').contains('.v-field', 'Start Time').find('input').should('have.value', '11:00')

        // End Time picker: verify hour 1 (< Start Time 11:00) is selectable and updates without clicking minutes
        cy.get('[data-cy="schedule-dialog"]').contains('.v-field', 'End Time').click()
        cy.get('.v-time-picker').should('be.visible')
        cy.get('.v-time-picker-clock__item').contains(/^1$/).should('not.have.class', 'v-time-picker-clock__item--disabled').click({ force: true })
        cy.get('body').type('{esc}')
        cy.get('[data-cy="schedule-dialog"]').contains('.v-field', 'End Time').find('input').should('have.value', '01:05')

        cy.get('[data-cy="save-schedule-btn"]').click()
        cy.get('[data-cy="schedule-table"] tbody').contains('[data-cy="schedule-row"]', 'Overnight Picker').should('exist')
    })

    it('should preserve custom JSON payload across edit and re-save (#66)', () => {
        cy.deployFixture('dashboard-scheduler', [
            {
                id: '33ac17d273a52d97',
                mode: 'merge',
                data: {
                    customPayloads: [
                        { label: 'JSON On', value: { cmd: 'ON' }, type: 'json', id: 'cp-json-on' },
                        { label: 'JSON Off', value: { cmd: 'OFF' }, type: 'json', id: 'cp-json-off' }
                    ]
                }
            }
        ])
        cy.intercept('POST', '/dashboard/socket.io/*').as('socketIoPost')
        cy.visit('/dashboard/page1')
        cy.wait('@socketIoPost')
        cy.get('[data-cy="no-schedules"]').should('be.visible')

        cy.get('[data-cy="new-schedule-btn"]').click()
        cy.get('[data-cy="schedule-name-input"] input').type('{selectall}{del}Custom JSON')
        cy.get('[data-cy="schedule-dialog"]').contains('button', 'Custom').click()
        cy.get('[data-cy="schedule-dialog"]').contains('.v-select', 'Custom Output').click()
        cy.get('.v-overlay-container .v-list-item').contains('JSON On').click()
        cy.get('[data-cy="save-schedule-btn"]').click()

        // Open Edit, verify JSON On is selected, save without touching select, then re-open Edit
        cy.contains('[data-cy="schedule-row"]', 'Custom JSON').click()
        cy.get('[data-cy="edit-schedule-btn"]').click()
        cy.get('[data-cy="schedule-dialog"]').contains('.v-select', 'Custom Output').should('contain.text', 'JSON On')
        cy.get('[data-cy="save-schedule-btn"]').click()

        cy.contains('[data-cy="schedule-row"]', 'Custom JSON').click()
        cy.get('[data-cy="edit-schedule-btn"]').click()
        cy.get('[data-cy="schedule-dialog"]').contains('.v-select', 'Custom Output').should('contain.text', 'JSON On')
    })

    it('should activate 00:00-00:00 full-day schedule and emit false when disabled (#51, #73)', () => {
        cy.resetContext()
        cy.deployFixture('dashboard-scheduler', [
            {
                id: '33ac17d273a52d97',
                mode: 'merge',
                data: {
                    wires: [[], ['capture-topic1-out']]
                }
            },
            {
                id: 'capture-topic1-out',
                mode: 'append',
                data: {
                    id: 'capture-topic1-out',
                    type: 'function',
                    z: 'fbbaa338350e1589',
                    name: 'Capture Topic 1',
                    func: "global.set('lastTopic1Payload', msg.payload); return msg;",
                    outputs: 1,
                    timeout: 0,
                    noerr: 0,
                    initialize: '',
                    finalize: '',
                    libs: [],
                    x: 1020,
                    y: 680,
                    wires: [[]]
                }
            }
        ])
        cy.intercept('POST', '/dashboard/socket.io/*').as('socketIoPost')
        cy.visit('/dashboard/page1')
        cy.wait('@socketIoPost')
        cy.get('[data-cy="no-schedules"]').should('be.visible')

        cy.get('[data-cy="new-schedule-btn"]').click()
        cy.get('[data-cy="schedule-dialog"]').should('be.visible')
        cy.get('[data-cy="import-schedule-btn"]').click()
        const fullDayJSON = '{"name":"Full Day","topic":"Topic 1","enabled":true,"scheduleType":"time","period":"daily","time":"00:00","endTime":"00:00","timespan":"time","days":["sunday","monday","tuesday","wednesday","thursday","friday","saturday"],"payloadType":"true_false","payloadValue":true,"endPayloadValue":false,"isDynamic":true}'
        cy.get('[data-cy="import-schedule-textarea"] textarea').first().invoke('val', fullDayJSON).trigger('input')
        cy.get('[data-cy="confirm-import-btn"]').click()
        cy.get('[data-cy="save-schedule-btn"]').click()

        cy.contains('[data-cy="schedule-row"]', 'Full Day').should('exist')
        cy.checkOutput('lastTopic1Payload', true)

        cy.contains('[data-cy="schedule-row"]', 'Full Day').within(() => {
            cy.get('[data-cy="schedule-row-enable-switch"]').click()
        })
        cy.checkOutput('lastTopic1Payload', false)
    })

    it('should enforce mandatory timespan when uiOptionTimespan is required (#32)', () => {
        cy.deployFixture('dashboard-scheduler', [
            {
                id: '33ac17d273a52d97',
                mode: 'merge',
                data: {
                    uiOptionTimespan: 'required'
                }
            }
        ])
        cy.intercept('POST', '/dashboard/socket.io/*').as('socketIoPost')
        cy.visit('/dashboard/page1')
        cy.wait('@socketIoPost')
        cy.get('[data-cy="no-schedules"]').should('be.visible')

        cy.get('[data-cy="new-schedule-btn"]').click()
        cy.get('[data-cy="schedule-dialog"]').should('be.visible')
        cy.get('[data-cy="schedule-name-input"] input').type('{selectall}{del}Mandatory Span')

        cy.get('[data-cy="schedule-dialog"]').contains('.v-field', 'Start Time').scrollIntoView()
        cy.get('[data-cy="schedule-dialog"]').contains('.v-field', 'Start Time').should('be.visible')
        cy.get('[data-cy="schedule-dialog"]').contains('.v-field', 'End Time').scrollIntoView()
        cy.get('[data-cy="schedule-dialog"]').contains('.v-field', 'End Time').should('be.visible')
        cy.get('[data-cy="schedule-dialog"]').contains('button', 'None').should('not.exist')

        cy.get('[data-cy="save-schedule-btn"]').click()

        cy.contains('[data-cy="schedule-row"]', 'Mandatory Span').within(() => {
            cy.get('[data-cy="schedule-row-output"]').should('contain.text', 'True').and('contain.text', 'False')
        })
    })

    it('should respect firstDayOfWeek ordering in schedule form (#38)', () => {
        cy.deployFixture('dashboard-scheduler', [
            {
                id: '33ac17d273a52d97',
                mode: 'merge',
                data: {
                    firstDayOfWeek: 'monday'
                }
            }
        ])
        cy.intercept('POST', '/dashboard/socket.io/*').as('socketIoPost')
        cy.visit('/dashboard/page1')
        cy.wait('@socketIoPost')
        cy.get('[data-cy="no-schedules"]').should('be.visible')

        cy.get('[data-cy="new-schedule-btn"]').click()
        cy.get('[data-cy="schedule-dialog"]').should('be.visible')

        cy.get('[data-cy="day-of-week-picker"]').within(() => {
            cy.get('[data-cy="day-pill"]').first().should('have.attr', 'data-day', 'monday')
            cy.get('[data-cy="day-pill"]').last().should('have.attr', 'data-day', 'sunday')
        })
    })

    it('should display end time and output column in schedule overview (#45, #33)', () => {
        cy.deployFixture('dashboard-scheduler', [
            {
                id: '33ac17d273a52d97',
                mode: 'merge',
                data: {
                    use24HourFormat: true
                }
            }
        ])
        cy.intercept('POST', '/dashboard/socket.io/*').as('socketIoPost')
        cy.visit('/dashboard/page1')
        cy.wait('@socketIoPost')
        cy.get('[data-cy="no-schedules"]').should('be.visible')

        cy.get('[data-cy="new-schedule-btn"]').click()
        cy.get('[data-cy="schedule-name-input"] input').type('{selectall}{del}Work Hours')
        cy.get('[data-cy="schedule-dialog"]').contains('button', 'End Time').click()
        cy.get('[data-cy="schedule-dialog"]').contains('.v-field', 'Start Time').find('input').type('08:00')
        cy.get('[data-cy="schedule-dialog"]').contains('.v-field', 'End Time').find('input').type('17:00')
        cy.get('[data-cy="save-schedule-btn"]').click()

        cy.contains('[data-cy="schedule-row"]', 'Work Hours').within(() => {
            cy.get('[data-cy="schedule-row-description"]')
                .should('contain.text', '08:00')
                .and('contain.text', '17:00')
            cy.get('[data-cy="schedule-row-output"]')
                .should('contain.text', 'True')
                .and('contain.text', 'False')
        })
    })

    it('should display solar clock times with sun icon in overview (#68)', () => {
        cy.deployFixture('dashboard-scheduler', [
            {
                id: '33ac17d273a52d97',
                mode: 'merge',
                data: {
                    defaultLocation: '52.52,13.405',
                    defaultLocationType: 'fixed',
                    use24HourFormat: true
                }
            }
        ])
        cy.intercept('POST', '/dashboard/socket.io/*').as('socketIoPost')
        cy.visit('/dashboard/page1')
        cy.wait('@socketIoPost')
        cy.get('[data-cy="no-schedules"]').should('be.visible')

        cy.get('[data-cy="new-schedule-btn"]').click()
        cy.get('[data-cy="schedule-name-input"] input').type('{selectall}{del}Solar Span')
        cy.get('[data-cy="schedule-dialog"]').contains('button', 'Solar').click()
        cy.get('[data-cy="schedule-dialog"] button').filter(':contains("Solar")').should('have.length', 2).last().click()
        cy.get('[data-cy="save-schedule-btn"]').click()

        cy.contains('[data-cy="schedule-row"]', 'Solar Span').within(() => {
            cy.get('[data-cy="solar-time-icon"]').should('have.length', 2)
            cy.get('[data-cy="schedule-row-description"]').invoke('text').should('match', /\d{2}:\d{2}\s*–\s*\d{2}:\d{2}/)
        })
    })

    it('should block duplicate messages until value changes (#49)', () => {
        cy.resetContext()
        cy.setGlobalVar('rbeCount', 0)
        cy.setGlobalVar('rbeLast', null)
        cy.deployFixture('dashboard-scheduler', [
            {
                id: '33ac17d273a52d97',
                mode: 'merge',
                data: {
                    blockDuplicateMessages: true,
                    sendStateInterval: 1,
                    sendActiveState: true,
                    sendInactiveState: true,
                    wires: [[], ['capture-rbe-out']]
                }
            },
            {
                id: 'capture-rbe-out',
                mode: 'append',
                data: {
                    id: 'capture-rbe-out',
                    type: 'function',
                    z: 'fbbaa338350e1589',
                    name: 'Capture RBE',
                    func: "global.set('rbeCount', (global.get('rbeCount') || 0) + 1); global.set('rbeLast', msg.payload); return msg;",
                    outputs: 1,
                    timeout: 0,
                    noerr: 0,
                    initialize: '',
                    finalize: '',
                    libs: [],
                    x: 1020,
                    y: 720,
                    wires: [[]]
                }
            }
        ])
        cy.intercept('POST', '/dashboard/socket.io/*').as('socketIoPost')
        cy.visit('/dashboard/page1')
        cy.wait('@socketIoPost')
        cy.get('[data-cy="no-schedules"]').should('be.visible')

        cy.get('[data-cy="new-schedule-btn"]').click()
        cy.get('[data-cy="import-schedule-btn"]').click()
        const fullDayJSON = '{"name":"RBE Span","topic":"Topic 1","enabled":true,"scheduleType":"time","period":"daily","time":"00:00","endTime":"00:00","timespan":"time","days":["sunday","monday","tuesday","wednesday","thursday","friday","saturday"],"payloadType":"true_false","payloadValue":true,"endPayloadValue":false,"isDynamic":true}'
        cy.get('[data-cy="import-schedule-textarea"] textarea').first().invoke('val', fullDayJSON).trigger('input')
        cy.get('[data-cy="confirm-import-btn"]').click()
        cy.get('[data-cy="save-schedule-btn"]').click()

        cy.contains('[data-cy="schedule-row"]', 'RBE Span').should('exist')
        cy.checkOutput('rbeLast', true)
        cy.checkOutput('rbeCount', 1)

        cy.contains('[data-cy="schedule-row"]', 'RBE Span').within(() => {
            cy.get('[data-cy="schedule-row-enable-switch"]').click()
        })
        cy.checkOutput('rbeLast', false)
        cy.checkOutput('rbeCount', 2)
    })

    it('should update available topics via dynamic set-topics command (#41)', () => {
        cy.deployFixture('dashboard-scheduler', [
            {
                id: 'set-topics-btn',
                mode: 'append',
                data: {
                    id: 'set-topics-btn',
                    type: 'ui-button',
                    z: 'fbbaa338350e1589',
                    group: '7df21a2733c54bb1',
                    name: 'Set Topics',
                    label: 'Set Topics',
                    order: 3,
                    width: 0,
                    height: 0,
                    emulateClick: false,
                    tooltip: '',
                    color: '',
                    bgcolor: '',
                    className: '',
                    icon: '',
                    iconPosition: 'left',
                    payload: '',
                    payloadType: 'str',
                    topic: 'topic',
                    topicType: 'msg',
                    x: 200,
                    y: 740,
                    wires: [['set-topics-fn']]
                }
            },
            {
                id: 'set-topics-fn',
                mode: 'append',
                data: {
                    id: 'set-topics-fn',
                    type: 'function',
                    z: 'fbbaa338350e1589',
                    name: 'Emit set-topics',
                    func: "return { topic: 'set-topics', payload: ['Kitchen', 'Garden'] };",
                    outputs: 1,
                    timeout: 0,
                    noerr: 0,
                    initialize: '',
                    finalize: '',
                    libs: [],
                    x: 420,
                    y: 740,
                    wires: [['33ac17d273a52d97']]
                }
            }
        ])
        cy.intercept('POST', '/dashboard/socket.io/*').as('socketIoPost')
        cy.visit('/dashboard/page1')
        cy.wait('@socketIoPost')
        cy.get('[data-cy="no-schedules"]').should('be.visible')

        cy.contains('button', 'Set Topics').click()
        cy.wait('@socketIoPost')

        cy.get('[data-cy="new-schedule-btn"]').click()
        cy.get('[data-cy="schedule-dialog"]').should('be.visible')
        cy.get('[data-cy="schedule-dialog"]').contains('.v-select', 'Select Topic').click()
        cy.get('.v-overlay-container .v-list-item').contains('Kitchen').should('be.visible')
        cy.get('.v-overlay-container .v-list-item').contains('Garden').click()
        cy.get('[data-cy="schedule-dialog"]').contains('.v-select', 'Select Topic').should('contain.text', 'Garden')
    })

    it('should create time-to-solar timespan schedule and render solar end time (#71)', () => {
        cy.deployFixture('dashboard-scheduler', [
            {
                id: '33ac17d273a52d97',
                mode: 'merge',
                data: {
                    defaultLocation: '52.52,13.405',
                    defaultLocationType: 'fixed',
                    use24HourFormat: true
                }
            }
        ])
        cy.intercept('POST', '/dashboard/socket.io/*').as('socketIoPost')
        cy.visit('/dashboard/page1')
        cy.wait('@socketIoPost')
        cy.get('[data-cy="no-schedules"]').should('be.visible')

        cy.get('[data-cy="new-schedule-btn"]').click()
        cy.get('[data-cy="schedule-name-input"] input').type('{selectall}{del}Time To Solar')
        cy.get('[data-cy="schedule-dialog"] button').filter(':contains("Solar")').should('have.length', 2).last().click()
        cy.get('[data-cy="schedule-dialog"]').contains('.v-field', 'Start Time').find('input').type('08:00')
        cy.get('[data-cy="save-schedule-btn"]').click()

        cy.contains('[data-cy="schedule-row"]', 'Time To Solar').within(() => {
            cy.get('[data-cy="solar-time-icon"]').should('have.length', 1)
            cy.get('[data-cy="schedule-row-description"]').invoke('text').should('match', /08:00\s*–\s*\d{2}:\d{2}/)
            cy.get('[data-cy="schedule-row-output"]').should('contain.text', 'True').and('contain.text', 'False')
        })
    })

    it('should create and edit every-X-days daily interval schedule (#36)', () => {
        cy.deployFixture('dashboard-scheduler', [
            {
                id: '33ac17d273a52d97',
                mode: 'merge',
                data: {
                    use24HourFormat: true
                }
            }
        ])
        cy.intercept('POST', '/dashboard/socket.io/*').as('socketIoPost')
        cy.visit('/dashboard/page1')
        cy.wait('@socketIoPost')
        cy.get('[data-cy="no-schedules"]').should('be.visible')

        cy.get('[data-cy="new-schedule-btn"]').click()
        cy.get('[data-cy="schedule-name-input"] input').type('{selectall}{del}Every 2 Days')
        cy.get('[data-cy="daily-interval-select"]').click()
        cy.get('.v-overlay-container .v-list-item').contains(/^2$/).click()
        cy.get('[data-cy="start-date-input"]').should('be.visible')
        cy.get('[data-cy="save-schedule-btn"]').click()

        cy.contains('[data-cy="schedule-row"]', 'Every 2 Days').within(() => {
            cy.get('[data-cy="schedule-row-description"]').should('contain.text', 'Every 2 days')
        })

        cy.contains('[data-cy="schedule-row"]', 'Every 2 Days').click()
        cy.get('[data-cy="edit-schedule-btn"]').click()
        cy.get('[data-cy="daily-interval-select"]').should('contain.text', '2')
    })

    it('should open new schedule dialog from empty state CTA', () => {
        cy.get('[data-cy="no-schedules"]').should('be.visible')
        cy.get('[data-cy="empty-create-schedule-btn"]').should('be.visible').click()
        cy.get('[data-cy="schedule-dialog"]').should('be.visible')
        cy.get('[data-cy="schedule-dialog-title"]').contains('New Schedule')
    })

    it('should support 1-click quick edit and render details card with status, 7-day pills, and refresh', () => {
        cy.get('[data-cy="empty-create-schedule-btn"]').click()
        cy.get('[data-cy="schedule-name-input"] input').type('{selectall}{del}Quick Edit Test')
        cy.get('[data-cy="save-schedule-btn"]').click()

        cy.contains('[data-cy="schedule-row"]', 'Quick Edit Test').within(() => {
            cy.get('[data-cy="quick-edit-schedule-btn"]').should('be.visible').click()
        })
        cy.get('[data-cy="schedule-dialog"]').should('be.visible')
        cy.get('[data-cy="schedule-dialog-title"]').contains('Edit Schedule')
        cy.get('[data-cy="cancel-schedule-btn"]').click()

        cy.contains('[data-cy="schedule-row"]', 'Quick Edit Test').click()
        cy.get('[data-cy="schedule-details-card"]').should('be.visible')
        cy.get('[data-cy="details-status-chip"]').should('be.visible')
        cy.get('[data-cy="details-day-pill"]').should('have.length', 7)
        cy.get('[data-cy="refresh-status-btn"]').should('be.visible').click()
    })

    it('should support interactive DayOfWeekPicker presets and inline Solar days', () => {
        cy.deployFixture('dashboard-scheduler', [
            {
                id: '33ac17d273a52d97',
                mode: 'merge',
                data: {
                    defaultLocation: '52.52,13.405',
                    defaultLocationType: 'fixed'
                }
            }
        ])
        cy.intercept('POST', '/dashboard/socket.io/*').as('socketIoPost')
        cy.visit('/dashboard/page1')
        cy.wait('@socketIoPost')
        cy.get('[data-cy="no-schedules"]').should('be.visible')

        cy.get('[data-cy="new-schedule-btn"]').click()
        cy.get('[data-cy="schedule-name-input"] input').type('{selectall}{del}Preset Days')

        cy.get('[data-cy="day-preset-weekdays"]').click()
        cy.get('[data-cy="day-pill"][data-day="monday"]').should('have.attr', 'aria-pressed', 'true')
        cy.get('[data-cy="day-pill"][data-day="sunday"]').should('have.attr', 'aria-pressed', 'false')

        cy.get('[data-cy="day-preset-weekends"]').click()
        cy.get('[data-cy="day-pill"][data-day="saturday"]').should('have.attr', 'aria-pressed', 'true')
        cy.get('[data-cy="day-pill"][data-day="monday"]').should('have.attr', 'aria-pressed', 'false')

        cy.get('[data-cy="day-pill"][data-day="monday"]').click()
        cy.get('[data-cy="day-pill"][data-day="monday"]').should('have.attr', 'aria-pressed', 'true')

        cy.get('[data-cy="schedule-type-solar"]').click()
        cy.get('[data-cy="day-of-week-picker"]').should('be.visible')
        cy.get('[data-cy="day-preset-weekdays"]').click()
        cy.get('[data-cy="save-schedule-btn"]').click()

        cy.contains('[data-cy="schedule-row"]', 'Preset Days').within(() => {
            cy.get('[data-cy="quick-edit-schedule-btn"]').click()
        })
        cy.get('[data-cy="day-pill"][data-day="monday"]').should('have.attr', 'aria-pressed', 'true')
        cy.get('[data-cy="day-pill"][data-day="sunday"]').should('have.attr', 'aria-pressed', 'false')
    })

    it('should update solar offset via NumberStepperField presets and steppers', () => {
        cy.deployFixture('dashboard-scheduler', [
            {
                id: '33ac17d273a52d97',
                mode: 'merge',
                data: {
                    defaultLocation: '52.52,13.405',
                    defaultLocationType: 'fixed'
                }
            }
        ])
        cy.intercept('POST', '/dashboard/socket.io/*').as('socketIoPost')
        cy.visit('/dashboard/page1')
        cy.wait('@socketIoPost')
        cy.get('[data-cy="no-schedules"]').should('be.visible')

        cy.get('[data-cy="new-schedule-btn"]').click()
        cy.get('[data-cy="schedule-name-input"] input').type('{selectall}{del}Solar Offset')
        cy.get('[data-cy="schedule-type-solar"]').click()

        cy.get('[data-cy="solar-offset-input"]').within(() => {
            cy.get('[data-cy="stepper-preset"][data-preset="15"]').click()
            cy.get('[data-cy="stepper-input"] input').should('have.value', '15')
            cy.get('[data-cy="stepper-increment"]').click()
            cy.get('[data-cy="stepper-input"] input').should('have.value', '20')
            cy.get('[data-cy="stepper-decrement"]').click()
            cy.get('[data-cy="stepper-input"] input').should('have.value', '15')
        })

        cy.get('[data-cy="save-schedule-btn"]').click()

        cy.contains('[data-cy="schedule-row"]', 'Solar Offset').within(() => {
            cy.get('[data-cy="quick-edit-schedule-btn"]').click()
        })
        cy.get('[data-cy="solar-offset-input"] input').should('have.value', '15')
    })

    it('should display live summary preview and inline duplicate-name validation', () => {
        cy.get('[data-cy="new-schedule-btn"]').click()
        cy.get('[data-cy="schedule-name-input"] input').type('{selectall}{del}Morning Light')
        cy.get('[data-cy="save-schedule-btn"]').click()
        cy.contains('[data-cy="schedule-row"]', 'Morning Light').should('exist')

        cy.get('[data-cy="new-schedule-btn"]').click()
        cy.get('[data-cy="form-summary-preview"]').should('be.visible')
        cy.get('[data-cy="day-preset-weekends"]').click()
        cy.get('[data-cy="form-summary-preview"]').should('contain.text', 'Sun, Sat')

        cy.get('[data-cy="schedule-name-input"] input').type('{selectall}{del}morning light')
        cy.get('[data-cy="schedule-name-input"]').should('contain.text', 'Schedule Name must be unique.')
        cy.get('[data-cy="save-schedule-btn"]').click()
        cy.get('[data-cy="schedule-dialog"]').should('be.visible')
    })

    it('should show schedule name in delete dialog and inline JSON error in import dialog', () => {
        cy.get('[data-cy="new-schedule-btn"]').click()
        cy.get('[data-cy="import-schedule-btn"]').click()
        cy.get('[data-cy="import-schedule-textarea"] textarea').first().invoke('val', '{invalid json').trigger('input')
        cy.get('[data-cy="import-dialog"]').should('contain.text', 'Invalid JSON format.')
        cy.get('[data-cy="confirm-import-btn"]').should('be.disabled')
        cy.get('[data-cy="cancel-import-btn"]').click()

        cy.get('[data-cy="schedule-name-input"] input').type('{selectall}{del}Delete Target')
        cy.get('[data-cy="save-schedule-btn"]').click()

        cy.contains('[data-cy="schedule-row"]', 'Delete Target').within(() => {
            cy.get('[data-cy="quick-edit-schedule-btn"]').click()
        })
        cy.get('[data-cy="delete-schedule-btn"]').click()
        cy.get('[data-cy="delete-schedule-name"]').should('be.visible').and('contain.text', 'Delete Target')
        cy.get('[data-cy="confirm-delete-btn"]').click()
        cy.get('[data-cy="no-schedules"]').should('be.visible')
    })

    it('should keep schedule name, description, and output visible on narrow/compact viewports', () => {
        cy.get('[data-cy="new-schedule-btn"]').click()
        cy.get('[data-cy="schedule-name-input"] input').type('{selectall}{del}Compact Row')
        cy.get('[data-cy="save-schedule-btn"]').click()

        cy.viewport(375, 700)
        cy.contains('[data-cy="schedule-row"]', 'Compact Row').within(() => {
            cy.get('[data-cy="compact-topic-chip"]').should('be.visible')
            cy.get('[data-cy="schedule-row-description"]').should('be.visible')
            cy.get('[data-cy="schedule-row-output"]').should('be.visible')
            cy.get('[data-cy="schedule-row-enable-switch"]').should('be.visible')
        })

        cy.get('[data-cy="schedule-table"] .v-table__wrapper').then(($wrapper) => {
            const wrapperEl = $wrapper[0]
            expect(wrapperEl.scrollWidth).to.be.at.most(wrapperEl.clientWidth)
            const wrapperRight = wrapperEl.getBoundingClientRect().right

            cy.contains('[data-cy="schedule-row"]', 'Compact Row').within(() => {
                cy.get('[data-cy="schedule-row-enable-switch"]').then(($sw) => {
                    expect($sw[0].getBoundingClientRect().right).to.be.at.most(wrapperRight)
                })
                cy.get('.v-switch__track').then(($track) => {
                    expect($track[0].getBoundingClientRect().right).to.be.at.most(wrapperRight)
                })
                cy.get('.v-switch__thumb').then(($thumb) => {
                    expect($thumb[0].getBoundingClientRect().right).to.be.at.most(wrapperRight)
                })
            })
        })

        cy.contains('[data-cy="schedule-row"]', 'Compact Row').click()
        cy.get('[data-cy="schedule-details-card"]').should('be.visible')
    })
})
