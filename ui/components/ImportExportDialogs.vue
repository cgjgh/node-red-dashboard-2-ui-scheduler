<template>
    <div>
        <!-- Export Dialog -->
        <v-dialog
            :model-value="showExport"
            content-class="nrdb2-ui-scheduler"
            max-width="500"
            @update:model-value="$emit('update:showExport', $event)"
        >
            <v-card data-cy="export-dialog">
                <v-row v-if="copiedAlert">
                    <v-alert
                        data-cy="export-copied-alert"
                        :model-value="copiedAlert"
                        min-height="fit-content"
                        type="success"
                        color="green"
                        closable
                        @update:model-value="$emit('update:copiedAlert', $event)"
                    >
                        {{ t('copiedToClipboard') }}
                    </v-alert>
                </v-row>
                <v-card-title class="text-h5">{{ t('exportSchedule') }}</v-card-title>
                <v-card-text>
                    <div v-if="exportLoading" class="text-center">
                        <v-progress-circular indeterminate color="blue" size="40" />
                        <div style="margin-top: 10px;">{{ t('loadingScheduleExport') }}</div>
                    </div>
                    <div v-else-if="exportError">
                        <v-alert type="error" density="compact" variant="outlined">{{ exportError }}</v-alert>
                    </div>
                    <div v-else>
                        <v-textarea
                            :model-value="exportedScheduleJSON"
                            :label="t('exportedSchedule')"
                            rows="10"
                            auto-grow
                            readonly
                        />
                    </div>
                </v-card-text>
                <v-card-actions>
                    <v-spacer />
                    <v-btn data-cy="close-export-btn" variant="outlined" @click="$emit('close-export')">
                        {{ t('close') }}
                    </v-btn>
                    <v-btn
                        data-cy="copy-export-btn"
                        variant="outlined"
                        color="primary"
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
            max-width="500"
            @update:model-value="$emit('update:showImport', $event)"
        >
            <v-card data-cy="import-dialog">
                <v-card-title class="text-h5">{{ t('importSchedule') }}</v-card-title>
                <v-card-text>
                    <v-textarea
                        id="nrdb2-ui-scheduler-import-schedule-textarea"
                        data-cy="import-schedule-textarea"
                        :model-value="importText"
                        :label="t('pasteJSONSchedule')"
                        rows="10"
                        auto-grow
                        @update:model-value="$emit('update:importText', $event)"
                    />
                </v-card-text>
                <v-card-actions>
                    <v-spacer />
                    <v-btn data-cy="cancel-import-btn" variant="outlined" @click="$emit('close-import')">
                        {{ t('cancel') }}
                    </v-btn>
                    <v-btn
                        data-cy="confirm-import-btn"
                        variant="outlined"
                        color="primary"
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
