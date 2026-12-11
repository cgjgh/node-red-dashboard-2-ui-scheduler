<template>
    <v-dialog
        :model-value="modelValue"
        content-class="nrdb2-ui-scheduler"
        :fullscreen="$vuetify.display.xs"
        rounded="lg"
        color="background"
        max-width="500px"
        @update:model-value="$emit('update:modelValue', $event)"
    >
        <v-row v-if="validationResult.alert">
            <v-alert
                :model-value="validationResult.alert"
                :title="t('error')"
                min-height="fit-content"
                type="error"
                closable
                @update:model-value="$emit('update:validationAlert', $event)"
            >
                {{ validationResult.message }}
            </v-alert>
        </v-row>
        <v-card
            data-cy="schedule-dialog"
            :class="{ 'bordered-card': !$vuetify.display.xs, 'border-none': $vuetify.display.xs }"
            class="pa-2"
        >
            <v-card-title
                data-cy="schedule-dialog-title"
                class="d-flex align-items-center justify-space-between pb-0 scheduler-button"
            >
                <span class="text-h5">{{ isEditing ? t('editSchedule') : t('newSchedule') }}</span>
                <div class="d-flex align-items-center">
                    <v-switch
                        :model-value="form.enabled"
                        :disabled="form.invalid"
                        :label="!$vuetify.display.xs ? (form.enabled ? t('enabled') : t('disabled')) : ''"
                        :color="form.enabled ? 'green' : 'default'"
                        required
                        class="mr-2"
                        @update:model-value="updateField('enabled', $event)"
                    />
                    <v-btn
                        v-if="isEditing"
                        id="nrdb2-ui-scheduler-export-schedule-button"
                        data-cy="export-schedule-btn"
                        icon
                        variant="plain"
                        color="blue"
                        @click="$emit('open-export')"
                    >
                        <v-icon>mdi-export</v-icon>
                    </v-btn>
                    <v-btn
                        v-if="!isEditing"
                        id="nrdb2-ui-scheduler-import-schedule-button"
                        data-cy="import-schedule-btn"
                        icon
                        variant="plain"
                        color="green"
                        @click="$emit('open-import')"
                    >
                        <v-icon>mdi-import</v-icon>
                    </v-btn>
                    <v-btn
                        v-if="isEditing"
                        id="nrdb2-ui-scheduler-delete-schedule-button"
                        data-cy="delete-schedule-btn"
                        icon
                        color="red-lighten-1"
                        @click="$emit('open-delete')"
                    >
                        <v-icon>mdi-delete</v-icon>
                    </v-btn>
                </div>
            </v-card-title>
            <v-card-text class="pt-0">
                <v-row justify="center">
                    <v-col cols="12" class="pt-0">
                        <v-text-field
                            id="nrdb2-ui-scheduler-schedule-name-input"
                            data-cy="schedule-name-input"
                            :model-value="form.name"
                            :label="t('scheduleName')"
                            :rules="[rules.required]"
                            required
                            @update:model-value="updateField('name', $event)"
                        >
                            <template #append-inner>
                                <v-icon v-if="!isDuplicateName" color="green" icon="mdi-check-circle" />
                                <v-icon v-else color="red" icon="mdi-close-circle" />
                            </template>
                        </v-text-field>
                    </v-col>
                </v-row>

                <v-row v-if="uiProps.uiOptionTopic" no-gutters justify="center">
                    <v-col cols="12" class="d-flex justify-center">
                        <v-label>{{ t('topic') }}</v-label>
                    </v-col>
                    <v-col cols="12">
                        <v-select
                            :model-value="form.topic"
                            :items="availableTopics"
                            :label="t('selectTopic')"
                            required
                            :rules="[rules.required]"
                            @update:model-value="updateField('topic', $event)"
                        >
                            <template #prepend-inner>
                                <v-icon>mdi-sitemap-outline</v-icon>
                            </template>
                        </v-select>
                    </v-col>
                </v-row>

                <v-row
                    v-if="[uiProps.uiOptionTime, uiProps.uiOptionSolar, uiProps.uiOptionCron].filter(Boolean).length > 1"
                    no-gutters
                    class="d-flex justify-center"
                >
                    <v-col cols="12" class="d-flex justify-center">
                        <v-label>{{ t('type') }}</v-label>
                    </v-col>
                    <v-col cols="12" class="d-flex justify-center">
                        <v-btn-toggle
                            :model-value="form.scheduleType"
                            class="scheduler-button"
                            :label="t('scheduleType')"
                            mandatory
                            divided
                            variant="elevated"
                            border="sm"
                            rounded="xl"
                            @update:model-value="updateField('scheduleType', $event)"
                        >
                            <v-btn v-if="uiProps.uiOptionTime" prepend-icon="mdi-clock-outline" value="time">
                                {{ t('time') }}
                            </v-btn>
                            <v-btn v-if="uiProps.uiOptionSolar" prepend-icon="mdi-sun-clock" value="solar">
                                {{ t('solar') }}
                            </v-btn>
                            <v-btn v-if="uiProps.uiOptionCron" prepend-icon="mdi-code-brackets" value="cron">
                                {{ t('cron') }}
                            </v-btn>
                        </v-btn-toggle>
                    </v-col>
                </v-row>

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
            <v-card-actions class="d-flex justify-center mb-5">
                <v-btn data-cy="save-schedule-btn" variant="outlined" color="green" @click="$emit('save')">
                    {{ t('save') }}
                </v-btn>
                <v-btn data-cy="cancel-schedule-btn" variant="outlined" color="red" @click="$emit('cancel')">
                    {{ t('cancel') }}
                </v-btn>
            </v-card-actions>
        </v-card>
    </v-dialog>
</template>

<script>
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
        }
    },
    methods: {
        updateField (field, value) {
            this.$emit('update-field', field, value)
        }
    }
}
</script>
