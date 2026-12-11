<template>
    <v-row justify="center" no-gutters class="my-6">
        <v-col cols="12" class="d-flex justify-center">
            <v-label>{{ t('description') }}</v-label>
        </v-col>
        <v-col cols="12" class="d-flex justify-center">
            <v-textarea
                v-if="!cronLoading"
                :model-value="cronDescription"
                readonly
                rows="2"
                auto-grow
                variant="solo"
                class="centered-input"
            />
            <v-progress-linear v-else indeterminate />
        </v-col>
        <v-col cols="12" class="d-flex justify-center">
            <v-expansion-panels class="my-4" variant="popout">
                <v-expansion-panel v-if="cronNextDates" :title="t('nextInfo')">
                    <v-expansion-panel-text>
                        <v-list>
                            <v-list-subheader class="centered-subheader">{{ t('nextDates') }}</v-list-subheader>
                            <v-list-item v-for="(date, index) in cronNextDates" :key="index" class="px-auto">
                                {{ date }}
                            </v-list-item>
                            <v-list-subheader class="centered-subheader">{{ t('nextTime') }}</v-list-subheader>
                            <v-list-item class="px-auto">{{ cronNextTime }}</v-list-item>
                        </v-list>
                    </v-expansion-panel-text>
                </v-expansion-panel>
                <v-expansion-panel :title="t('cronInfo')">
                    <v-expansion-panel-text>
                        <CronFieldsTable :t="t" class="mb-4" />
                        <v-divider />
                        <CronSpecialCharacters :t="t" />
                    </v-expansion-panel-text>
                </v-expansion-panel>
            </v-expansion-panels>
        </v-col>
        <v-col cols="12" class="d-flex justify-center mt-3">
            <v-label>{{ t('expression') }}</v-label>
        </v-col>
        <v-col cols="11" class="d-flex justify-center">
            <v-text-field
                :model-value="form.cronValue"
                style="letter-spacing: 2px;"
                @update:model-value="$emit('update-field', 'cronValue', $event)"
            >
                <template #prepend-inner>
                    <v-icon>mdi-code-brackets</v-icon>
                </template>
            </v-text-field>
            <v-col cols="1" class="d-flex justify-center">
                <v-progress-circular v-if="cronLoading" indeterminate size="24" />
                <v-icon v-if="!cronLoading && cronExpValid" color="green" icon="mdi-check-circle" />
                <v-icon v-if="!cronLoading && !cronExpValid" color="red" icon="mdi-close-circle" />
            </v-col>
        </v-col>
        <v-col cols="12" class="d-flex justify-center">
            <CronVuetify
                :model-value="form.cronValue"
                :fields="fields"
                :locale="locale"
                :chipProps="{ color: 'primary' }"
                format="quartz"
                @update:model-value="$emit('update-field', 'cronValue', $event)"
            />
        </v-col>
    </v-row>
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
