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

        cy.get('[data-cy="schedule-dialog"]').contains('.v-select', 'Select Days').within(() => {
            cy.get('.v-chip').first().should('contain.text', 'Monday')
            cy.get('.v-chip').last().should('contain.text', 'Sunday')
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
})
