<template>
    <v-dialog
        :model-value="modelValue"
        content-class="nrdb2-ui-scheduler"
        max-width="440px"
        @update:model-value="$emit('update:modelValue', $event)"
    >
        <v-card data-cy="delete-dialog" rounded="lg" class="bordered-card">
            <v-card-title class="d-flex align-center ga-2 text-h6 pt-4 px-5">
                <v-icon color="red-darken-1">mdi-alert-circle-outline</v-icon>
                <span>{{ t('delete') }}</span>
            </v-card-title>
            <v-card-text class="px-5 pt-2 pb-4">
                <p class="text-body-2">{{ t('deleteScheduleConfirmation') }}</p>
                <v-alert
                    v-if="scheduleName"
                    data-cy="delete-schedule-name"
                    color="red-darken-1"
                    variant="tonal"
                    density="compact"
                    :icon="false"
                    class="mt-3 text-body-2 font-weight-medium"
                >
                    {{ scheduleName }}
                </v-alert>
            </v-card-text>
            <v-divider />
            <v-card-actions class="px-5 py-3">
                <v-spacer />
                <v-btn data-cy="cancel-delete-btn" variant="text" @click="$emit('cancel')">
                    {{ t('cancel') }}
                </v-btn>
                <v-btn data-cy="confirm-delete-btn" variant="flat" color="red-darken-1" @click="$emit('confirm')">
                    {{ t('delete') }}
                </v-btn>
            </v-card-actions>
        </v-card>
    </v-dialog>
</template>

<script>
export default {
    name: 'DeleteConfirmDialog',
    props: {
        modelValue: {
            type: Boolean,
            default: false
        },
        scheduleName: {
            type: String,
            default: ''
        },
        t: {
            type: Function,
            required: true
        }
    },
    emits: ['update:modelValue', 'confirm', 'cancel']
}
</script>
