<template>
    <v-dialog
        :model-value="modelValue"
        content-class="nrdb2-ui-scheduler"
        min-width="fit-content"
        scrim="red-darken-4"
        color="background"
        max-width="500px"
        @update:model-value="$emit('update:modelValue', $event)"
    >
        <v-card data-cy="delete-dialog">
            <v-card-title class="text-body-2 text-center">
                {{ t('deleteScheduleConfirmation') }}
            </v-card-title>
            <v-card-actions>
                <v-spacer />
                <v-btn data-cy="confirm-delete-btn" variant="outlined" color="error" @click="$emit('confirm')">
                    {{ t('delete') }}
                </v-btn>
                <v-btn data-cy="cancel-delete-btn" variant="outlined" @click="$emit('cancel')">
                    {{ t('cancel') }}
                </v-btn>
                <v-spacer />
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
        t: {
            type: Function,
            required: true
        }
    },
    emits: ['update:modelValue', 'confirm', 'cancel']
}
</script>
