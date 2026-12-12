<template>
    <div class="d-flex flex-column ga-3 mb-4">
        <div class="rounded-lg bordered-card px-3 py-2 bg-surface">
            <div class="text-caption text-medium-emphasis font-weight-medium mb-1">
                {{ t('description') }}
            </div>
            <v-progress-linear v-if="cronLoading" indeterminate color="primary" class="my-2" />
            <div v-else class="text-body-2 font-weight-medium text-center py-1">
                {{ cronDescription || '-' }}
            </div>
        </div>

        <v-expansion-panels variant="accordion">
            <v-expansion-panel v-if="cronNextDates" :title="t('nextInfo')">
                <v-expansion-panel-text>
                    <v-list density="compact">
                        <v-list-subheader class="centered-subheader">{{ t('nextDates') }}</v-list-subheader>
                        <v-list-item v-for="(date, index) in cronNextDates" :key="index">
                            <v-list-item-subtitle class="text-center">{{ date }}</v-list-item-subtitle>
                        </v-list-item>
                        <v-list-subheader class="centered-subheader">{{ t('nextTime') }}</v-list-subheader>
                        <v-list-item>
                            <v-list-item-subtitle class="text-center">{{ cronNextTime }}</v-list-item-subtitle>
                        </v-list-item>
                    </v-list>
                </v-expansion-panel-text>
            </v-expansion-panel>
            <v-expansion-panel :title="t('cronInfo')">
                <v-expansion-panel-text>
                    <CronFieldsTable :t="t" class="mb-4" />
                    <v-divider class="mb-4" />
                    <CronSpecialCharacters :t="t" />
                </v-expansion-panel-text>
            </v-expansion-panel>
        </v-expansion-panels>

        <v-text-field
            :model-value="form.cronValue"
            :label="t('expression')"
            variant="outlined"
            density="comfortable"
            class="mono-input"
            style="letter-spacing: 1.5px;"
            hide-details="auto"
            @update:model-value="$emit('update-field', 'cronValue', $event)"
        >
            <template #prepend-inner>
                <v-icon>mdi-code-brackets</v-icon>
            </template>
            <template #append-inner>
                <v-progress-circular v-if="cronLoading" indeterminate size="20" width="2" color="primary" />
                <v-icon v-else-if="cronExpValid" color="green-darken-1" size="small" icon="mdi-check-circle" />
                <v-icon v-else color="red-darken-1" size="small" icon="mdi-close-circle" />
            </template>
        </v-text-field>

        <div class="d-flex justify-center">
            <CronVuetify
                :model-value="form.cronValue"
                :fields="fields"
                :locale="locale"
                :chipProps="{ color: 'primary', variant: 'tonal' }"
                format="quartz"
                @update:model-value="$emit('update-field', 'cronValue', $event)"
            />
        </div>
    </div>
</template>

<script>
import CronFieldsTable from './CronFieldsTable.vue'
import CronSpecialCharacters from './CronSpecialCharacters.vue'
import CronVuetify from './cron-vuetify.vue'

export default {
    name: 'CronScheduleFields',
    components: {
        CronVuetify,
        CronFieldsTable,
        CronSpecialCharacters
    },
    props: {
        form: {
            type: Object,
            required: true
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
        fields: {
            type: Array,
            default: () => []
        },
        locale: {
            type: String,
            default: 'en'
        },
        t: {
            type: Function,
            required: true
        }
    },
    emits: ['update-field']
}
</script>
