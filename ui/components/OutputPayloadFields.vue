<template>
    <v-row justify="center" no-gutters>
        <v-col cols="12" class="d-flex justify-center">
            <v-label>{{ t('output') }}</v-label>
        </v-col>
        <v-col cols="12" class="d-flex justify-center">
            <v-btn-toggle
                :model-value="form.payloadType"
                class="scheduler-button"
                mandatory
                divided
                variant="elevated"
                border="sm"
                rounded="xl"
                @update:model-value="updateField('payloadType', $event)"
            >
                <v-btn
                    v-if="!isTimespan"
                    prepend-icon="mdi-close-circle-outline"
                    :value="false"
                    color="red"
                >
                    {{ t('false') }}
                </v-btn>
                <v-btn
                    v-if="!isTimespan"
                    prepend-icon="mdi-check-circle-outline"
                    :value="true"
                    color="green"
                >
                    {{ t('true') }}
                </v-btn>
                <v-btn
                    v-if="isTimespan"
                    prepend-icon="mdi-check-circle-outline"
                    value="true_false"
                    color="green"
                >
                    {{ t('trueFalse') }}
                </v-btn>
                <v-btn
                    v-if="uiProps.uiOptionCustomOutput"
                    prepend-icon="mdi-code-braces"
                    value="custom"
                    color="blue"
                >
                    {{ t('custom') }}
                </v-btn>
            </v-btn-toggle>
        </v-col>
        <v-col v-if="form.payloadType === 'custom'" cols="12" class="d-flex justify-center mt-3">
            <v-select
                :model-value="form.customPayloadStart?.id ?? form.customPayloadStart"
                :items="customPayloads"
                :item-title="payloadTitle"
                item-value="id"
                :label="isTimespan ? (form.timespan !== 'time' ? t('customOutputStart') : (form.solarEventStart && form.scheduleType === 'solar' ? t('customOutputSolarEvent') : t('customOutputStart'))) : t('customOutput')"
                no-data-text="No custom payloads defined"
                :rules="[rules.required]"
                @update:model-value="updateField('customPayloadStart', $event)"
            >
                <template #prepend-inner>
                    <v-icon
                        v-if="isTimespan && form.scheduleType === 'solar' && form.timespan === 'time'"
                        color="green"
                        :icon="form.solarEventStart ? 'mdi-weather-sunset' : 'mdi-clock'"
                    />
                    <v-icon
                        :color="isTimespan ? 'green' : undefined"
                        :icon="isTimespan ? 'mdi-arrow-expand-right' : 'mdi-arrow-right-thin'"
                    />
                </template>
            </v-select>
        </v-col>
        <v-col v-if="form.payloadType === 'custom' && isTimespan" cols="12" class="d-flex justify-center">
            <v-select
                :model-value="form.customPayloadEnd?.id ?? form.customPayloadEnd"
                :items="customPayloads"
                :item-title="payloadTitle"
                item-value="id"
                :label="isTimespan && form.timespan !== 'time' ? t('customOutputEnd') : (!form.solarEventStart && form.scheduleType === 'solar' ? t('customOutputSolarEvent') : t('customOutputEnd'))"
                no-data-text="No custom payloads defined"
                :rules="[rules.required]"
                @update:model-value="updateField('customPayloadEnd', $event)"
            >
                <template #prepend-inner>
                    <v-icon
                        v-if="isTimespan && form.scheduleType === 'solar' && form.timespan === 'time'"
                        color="red"
                        :icon="!form.solarEventStart ? 'mdi-weather-sunset' : 'mdi-clock'"
                    />
                    <v-icon color="red" icon="mdi-arrow-collapse-right" />
                </template>
            </v-select>
        </v-col>
    </v-row>
</template>

<script>
import { getCustomPayloadTitle } from '../utils/schedule-helpers.mjs'

export default {
    name: 'OutputPayloadFields',
    props: {
        form: {
            type: Object,
            required: true
        },
        uiProps: {
            type: Object,
            default: () => ({})
        },
        isTimespan: {
            type: Boolean,
            default: false
        },
        customPayloads: {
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
    methods: {
        updateField (field, value) {
            this.$emit('update-field', field, value)
        },
        payloadTitle (item) {
            return getCustomPayloadTitle(item)
        }
    }
}
</script>
