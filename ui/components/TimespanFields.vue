<template>
    <v-row
        v-if="((form.period === 'minutes' || form.period === 'hourly') || form.scheduleType === 'solar' || form.scheduleType === 'cron') && timespanMode !== 'disabled'"
        justify="center"
        no-gutters
    >
        <v-col cols="12" class="d-flex justify-center">
            <v-label>{{ t('timespan') }}</v-label>
        </v-col>
        <v-col v-if="timespanMode === 'optional' || form.scheduleType === 'solar'" cols="12" class="d-flex justify-center mb-5">
            <v-btn-toggle
                :model-value="form.timespan"
                class="scheduler-button"
                mandatory
                divided
                variant="elevated"
                border="sm"
                rounded="xl"
                @update:model-value="updateField('timespan', $event)"
            >
                <v-btn v-if="timespanMode !== 'required'" prepend-icon="mdi-circle-off-outline" :value="false">{{ t('none') }}</v-btn>
                <v-btn prepend-icon="mdi-timer-sand-complete" value="duration">{{ t('duration') }}</v-btn>
                <v-btn v-if="form.scheduleType === 'solar'" prepend-icon="mdi-clock-time-four-outline" value="time">
                    {{ t('time') }}
                </v-btn>
                <v-btn v-if="form.scheduleType === 'solar'" prepend-icon="mdi-weather-sunset" value="solar">
                    {{ t('solar') }}
                </v-btn>
            </v-btn-toggle>
        </v-col>
        <v-col v-if="form.timespan === 'time'" cols="12" class="d-flex justify-center">
            <v-radio-group
                :model-value="form.solarEventStart"
                inline
                class="d-flex justify-center"
                @update:model-value="updateField('solarEventStart', $event)"
            >
                <v-radio :label="t('start')" color="green" :value="false" class="mx-6" />
                <v-radio :label="t('end')" color="red" :value="true" class="mx-6" />
            </v-radio-group>
        </v-col>
        <v-col
            v-if="((form.period === 'minutes' || form.period === 'hourly') || (form.scheduleType === 'solar' && form.timespan !== 'solar') || form.scheduleType === 'cron')"
            cols="12"
            class="d-flex justify-center"
        >
            <v-select
                v-if="form.timespan === 'duration'"
                :model-value="form.duration"
                :items="durationItems"
                :label="t('duration') + ' (' + t('minutes') + ')'"
                :rules="[rules.required]"
                @update:model-value="updateField('duration', $event)"
            >
                <template #prepend-inner>
                    <v-icon>mdi-timer-sand-complete</v-icon>
                </template>
            </v-select>
            <v-col v-if="form.timespan === 'time'" class="d-flex justify-center">
                <v-text-field
                    v-if="uiProps.uiOptionNewTimePicker"
                    :model-value="formattedSolarTime"
                    :active="modalTime"
                    :focused="modalTime"
                    readonly
                    :rules="[rules.required]"
                    :label="t('time')"
                >
                    <template #prepend-inner>
                        <v-icon
                            :color="form.solarEventStart ? 'red' : 'green'"
                            :icon="form.solarEventStart ? 'mdi-clock-end' : 'mdi-clock-start'"
                        />
                    </template>
                    <v-dialog v-model="modalTime" activator="parent" width="auto">
                        <v-time-picker
                            v-if="modalTime"
                            :model-value="form.solarEventTimespanTime"
                            :format="uiProps.use24HourFormat ? '24hr' : 'ampm'"
                            :ampm-in-title="!uiProps.use24HourFormat"
                            @update:hour="onTimeHourUpdate($event)"
                            @update:model-value="updateField('solarEventTimespanTime', $event)"
                        />
                    </v-dialog>
                </v-text-field>
                <v-text-field
                    v-else
                    :model-value="form.solarEventTimespanTime"
                    :label="t('time')"
                    type="time"
                    :rules="[rules.required]"
                    @update:model-value="updateField('solarEventTimespanTime', $event)"
                >
                    <template #prepend-inner>
                        <v-icon
                            :color="form.solarEventStart ? 'red' : 'green'"
                            :icon="form.solarEventStart ? 'mdi-clock-end' : 'mdi-clock-start'"
                        />
                    </template>
                </v-text-field>
            </v-col>
        </v-col>
        <v-col v-if="form.timespan === 'solar'" cols="12" class="d-flex justify-center mt-2">
            <v-label>{{ t('endEvent') }}</v-label>
        </v-col>
        <v-col v-if="form.timespan === 'solar'" cols="12" class="d-flex justify-center">
            <v-select
                :model-value="form.solarEventEnd"
                :items="solarEvents"
                :label="t('selectEvent')"
                required
                :rules="[rules.required]"
                @update:model-value="updateField('solarEventEnd', $event)"
            >
                <template #prepend-inner>
                    <v-icon>mdi-weather-sunset-down</v-icon>
                </template>
            </v-select>
        </v-col>
        <v-col v-if="form.timespan === 'solar'" cols="12" class="d-flex justify-center">
            <v-select
                :model-value="form.offsetEnd"
                :items="offsetItems"
                :label="t('offsetMinutes')"
                :rules="[rules.requiredNumber]"
                @update:model-value="updateField('offsetEnd', $event)"
            >
                <template #prepend-inner>
                    <v-icon>mdi-plus-minus</v-icon>
                </template>
            </v-select>
        </v-col>
    </v-row>
</template>

<script>
import { formatTime, getTimespanMode, updateTimeHour } from '../utils/schedule-helpers.mjs'

export default {
    name: 'TimespanFields',
    props: {
        form: {
            type: Object,
            required: true
        },
        uiProps: {
            type: Object,
            default: () => ({})
        },
        durationItems: {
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
        rules: {
            type: Object,
            required: true
        },
        t: {
            type: Function,
            required: true
        }
    },
    emits: ['update-field'],
    data () {
        return {
            modalTime: false
        }
    },
    computed: {
        formattedSolarTime () {
            return formatTime(this.form.solarEventTimespanTime, this.uiProps.use24HourFormat)
        },
        timespanMode () {
            return getTimespanMode(this.uiProps)
        }
    },
    methods: {
        updateField (field, value) {
            this.$emit('update-field', field, value)
        },
        onTimeHourUpdate (hour) {
            const updated = updateTimeHour(this.form.solarEventTimespanTime, hour, Boolean(this.uiProps.use24HourFormat))
            this.updateField('solarEventTimespanTime', updated)
        }
    }
}
</script>
