<template>
    <v-card
        ref="schedulerRoot"
        variant="outlined"
        rounded="lg"
        :class="['pa-0 main nrdb2-ui-scheduler nrdb2-scheduler-card', isAutoHeight ? 'nrdb2-scheduler-auto-height' : 'nrdb2-scheduler-fixed-height']"
        data-cy="scheduler-container"
    >
        <SchedulerToolbar
            :label="label"
            :selectedTopic="selectedTopic"
            :uniqueTopics="uniqueTopics"
            :anyScheduleEnabled="anyScheduleEnabled"
            :uiOptionTopic="props.uiOptionTopic !== false"
            :isUpdateAvailable="isUpdateAvailable"
            :isCompact="isCompact"
            :menuItems="menuItems"
            :t="t"
            @update:selected-topic="selectedTopic = $event"
            @toggle-all="toggleAllSchedules"
            @open-new="openDialog"
            @menu-click="handleMenuItemClick"
        />

        <ScheduleTable
            v-model:expanded="expanded"
            :headers="filteredHeaders"
            :items="filteredSchedules"
            :now="now"
            :use24HourFormat="Boolean(props.use24HourFormat)"
            :timeZone="props.timeZone || ''"
            :locale="locale"
            :customPayloads="customPayloads"
            :firstDayOfWeek="props.firstDayOfWeek || 'sunday'"
            :months="months"
            :daysOfWeek="daysOfWeek"
            :solarEvents="solarEvents"
            :isCompact="isCompact"
            :hasActiveFilter="selectedTopic !== 'All'"
            :t="t"
            @row-click="handleRowClick"
            @toggle-schedule="toggleSchedule"
            @edit-schedule="editSchedule"
            @request-status="requestStatus"
            @create-new="openDialog"
            @clear-filter="selectedTopic = 'All'"
        />

        <ScheduleFormDialog
            v-model="dialog"
            :isEditing="isEditing"
            :form="form"
            :uiProps="props"
            :validationResult="validationResult"
            :isDuplicateName="isNameDuplicate()"
            :isTimespan="isTimespan"
            :topics="topics"
            :daysOfWeek="daysOfWeek"
            :months="months"
            :localizedDaysOfMonth="localizedDaysOfMonth"
            :solarEvents="solarEvents"
            :offsetItems="offsetItems"
            :durationItems="durationItems"
            :customPayloads="customPayloads"
            :fields="fields"
            :locale="locale"
            :cronDescription="cronDescription"
            :cronExpValid="cronExpValid"
            :cronLoading="cronLoading"
            :cronNextDates="cronNextDates"
            :cronNextTime="cronNextTime"
            :rules="rules"
            :t="t"
            @update:validation-alert="validationResult.alert = $event"
            @update-field="handleFormFieldUpdate"
            @timespan-change="handleTimespanChange"
            @save="saveSchedule"
            @cancel="closeDialog"
            @open-export="openExportDialog"
            @open-import="openImportDialog"
            @open-delete="openDeleteDialog"
        />

        <DeleteConfirmDialog
            v-model="dialogDelete"
            :scheduleName="currentSchedule?.name || form.name || ''"
            :t="t"
            @confirm="deleteConfirm"
            @cancel="closeDelete"
        />

        <ImportExportDialogs
            v-model:showExport="showExportDialog"
            v-model:copiedAlert="copiedAlert"
            v-model:showImport="showImportDialog"
            v-model:importText="importText"
            :exportLoading="exportLoading"
            :exportError="exportError"
            :exportedScheduleJSON="exportedScheduleJSON"
            :isValidJson="isValidJson"
            :t="t"
            @close-export="closeExportDialog"
            @copy-export="copyExport"
            @close-import="closeImportDialog"
            @confirm-import="handleImport"
        />

        <v-snackbar v-model="snackbar.show" :color="snackbar.color" :timeout="snackbar.timeout || 3000" location="bottom">
            {{ snackbar.message }}
            <template #actions>
                <v-btn variant="text" size="small" icon="mdi-close" @click="snackbar.show = false" />
            </template>
        </v-snackbar>
    </v-card>
</template>

<script>
import { defaultItems } from '@vue-js-cron/core'
import { mapState } from 'vuex'

import { getLocaleMessages, translate } from '../utils/i18n.js'
import {
    MONTH_NAMES,
    SOLAR_EVENT_NAMES,
    buildSchedulePayload,
    computeEndTimeFromStart,
    createDefaultFormState,
    generateNumberArray,
    getDefaultTimespanForType,
    getMaxDaysInMonth,
    getOrderedDayNames,
    getTimespanMode,
    isTimespanSchedule,
    populateFormFromSchedule,
    sortDaysOfWeek,
    validateScheduleForm
} from '../utils/schedule-helpers.mjs'

import DeleteConfirmDialog from './DeleteConfirmDialog.vue'
import ImportExportDialogs from './ImportExportDialogs.vue'
import ScheduleFormDialog from './ScheduleFormDialog.vue'
import ScheduleTable from './ScheduleTable.vue'
import SchedulerToolbar from './SchedulerToolbar.vue'

export default {
    name: 'UIScheduler',
    components: {
        SchedulerToolbar,
        ScheduleTable,
        ScheduleFormDialog,
        DeleteConfirmDialog,
        ImportExportDialogs
    },
    inject: ['$socket', '$dataTracker'],
    props: {
        id: {
            type: String,
            required: true
        },
        props: {
            type: Object,
            default: () => ({})
        },
        state: {
            type: Object,
            default: () => ({})
        },
        init: {
            type: String,
            default: '* * * * *'
        }
    },
    data: () => ({
        currentSchedule: null,
        isEditing: false,
        selectedTopic: 'All',
        now: Date.now(),
        validationResult: {
            alert: false,
            message: ''
        },
        copiedAlert: false,
        snackbar: {
            show: false,
            message: '',
            color: 'primary',
            timeout: 3000
        },
        containerWidth: 0,
        resizeObserver: null,

        form: createDefaultFormState(),

        dialog: false,
        dialogDelete: false,
        showExportDialog: false,
        showImportDialog: false,

        exportLoading: false,
        exportedSchedule: '',
        exportError: '',
        exportTimeout: null,
        nowInterval: null,
        cronTimeout: null,
        copiedAlertTimeout: null,

        importText: '',

        expanded: [],
        updatingExpanded: false,

        cronDescription: 'Every 5 minutes',
        cronExpValid: true,
        cronLoading: false,
        cronNextDates: null,
        cronNextTime: null,

        isUpdateAvailable: false,
        currentVersion: null,
        latestVersion: null
    }),

    computed: {
        ...mapState('data', ['messages']),
        label () {
            return this.getProperty('label')
        },
        rules () {
            return {
                required: value => !!value || this.t('required'),
                requiredNumber: value => (value !== undefined && value !== null && (value === 0 || !!value)) || this.t('required')
            }
        },
        fieldItems () {
            const cronSupported = ['en', 'de', 'fr', 'es', 'cn', 'pt', 'ru', 'ja', 'ko', 'da', 'he', 'hi']
            let cronLocale = 'en'
            if (cronSupported.includes(this.locale)) {
                cronLocale = this.locale
            } else if (this.locale === 'zh-CN') {
                cronLocale = 'cn'
            }
            return defaultItems(cronLocale)
        },
        fields () {
            return [
                { id: 'second', items: this.fieldItems.secondItems },
                { id: 'minute', items: this.fieldItems.minuteItems },
                { id: 'hour', items: this.fieldItems.hourItems },
                { id: 'day', items: this.fieldItems.dayItems },
                { id: 'month', items: this.fieldItems.monthItems },
                { id: 'dayOfWeek', items: this.fieldItems.dayOfWeekItems }
            ]
        },
        schedules () {
            return this.getProperty('schedules') || []
        },
        topics () {
            const dynamic = this.getProperty('topics')
            return Array.isArray(dynamic) && dynamic.length > 0 ? dynamic : (this.props.topics || [])
        },
        anyScheduleEnabled () {
            return this.filteredSchedules.some(schedule => schedule.enabled)
        },
        durationItems () {
            if (this.form.scheduleType === 'time') {
                if (this.form.period === 'minutes') {
                    return generateNumberArray(1, this.form.minutesInterval - 1)
                } else if (this.form.period === 'hourly') {
                    return generateNumberArray(1, (this.form.hourlyInterval * 60) - 1)
                }
            } else if (this.form.scheduleType === 'solar') {
                return generateNumberArray(1, 360)
            }
            return []
        },
        offsetItems () {
            return generateNumberArray(-120, 120)
        },
        localizedDaysOfMonth () {
            return this.daysOfMonth().map(day => ({
                value: day,
                title: day === 'Last' ? this.t('lastDay') : day
            }))
        },
        uniqueTopics () {
            if (this.schedules && Array.isArray(this.schedules)) {
                return [...new Set(this.schedules.map(schedule => schedule.topic))]
            }
            return []
        },
        isValidJson () {
            try {
                JSON.parse(this.importText)
                return true
            } catch (e) {
                return false
            }
        },
        filteredSchedules () {
            if (!this.schedules) {
                return []
            }

            if (this.selectedTopic === 'All') {
                return this.schedules
            }

            return this.schedules.filter(schedule => schedule.topic === this.selectedTopic)
        },
        filteredHeaders () {
            if (!this.isCompact) {
                return this.headers
            }
            return [
                { title: this.t('schedule'), align: 'start', key: 'name' },
                { title: this.t('enabled'), align: 'end', key: 'action', sortable: false, width: '1%' }
            ]
        },
        isTimespan () {
            return isTimespanSchedule(this.form)
        },
        hasActiveExpandedSchedule () {
            return this.expanded.length > 0 &&
                this.filteredSchedules.some(item => this.expanded.includes(item.name) && Boolean(item.active))
        },
        customPayloads () {
            return this.props.customPayloads || []
        },
        locale () {
            return this.props.locale || 'en'
        },
        localeMessages () {
            return getLocaleMessages(this.locale)
        },
        isCompact () {
            if (this.containerWidth > 0) {
                return this.containerWidth < 520
            }
            return Boolean(this.$vuetify?.display?.xs)
        },
        isAutoHeight () {
            return !this.props.height || Number(this.props.height) <= 1
        },
        menuItems () {
            return [
                { value: 'reportIssue', label: this.t('reportIssue'), icon: 'mdi-bug', color: 'red-darken-1' },
                { value: 'featureRequest', label: this.t('featureRequest'), icon: 'mdi-lightbulb', color: 'amber-darken-2' },
                { value: 'buyCoffee', label: this.t('buyCoffee'), icon: 'mdi-coffee', color: 'amber-darken-2' },
                {
                    value: 'updates',
                    label: this.isUpdateAvailable
                        ? this.t('updateAvailable')
                        : this.t('checkForUpdates'),
                    icon: 'mdi-update',
                    color: 'primary'
                }
            ]
        },
        headers () {
            return [
                { title: this.t('name'), align: 'start', key: 'name' },
                { title: this.t('description'), align: 'start', key: 'description' },
                { title: this.t('output'), align: 'center', key: 'output', sortable: false },
                { title: this.t('enabled'), align: 'end', key: 'action', width: '1%' }
            ]
        },
        months () {
            return MONTH_NAMES.map(month => ({ title: this.t(month), value: month }))
        },
        daysOfWeek () {
            return getOrderedDayNames(this.props.firstDayOfWeek).map(day => ({ title: this.t(day), value: day }))
        },
        solarEvents () {
            return SOLAR_EVENT_NAMES.map(event => ({ title: this.t(event), value: event }))
        },
        exportedScheduleJSON () {
            if (!this.exportedSchedule) return ''
            try {
                const scheduleObject = typeof this.exportedSchedule === 'object'
                    ? this.exportedSchedule
                    : JSON.parse(this.exportedSchedule)
                return JSON.stringify(scheduleObject, null, 2)
            } catch (error) {
                console.error('Error prettifying JSON:', error)
                return this.exportedSchedule
            }
        }
    },

    watch: {
        expanded (val) {
            if (this.updatingExpanded) return

            if (val.length > 0) {
                const lastItem = val[val.length - 1]
                if (val.length === 1) {
                    const expandedItem = this.schedules.find(schedule => schedule.name === lastItem)
                    if (expandedItem) {
                        this.requestStatus(expandedItem)
                    }
                }

                if (this.expanded[0] === lastItem) return

                this.updatingExpanded = true
                this.expanded = [lastItem]
                this.updatingExpanded = false
            }
        },
        hasActiveExpandedSchedule: {
            immediate: true,
            handler (active) {
                if (active) {
                    this.startNowTimer()
                } else {
                    this.stopNowTimer()
                }
            }
        }
    },

    created () {
        this.$dataTracker(
            this.id,
            this.onInput,
            this.onLoad,
            this.onDynamicProperties
        )
        this.$socket.emit('widget-load', this.id)
    },
    mounted () {
        const el = this.$refs.schedulerRoot?.$el || this.$refs.schedulerRoot
        if (el && typeof ResizeObserver !== 'undefined') {
            this.containerWidth = el.clientWidth || 0
            this.resizeObserver = new ResizeObserver((entries) => {
                for (const entry of entries) {
                    if (entry.contentRect) {
                        this.containerWidth = entry.contentRect.width
                    }
                }
            })
            this.resizeObserver.observe(el)
        }
    },
    unmounted () {
        if (this.resizeObserver) {
            this.resizeObserver.disconnect()
            this.resizeObserver = null
        }
        this.stopNowTimer()
        if (this.exportTimeout) {
            clearTimeout(this.exportTimeout)
            this.exportTimeout = null
        }
        if (this.cronTimeout) {
            clearTimeout(this.cronTimeout)
            this.cronTimeout = null
        }
        if (this.copiedAlertTimeout) {
            clearTimeout(this.copiedAlertTimeout)
            this.copiedAlertTimeout = null
        }
    },

    methods: {
        startNowTimer () {
            this.updateNowUTC()
            if (!this.nowInterval) {
                this.nowInterval = setInterval(this.updateNowUTC, 1000)
            }
        },
        stopNowTimer () {
            if (this.nowInterval) {
                clearInterval(this.nowInterval)
                this.nowInterval = null
            }
        },
        updateNowUTC () {
            this.now = Date.now()
        },
        onLoad (msg) {
            if (msg) {
                this.$store.commit('data/bind', { widgetId: this.id, msg })
            }
            this.$socket.emit('widget-action', this.id, {
                action: 'checkUpdate',
                silent: true
            })
        },
        onInput (msg) {
            this.$store.commit('data/bind', { widgetId: this.id, msg })
            if (msg.payload?.cronExpression) {
                if (this.cronTimeout) {
                    clearTimeout(this.cronTimeout)
                    this.cronTimeout = null
                }
                this.cronDescription = msg.payload.cronExpression.description || ''
                this.cronExpValid = msg.payload.cronExpression.valid || false
                this.cronNextDates = msg.payload.cronExpression.nextDates || null
                this.cronNextTime = msg.payload.cronExpression.prettyNext || null
                this.cronLoading = false
            }
            if (msg.payload?.updateResult) {
                const update = msg.payload.updateResult
                if (update.isUpdateAvailable) {
                    this.isUpdateAvailable = update.isUpdateAvailable
                }
                if (update.currentVersion) {
                    this.currentVersion = update.currentVersion
                }
                if (update.latestVersion) {
                    this.latestVersion = update.latestVersion
                }
                if (msg.event === 'updateCheck' && !msg.silent) {
                    const currentVersionLabel = this.t('currentVersion')
                    const latestVersionLabel = this.t('latestVersion')
                    const statusText = this.isUpdateAvailable
                        ? this.t('updateAvailable')
                        : this.t('noUpdateAvailable')
                    this.snackbar = {
                        show: true,
                        color: this.isUpdateAvailable ? 'amber-darken-2' : 'primary',
                        message: `${statusText}. ${currentVersionLabel}: ${update.currentVersion}, ${latestVersionLabel}: ${update.latestVersion}`
                    }
                }
            }
            if (msg.payload?.exportResult) {
                if (this.showExportDialog && this.exportLoading) {
                    clearTimeout(this.exportTimeout)
                    this.exportTimeout = null
                    this.exportLoading = false
                    this.exportedSchedule = msg.payload.exportResult
                }
            }
        },
        onDynamicProperties (msg) {
            this.$store.commit('data/bind', { widgetId: this.id, msg })
            const updates = msg.ui_update
            if (!updates) {
                return
            }
            if (updates.schedules) {
                this.updateDynamicProperty('schedules', updates.schedules)
            }
            if (updates.label) {
                this.updateDynamicProperty('label', updates.label)
            }
            if (Array.isArray(updates.topics)) {
                this.updateDynamicProperty('topics', updates.topics)
            }
        },
        handleRowClick (event, row) {
            const name = row?.item?.name
            if (!name) return
            if (this.expanded.length === 0 || this.expanded[0] !== name) {
                this.expanded = [name]
            } else {
                this.expanded = []
            }
        },
        handleMenuItemClick (item) {
            if (!item) return
            switch (item.value) {
            case 'reportIssue':
                window.open('https://github.com/cgjgh/node-red-dashboard-2-ui-scheduler/issues/new?template=bug-report.md', '_blank')
                break
            case 'featureRequest':
                window.open('https://github.com/cgjgh/node-red-dashboard-2-ui-scheduler/issues/new?labels=enhancement', '_blank')
                break
            case 'buyCoffee':
                window.open('https://www.buymeacoffee.com/cgjgh', '_blank')
                break
            case 'updates':
                if (!this.isUpdateAvailable) {
                    this.$socket.emit('widget-action', this.id, { action: 'checkUpdate' })
                } else {
                    window.open('https://github.com/cgjgh/node-red-dashboard-2-ui-scheduler/releases', '_blank')
                }
                break
            }
        },
        daysOfMonth () {
            if (this.form.period === 'yearly') {
                const maxDays = getMaxDaysInMonth(this.form.yearlyMonth)
                if (maxDays === 0) {
                    return []
                }
                return generateNumberArray(1, maxDays)
            }
            const days = generateNumberArray(1, 31)
            days.push('Last')
            return days
        },
        isNameDuplicate () {
            if (!this.schedules || !this.form.name) return false
            return this.schedules.some(
                schedule =>
                    schedule.name.toLowerCase() === this.form.name.toLowerCase().trim() &&
                    schedule !== this.currentSchedule
            )
        },
        handleFormFieldUpdate (field, value) {
            if (field === 'dailyDays' && Array.isArray(value) && this.form.period === 'daily' && this.form.scheduleType === 'time') {
                this.form.dailyDays = sortDaysOfWeek(value, this.props.firstDayOfWeek)
                return
            }
            if (field === 'weeklyDays' && Array.isArray(value) && this.form.period === 'weekly' && this.form.scheduleType === 'time') {
                this.form.weeklyDays = sortDaysOfWeek(value, this.props.firstDayOfWeek)
                return
            }
            if (field === 'solarDays' && Array.isArray(value) && this.form.scheduleType === 'solar') {
                this.form.solarDays = sortDaysOfWeek(value, this.props.firstDayOfWeek)
                return
            }

            this.form[field] = value
            const timespanMode = getTimespanMode(this.props)

            if (field === 'yearlyMonth') {
                const maxDays = getMaxDaysInMonth(value)
                if (this.form.yearlyDay > maxDays) {
                    this.form.yearlyDay = maxDays
                }
            } else if (field === 'minutesInterval') {
                if (this.form.period === 'minutes' && !this.durationItems.includes(value - 1)) {
                    this.form.duration = null
                    this.form.timespan = timespanMode === 'required' ? 'duration' : false
                }
            } else if (field === 'scheduleType') {
                if (value === 'cron') {
                    this.getCronDescription(this.form.cronValue)
                }
                if (timespanMode === 'required') {
                    if (value === 'time') {
                        if (['minutes', 'hourly'].includes(this.form.period)) {
                            this.form.timespan = 'duration'
                        } else if (!['time', 'solar'].includes(this.form.timespan)) {
                            this.form.timespan = 'time'
                        }
                        if (this.form.timespan === 'time' && !this.form.endTime) {
                            this.form.endTime = computeEndTimeFromStart(this.form.time, 'time')
                        }
                    } else if (value === 'cron') {
                        this.form.timespan = 'duration'
                    } else if (value === 'solar' && !['duration', 'time', 'solar'].includes(this.form.timespan)) {
                        this.form.timespan = 'solar'
                    }
                } else {
                    if (value === 'cron' && ['time', 'solar'].includes(this.form.timespan)) {
                        this.form.timespan = false
                    } else if (value === 'time') {
                        if (['daily', 'weekly', 'monthly', 'yearly'].includes(this.form.period) && this.form.timespan === 'duration') {
                            this.form.timespan = false
                        } else if (['minutes', 'hourly'].includes(this.form.period) && ['time', 'solar'].includes(this.form.timespan)) {
                            this.form.timespan = false
                        }
                    }
                }
            } else if (field === 'period') {
                if (this.form.scheduleType === 'time') {
                    if (timespanMode === 'required') {
                        if (['minutes', 'hourly'].includes(value)) {
                            this.form.timespan = 'duration'
                        } else if (!['time', 'solar'].includes(this.form.timespan)) {
                            this.form.timespan = 'time'
                        }
                        if (this.form.timespan === 'time' && !this.form.endTime) {
                            this.form.endTime = computeEndTimeFromStart(this.form.time, 'time')
                        }
                    } else if (['daily', 'weekly', 'monthly', 'yearly'].includes(value) && this.form.timespan === 'duration') {
                        this.form.timespan = false
                    } else if (['minutes', 'hourly'].includes(value) && ['time', 'solar'].includes(this.form.timespan)) {
                        this.form.timespan = false
                    }
                }
            } else if (field === 'timespan') {
                if (this.form.period === 'minutes' && !this.durationItems.includes((this.form.minutesInterval ?? 0) - 1)) {
                    this.form.duration = null
                    if (timespanMode !== 'required') {
                        this.form.timespan = false
                    }
                }
            } else if (field === 'cronValue') {
                if (this.form.scheduleType === 'cron') {
                    this.getCronDescription(value)
                }
            }

            this.syncPayloadTypeWithTimespan()
        },
        syncPayloadTypeWithTimespan () {
            if (this.isTimespan) {
                if (this.form.payloadType !== 'custom') {
                    this.form.payloadType = 'true_false'
                }
            } else if (this.form.payloadType !== 'custom' && typeof this.form.payloadType !== 'boolean') {
                this.form.payloadType = true
            }
        },
        handleTimespanChange (value) {
            this.form.endTime = computeEndTimeFromStart(this.form.time, value)
            this.syncPayloadTypeWithTimespan()
        },
        sendSchedule (schedule) {
            this.$socket.emit('widget-action', this.id, {
                action: 'submit',
                payload: { schedules: [schedule] }
            })
        },
        getCronDescription (expression) {
            this.cronLoading = true
            if (this.cronTimeout) {
                clearTimeout(this.cronTimeout)
            }
            this.$socket.emit('widget-action', this.id, {
                action: 'describe',
                payload: { cronExpression: expression }
            })
            this.cronTimeout = setTimeout(() => {
                this.cronTimeout = null
                if (this.cronLoading) {
                    this.cronLoading = false
                    this.cronExpValid = false
                    this.cronDescription = '-'
                }
            }, 5000)
        },
        openDialog () {
            this.isEditing = false
            this.currentSchedule = null
            this.resetForm()
            if (this.form.scheduleType === 'cron') {
                this.getCronDescription(this.form.cronValue)
            }
            this.dialog = true
        },
        closeDialog () {
            this.dialog = false
            this.validationResult = { alert: false, message: '' }
        },
        resetForm () {
            this.form = createDefaultFormState({
                props: { ...this.props, topics: this.topics },
                schedules: this.schedules,
                selectedTopic: this.selectedTopic,
                baseScheduleName: this.t('schedule')
            })
        },
        saveSchedule () {
            this.validationResult = validateScheduleForm({
                form: this.form,
                props: this.props,
                schedules: this.schedules,
                currentSchedule: this.currentSchedule,
                cronExpValid: this.cronExpValid,
                t: this.t
            })
            if (this.validationResult.alert) {
                return
            }

            const newSchedule = buildSchedulePayload(this.form)
            if (this.isEditing) {
                this.currentSchedule = newSchedule
            } else if (!this.schedules) {
                this.updateDynamicProperty('schedules', [])
            }

            this.sendSchedule(newSchedule)
            this.closeDialog()
            this.expanded = []
            this.snackbar = {
                show: true,
                color: 'green-darken-1',
                timeout: 3000,
                message: this.t('scheduleSaved')
            }
        },
        toggleSchedule (item) {
            const enabled = !item.enabled
            if (item.id) {
                this.$socket.emit('widget-action', this.id, {
                    action: 'setEnabled',
                    payload: { id: item.id, enabled },
                    topic: item.topic
                })
            } else if (item.name) {
                this.$socket.emit('widget-action', this.id, {
                    action: 'setEnabled',
                    payload: { name: item.name, enabled },
                    topic: item.topic
                })
            }
        },
        toggleAllSchedules () {
            const enabled = !this.anyScheduleEnabled
            const ids = this.filteredSchedules.map(schedule => schedule.id).filter(Boolean)

            if (ids.length > 0) {
                this.$socket.emit('widget-action', this.id, {
                    action: 'setEnabled',
                    payload: { ids, enabled, all: true },
                    topic: this.selectedTopic
                })
            } else {
                const names = this.filteredSchedules.map(schedule => schedule.name).filter(Boolean)
                if (names.length > 0) {
                    this.$socket.emit('widget-action', this.id, {
                        action: 'setEnabled',
                        payload: { names, enabled, all: true },
                        topic: this.selectedTopic
                    })
                }
            }
        },
        requestStatus (item) {
            if (!item) return
            if (item.id) {
                this.$socket.emit('widget-action', this.id, {
                    action: 'requestStatus',
                    payload: { id: item.id }
                })
            } else if (item.name) {
                this.$socket.emit('widget-action', this.id, {
                    action: 'requestStatus',
                    payload: { name: item.name }
                })
            }
        },
        editSchedule (item) {
            this.resetForm()
            this.currentSchedule = item
            this.isEditing = true
            this.form = populateFormFromSchedule(this.form, item, this.customPayloads)
            if (Array.isArray(this.form.dailyDays)) {
                this.form.dailyDays = sortDaysOfWeek(this.form.dailyDays, this.props.firstDayOfWeek)
            }
            if (Array.isArray(this.form.weeklyDays)) {
                this.form.weeklyDays = sortDaysOfWeek(this.form.weeklyDays, this.props.firstDayOfWeek)
            }
            if (Array.isArray(this.form.solarDays)) {
                this.form.solarDays = sortDaysOfWeek(this.form.solarDays, this.props.firstDayOfWeek)
            }
            if (getTimespanMode(this.props) === 'required' && this.form.timespan === false) {
                this.form.timespan = getDefaultTimespanForType(this.form.scheduleType, this.form.period, 'required')
                if (this.form.timespan === 'time' && !this.form.endTime) {
                    this.form.endTime = computeEndTimeFromStart(this.form.time, 'time')
                }
                this.syncPayloadTypeWithTimespan()
            }
            if (this.form.scheduleType === 'cron') {
                this.getCronDescription(this.form.cronValue)
            }
            this.dialog = true
        },
        openDeleteDialog () {
            this.dialogDelete = true
        },
        closeDelete () {
            this.dialogDelete = false
        },
        deleteConfirm () {
            if (this.currentSchedule) {
                if (this.currentSchedule.id) {
                    this.$socket.emit('widget-action', this.id, {
                        action: 'remove',
                        payload: { id: this.currentSchedule.id }
                    })
                } else if (this.currentSchedule.name) {
                    this.$socket.emit('widget-action', this.id, {
                        action: 'remove',
                        payload: { name: this.currentSchedule.name }
                    })
                }
                this.closeDialog()
                this.snackbar = {
                    show: true,
                    color: 'green-darken-1',
                    timeout: 3000,
                    message: this.t('scheduleDeleted')
                }
            }
            this.dialogDelete = false
        },
        openExportDialog () {
            this.showExportDialog = true
            this.exportLoading = true
            this.exportError = ''
            this.exportedSchedule = ''

            if (this.exportTimeout) {
                clearTimeout(this.exportTimeout)
            }
            this.exportTimeout = setTimeout(() => {
                this.exportTimeout = null
                if (this.exportLoading) {
                    this.exportLoading = false
                    this.exportError = this.t('exportTimeout')
                }
            }, 5000)

            this.$socket.emit('widget-action', this.id, {
                action: 'exportSchedule',
                payload: { id: this.form.scheduleId }
            })
        },
        showCopiedAlert () {
            this.copiedAlert = true
            if (this.copiedAlertTimeout) {
                clearTimeout(this.copiedAlertTimeout)
            }
            this.copiedAlertTimeout = setTimeout(() => {
                this.copiedAlertTimeout = null
                this.copiedAlert = false
            }, 3000)
        },
        copyExport () {
            const text = this.exportedScheduleJSON
            if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
                navigator.clipboard
                    .writeText(text)
                    .then(() => {
                        this.showCopiedAlert()
                    })
                    .catch((err) => {
                        console.error('Failed to copy:', err)
                        this.snackbar = {
                            show: true,
                            color: 'red-darken-1',
                            message: err?.message || 'Failed to copy to clipboard'
                        }
                    })
                return
            }

            let textarea = null
            try {
                textarea = document.createElement('textarea')
                textarea.value = text
                textarea.setAttribute('readonly', '')
                textarea.style.position = 'fixed'
                textarea.style.opacity = '0'
                textarea.style.pointerEvents = 'none'
                document.body.appendChild(textarea)
                textarea.select()
                const copied = document.execCommand('copy')
                if (copied) {
                    this.showCopiedAlert()
                } else {
                    throw new Error('Clipboard copy is not supported in this browser context')
                }
            } catch (err) {
                console.error('Failed to copy:', err)
                this.snackbar = {
                    show: true,
                    color: 'red-darken-1',
                    message: err?.message || 'Failed to copy to clipboard'
                }
            } finally {
                if (textarea && textarea.parentNode) {
                    textarea.parentNode.removeChild(textarea)
                }
            }
        },
        closeExportDialog () {
            this.showExportDialog = false
            if (this.exportTimeout) {
                clearTimeout(this.exportTimeout)
                this.exportTimeout = null
            }
        },
        openImportDialog () {
            this.showImportDialog = true
            this.importText = ''
        },
        closeImportDialog () {
            this.showImportDialog = false
        },
        handleImport () {
            let parsedData
            try {
                parsedData = JSON.parse(this.importText)
            } catch (e) {
                return
            }

            if (Array.isArray(parsedData)) {
                parsedData = parsedData[0]
            }

            this.closeImportDialog()
            this.form = populateFormFromSchedule(this.form, parsedData, this.customPayloads)
            if (this.form.scheduleType === 'cron') {
                this.getCronDescription(this.form.cronValue)
            }
            this.snackbar = {
                show: true,
                color: 'green-darken-1',
                timeout: 3000,
                message: this.t('scheduleImported')
            }
        },
        t (key, params = null) {
            return translate(this.localeMessages, key, params)
        }
    }
}
</script>

<style>
@import "../stylesheets/ui-scheduler.css";

.nrdb-ui-widget.nrdb-ui-scheduler:has(> .nrdb2-scheduler-auto-height) {
  grid-template-rows: auto !important;
}
</style>
