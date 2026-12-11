<template>
    <v-dialog
        :model-value="modelValue"
        content-class="nrdb2-ui-scheduler"
        :fullscreen="$vuetify.display.xs"
        max-width="560px"
        scrollable
        @update:model-value="$emit('update:modelValue', $event)"
    >
        <v-card
            data-cy="schedule-dialog"
            :rounded="$vuetify.display.xs ? '0' : 'lg'"
            :class="{ 'bordered-card': !$vuetify.display.xs, 'border-none': $vuetify.display.xs }"
        >
            <v-card-title
                data-cy="schedule-dialog-title"
                class="d-flex align-center justify-space-between px-4 py-3 scheduler-button flex-shrink-0"
            >
                <span class="text-h6 font-weight-semibold">{{ isEditing ? t('editSchedule') : t('newSchedule') }}</span>

                <div class="d-flex align-center ga-1">
                    <v-switch
                        :model-value="form.enabled"
                        :disabled="form.invalid"
                        :label="!$vuetify.display.xs ? (form.enabled ? t('enabled') : t('disabled')) : ''"
                        :color="form.enabled ? 'green-darken-1' : undefined"
                        :aria-label="form.enabled ? t('enabled') : t('disabled')"
                        density="compact"
                        hide-details
                        class="mr-2"
                        @update:model-value="updateField('enabled', $event)"
                    />

                    <v-tooltip v-if="isEditing" :text="t('exportSchedule')" location="bottom">
                        <template #activator="{ props: tipProps }">
                            <v-btn
                                id="nrdb2-ui-scheduler-export-schedule-button"
                                v-bind="tipProps"
                                data-cy="export-schedule-btn"
                                icon="mdi-export"
                                size="small"
                                variant="text"
                                color="primary"
                                :aria-label="t('exportSchedule')"
                                @click="$emit('open-export')"
                            />
                        </template>
                    </v-tooltip>

                    <v-tooltip v-if="!isEditing" :text="t('importSchedule')" location="bottom">
                        <template #activator="{ props: tipProps }">
                            <v-btn
                                id="nrdb2-ui-scheduler-import-schedule-button"
                                v-bind="tipProps"
                                data-cy="import-schedule-btn"
                                icon="mdi-import"
                                size="small"
                                variant="text"
                                color="primary"
                                :aria-label="t('importSchedule')"
                                @click="$emit('open-import')"
                            />
                        </template>
                    </v-tooltip>

                    <v-tooltip v-if="isEditing" :text="t('delete')" location="bottom">
                        <template #activator="{ props: tipProps }">
                            <v-btn
                                id="nrdb2-ui-scheduler-delete-schedule-button"
                                v-bind="tipProps"
                                data-cy="delete-schedule-btn"
                                icon="mdi-delete-outline"
                                size="small"
                                variant="text"
                                color="red-darken-1"
                                :aria-label="t('delete')"
                                @click="$emit('open-delete')"
                            />
                        </template>
                    </v-tooltip>
                </div>
            </v-card-title>

            <v-divider />

            <div v-if="validationResult.alert" class="px-4 pt-3 flex-shrink-0">
                <v-alert
                    data-cy="schedule-validation-alert"
                    :model-value="validationResult.alert"
                    :title="t('error')"
                    color="red-darken-1"
                    variant="tonal"
                    density="compact"
                    type="error"
                    closable
                    @update:model-value="$emit('update:validationAlert', $event)"
                >
                    {{ validationResult.message }}
                </v-alert>
            </div>

            <v-card-text class="pa-4">
                <v-row dense>
                    <v-col cols="12" :sm="uiProps.uiOptionTopic ? 7 : 12">
                        <v-text-field
                            id="nrdb2-ui-scheduler-schedule-name-input"
                            data-cy="schedule-name-input"
                            :model-value="form.name"
                            :label="t('scheduleName')"
                            :rules="[rules.required]"
                            :error-messages="isDuplicateName ? [t('scheduleNameUnique')] : []"
                            variant="outlined"
                            density="comfortable"
                            required
                            @update:model-value="updateField('name', $event)"
                        >
                            <template #append-inner>
                                <v-icon
                                    v-if="form.name && form.name.trim() && !isDuplicateName"
                                    color="green-darken-1"
                                    size="small"
                                    icon="mdi-check-circle"
                                />
                                <v-icon
                                    v-else-if="isDuplicateName"
                                    color="red-darken-1"
                                    size="small"
                                    icon="mdi-close-circle"
                                />
                            </template>
                        </v-text-field>
                    </v-col>

                    <v-col v-if="uiProps.uiOptionTopic" cols="12" sm="5">
                        <v-select
                            :model-value="form.topic"
                            :items="availableTopics"
                            :label="t('selectTopic')"
                            :rules="[rules.required]"
                            variant="outlined"
                            density="comfortable"
                            required
                            @update:model-value="updateField('topic', $event)"
                        >
                            <template #prepend-inner>
                                <v-icon>mdi-sitemap-outline</v-icon>
                            </template>
                        </v-select>
                    </v-col>
                </v-row>

                <div
                    v-if="[uiProps.uiOptionTime, uiProps.uiOptionSolar, uiProps.uiOptionCron].filter(Boolean).length > 1"
                    class="mt-1 mb-4"
                >
                    <div class="text-caption text-medium-emphasis font-weight-medium mb-1">
                        {{ t('scheduleType') }}
                    </div>
                    <v-btn-toggle
                        :model-value="form.scheduleType"
                        class="scheduler-button scheduler-toggle w-100 d-flex"
                        mandatory
                        divided
                        variant="outlined"
                        color="primary"
                        density="comfortable"
                        rounded="lg"
                        @update:model-value="updateField('scheduleType', $event)"
                    >
                        <v-btn
                            v-if="uiProps.uiOptionTime"
                            class="flex-grow-1"
                            prepend-icon="mdi-clock-outline"
                            value="time"
                        >
                            {{ t('time') }}
                        </v-btn>
                        <v-btn
                            v-if="uiProps.uiOptionSolar"
                            data-cy="schedule-type-solar"
                            class="flex-grow-1"
                            prepend-icon="mdi-sun-clock"
                            value="solar"
                        >
                            {{ t('solar') }}
                        </v-btn>
                        <v-btn
                            v-if="uiProps.uiOptionCron"
                            class="flex-grow-1"
                            prepend-icon="mdi-code-brackets"
                            value="cron"
                        >
                            {{ t('cron') }}
                        </v-btn>
                    </v-btn-toggle>
                </div>

                <TimeScheduleFields
                    v-if="form.scheduleType === 'time'"
                    :form="form"
                    :uiProps="uiProps"
                    :daysOfWeek="daysOfWeek"
                    :months="months"
                    :localizedDaysOfMonth="localizedDaysOfMonth"
                    :solarEvents="solarEvents"
                    :offsetItems="offsetItems"
                    :rules="rules"
                    :t="t"
                    @update-field="(field, value) => updateField(field, value)"
                    @timespan-change="$emit('timespan-change', $event)"
                />

                <SolarScheduleFields
                    v-if="form.scheduleType === 'solar'"
                    :form="form"
                    :solarEvents="solarEvents"
                    :offsetItems="offsetItems"
                    :daysOfWeek="daysOfWeek"
                    :rules="rules"
                    :t="t"
                    @update-field="(field, value) => updateField(field, value)"
                />

                <CronScheduleFields
                    v-if="form.scheduleType === 'cron'"
                    :form="form"
                    :cronDescription="cronDescription"
                    :cronExpValid="cronExpValid"
                    :cronLoading="cronLoading"
                    :cronNextDates="cronNextDates"
                    :cronNextTime="cronNextTime"
                    :fields="fields"
                    :locale="locale"
                    :t="t"
                    @update-field="(field, value) => updateField(field, value)"
                />

                <TimespanFields
                    :form="form"
                    :uiProps="uiProps"
                    :durationItems="durationItems"
                    :solarEvents="solarEvents"
                    :offsetItems="offsetItems"
                    :rules="rules"
                    :t="t"
                    @update-field="(field, value) => updateField(field, value)"
                />

                <OutputPayloadFields
                    :form="form"
                    :uiProps="uiProps"
                    :isTimespan="isTimespan"
                    :customPayloads="customPayloads"
                    :rules="rules"
                    :t="t"
                    @update-field="(field, value) => updateField(field, value)"
                />
            </v-card-text>

            <v-divider />

            <div v-if="formSummaryPreview" class="px-4 pt-3 pb-0 flex-shrink-0">
                <div
                    data-cy="form-summary-preview"
                    class="nrdb2-summary-banner rounded-lg px-3 py-2 d-flex align-center ga-2 text-caption"
                >
                    <v-icon size="small" color="primary" class="flex-shrink-0">mdi-eye-outline</v-icon>
                    <span class="font-weight-medium flex-shrink-0">{{ t('summary') }}:</span>
                    <span class="truncate-text" :title="formSummaryPreview">{{ formSummaryPreview }}</span>
                </div>
            </div>

            <v-card-actions class="px-4 py-3 flex-shrink-0">
                <v-spacer />
                <v-btn data-cy="cancel-schedule-btn" variant="text" @click="$emit('cancel')">
                    {{ t('cancel') }}
                </v-btn>
                <v-btn data-cy="save-schedule-btn" variant="flat" color="primary" @click="$emit('save')">
                    {{ t('save') }}
                </v-btn>
            </v-card-actions>
        </v-card>
    </v-dialog>
</template>

<script>
import { buildFormSummaryPreview } from '../utils/schedule-helpers.mjs'

import CronScheduleFields from './CronScheduleFields.vue'
import OutputPayloadFields from './OutputPayloadFields.vue'
import SolarScheduleFields from './SolarScheduleFields.vue'
import TimeScheduleFields from './TimeScheduleFields.vue'
import TimespanFields from './TimespanFields.vue'

export default {
    name: 'ScheduleFormDialog',
    components: {
        TimeScheduleFields,
        SolarScheduleFields,
        CronScheduleFields,
        TimespanFields,
        OutputPayloadFields
    },
    props: {
        modelValue: {
            type: Boolean,
            default: false
        },
        isEditing: {
            type: Boolean,
            default: false
        },
        form: {
            type: Object,
            required: true
        },
        uiProps: {
            type: Object,
            default: () => ({})
        },
        validationResult: {
            type: Object,
            default: () => ({ alert: false, message: '' })
        },
        isDuplicateName: {
            type: Boolean,
            default: false
        },
        isTimespan: {
            type: Boolean,
            default: false
        },
        topics: {
            type: Array,
            default: () => []
        },
        daysOfWeek: {
            type: Array,
            default: () => []
        },
        months: {
            type: Array,
            default: () => []
        },
        localizedDaysOfMonth: {
            type: Array,
            default: () => []
        },
        solarEvents: {
            type: Array,
            default: () => []
        },
        offsetItems: {
            type: Array,
            default: () => []
        },
        durationItems: {
            type: Array,
            default: () => []
        },
        customPayloads: {
            type: Array,
            default: () => []
        },
        fields: {
            type: Array,
            default: () => []
        },
        locale: {
            type: String,
            default: 'en'
        },
        cronDescription: {
            type: String,
            default: ''
        },
        cronExpValid: {
            type: Boolean,
            default: true
        },
        cronLoading: {
            type: Boolean,
            default: false
        },
        cronNextDates: {
            type: Array,
            default: null
        },
        cronNextTime: {
            type: String,
            default: null
        },
        rules: {
            type: Object,
            required: true
        },
        t: {
            type: Function,
            required: true
        }
    },
    emits: [
        'update:modelValue',
        'update:validationAlert',
        'update-field',
        'timespan-change',
        'save',
        'cancel',
        'open-export',
        'open-import',
        'open-delete'
    ],
    computed: {
        availableTopics () {
            return this.topics && this.topics.length ? this.topics : (this.uiProps.topics || [])
        },
        formSummaryPreview () {
            return buildFormSummaryPreview(this.form, {
                use24HourFormat: Boolean(this.uiProps.use24HourFormat),
                solarEvents: this.solarEvents,
                daysOfWeek: this.daysOfWeek,
                months: this.months,
                customPayloads: this.customPayloads,
                cronDescription: this.cronDescription,
                t: this.t
            })
        }
    },
    methods: {
        updateField (field, value) {
            this.$emit('update-field', field, value)
        }
    }
}
</script>
