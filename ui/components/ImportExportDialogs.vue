<template>
    <div>
        <!-- Export Dialog -->
        <v-dialog
            :model-value="showExport"
            content-class="nrdb2-ui-scheduler"
            max-width="520"
            @update:model-value="$emit('update:showExport', $event)"
        >
            <v-card data-cy="export-dialog" rounded="lg" class="bordered-card">
                <v-card-title class="d-flex align-center justify-space-between text-h6 pt-4 px-5">
                    <span class="d-flex align-center ga-2">
                        <v-icon color="primary">mdi-export</v-icon>
                        {{ t('exportSchedule') }}
                    </span>
                    <v-btn icon="mdi-close" variant="text" size="small" :aria-label="t('close')" @click="$emit('close-export')" />
                </v-card-title>
                <v-divider />
                <v-card-text class="px-5 pt-4 pb-2">
                    <v-alert
                        v-if="copiedAlert"
                        data-cy="export-copied-alert"
                        :model-value="copiedAlert"
                        type="success"
                        color="green-darken-1"
                        variant="tonal"
                        density="compact"
                        class="mb-3"
                        closable
                        @update:model-value="$emit('update:copiedAlert', $event)"
                    >
                        {{ t('copiedToClipboard') }}
                    </v-alert>
                    <div v-if="exportLoading" class="text-center py-6">
                        <v-progress-circular indeterminate color="primary" size="40" />
                        <div class="text-body-2 text-medium-emphasis mt-3">{{ t('loadingScheduleExport') }}</div>
                    </div>
                    <div v-else-if="exportError">
                        <v-alert type="error" color="red-darken-1" density="compact" variant="tonal">{{ exportError }}</v-alert>
                    </div>
                    <div v-else>
                        <v-textarea
                            :model-value="exportedScheduleJSON"
                            :label="t('exportedSchedule')"
                            variant="outlined"
                            class="mono-input"
                            rows="10"
                            no-resize
                            readonly
                            hide-details
                        />
                    </div>
                </v-card-text>
                <v-divider />
                <v-card-actions class="px-5 py-3">
                    <v-spacer />
                    <v-btn data-cy="close-export-btn" variant="text" @click="$emit('close-export')">
                        {{ t('close') }}
                    </v-btn>
                    <v-btn
                        data-cy="copy-export-btn"
                        variant="flat"
                        color="primary"
                        prepend-icon="mdi-content-copy"
                        :disabled="!exportedScheduleJSON"
                        @click="$emit('copy-export')"
                    >
                        {{ t('copy') }}
                    </v-btn>
                </v-card-actions>
            </v-card>
        </v-dialog>

        <!-- Import Dialog -->
        <v-dialog
            :model-value="showImport"
            content-class="nrdb2-ui-scheduler"
            max-width="520"
            @update:model-value="$emit('update:showImport', $event)"
        >
            <v-card data-cy="import-dialog" rounded="lg" class="bordered-card">
                <v-card-title class="d-flex align-center justify-space-between text-h6 pt-4 px-5">
                    <span class="d-flex align-center ga-2">
                        <v-icon color="primary">mdi-import</v-icon>
                        {{ t('importSchedule') }}
                    </span>
                    <v-btn icon="mdi-close" variant="text" size="small" :aria-label="t('close')" @click="$emit('close-import')" />
                </v-card-title>
                <v-divider />
                <v-card-text class="px-5 pt-4 pb-2">
                    <v-textarea
                        id="nrdb2-ui-scheduler-import-schedule-textarea"
                        data-cy="import-schedule-textarea"
                        :model-value="importText"
                        :label="t('pasteJSONSchedule')"
                        :error-messages="importText.trim() && !isValidJson ? [t('invalidJson')] : []"
                        variant="outlined"
                        class="mono-input"
                        rows="10"
                        no-resize
                        @update:model-value="$emit('update:importText', $event)"
                    />
                </v-card-text>
                <v-divider />
                <v-card-actions class="px-5 py-3">
                    <v-spacer />
                    <v-btn data-cy="cancel-import-btn" variant="text" @click="$emit('close-import')">
                        {{ t('cancel') }}
                    </v-btn>
                    <v-btn
                        data-cy="confirm-import-btn"
                        variant="flat"
                        color="primary"
                        prepend-icon="mdi-import"
                        :disabled="!isValidJson"
                        @click="$emit('confirm-import')"
                    >
                        {{ t('import') }}
                    </v-btn>
                </v-card-actions>
            </v-card>
        </v-dialog>
    </div>
</template>

<script>
export default {
    name: 'ImportExportDialogs',
    props: {
        showExport: {
            type: Boolean,
            default: false
        },
        exportLoading: {
            type: Boolean,
            default: false
        },
        exportError: {
            type: String,
            default: ''
        },
        exportedScheduleJSON: {
            type: String,
            default: ''
        },
        copiedAlert: {
            type: Boolean,
            default: false
        },
        showImport: {
            type: Boolean,
            default: false
        },
        importText: {
            type: String,
            default: ''
        },
        isValidJson: {
            type: Boolean,
            default: false
        },
        t: {
            type: Function,
            required: true
        }
    },
    emits: [
        'update:showExport',
        'update:copiedAlert',
        'close-export',
        'copy-export',
        'update:showImport',
        'update:importText',
        'close-import',
        'confirm-import'
    ]
}
</script>
