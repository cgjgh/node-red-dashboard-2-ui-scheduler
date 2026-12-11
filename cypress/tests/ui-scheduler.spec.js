/* eslint-disable no-undef */
describe('UIScheduler Component', () => {
    beforeEach(() => {
        cy.deployFixture('dashboard-scheduler')
        cy.visit('/dashboard/page1')
    })

    it('should render the UIScheduler component', () => {
        cy.get('[data-cy="scheduler-container"]').should('exist')
        cy.get('[data-cy="scheduler-title"]').contains('Scheduler')
    })

    it('can add new schedule and verify it is added to the table', () => {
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

        cy.get('[data-cy="schedule-row"]').should('have.length.at.least', 1)
        cy.get('[data-cy="schedule-row"]').first().click()
        cy.get('[data-cy="edit-schedule-btn"]').click()
        cy.get('[data-cy="schedule-dialog"]').should('be.visible')
        cy.get('[data-cy="schedule-dialog-title"]').contains('Edit Schedule')
    })

    it('should delete a schedule', () => {
        cy.contains('button', 'Add Schedule').should('be.visible').click()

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
        cy.get('[data-cy="new-schedule-btn"]')
            .should('be.visible')
            .and('not.be.disabled')

        cy.get('[data-cy="new-schedule-btn"]').click()
        cy.get('[data-cy="schedule-dialog"]').should('be.visible')
        cy.get('[data-cy="schedule-dialog-title"]').contains('New Schedule')
        cy.get('[data-cy="import-schedule-btn"]').click()
        cy.get('[data-cy="import-dialog"]').contains('Import Schedule').should('be.visible')
        const scheduleJSON = '{"name": "Test Schedule", "topic": "Topic 1", "enabled": true, "scheduleType": "time", "period": "daily", "time": "00:00", "timespan": false, "days": ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"], "payloadType": true, "payloadValue": true, "isDynamic": true}'

        cy.get('[data-cy="import-schedule-textarea"] textarea').invoke('val', scheduleJSON).trigger('input')
        cy.get('[data-cy="confirm-import-btn"]').click()
        cy.get('[data-cy="save-schedule-btn"]').click()

        cy.get('[data-cy="schedule-table"] tbody').within(() => {
            cy.contains('[data-cy="schedule-row"]', 'Test Schedule').should('exist')
        })
    })
})
