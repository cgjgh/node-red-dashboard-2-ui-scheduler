<template>
    <div :data-cy="dataCy || undefined" class="w-100">
        <v-text-field
            data-cy="stepper-input"
            :model-value="modelValue"
            :label="label"
            type="number"
            :min="Number.isFinite(min) ? min : undefined"
            :max="Number.isFinite(max) ? max : undefined"
            :step="step"
            :suffix="suffix || undefined"
            :rules="rules"
            :hide-details="hideDetails"
            variant="outlined"
            density="comfortable"
            @update:model-value="onInput"
            @blur="onBlur"
        >
            <template v-if="prependInnerIcon" #prepend-inner>
                <v-icon>{{ prependInnerIcon }}</v-icon>
            </template>
            <template #append-inner>
                <div class="d-flex align-center ga-1">
                    <v-btn
                        data-cy="stepper-decrement"
                        icon="mdi-minus"
                        variant="text"
                        size="x-small"
                        density="compact"
                        :disabled="numericValue <= min"
                        aria-label="Decrease"
                        @click.stop="decrement"
                    />
                    <v-btn
                        data-cy="stepper-increment"
                        icon="mdi-plus"
                        variant="text"
                        size="x-small"
                        density="compact"
                        :disabled="numericValue >= max"
                        aria-label="Increase"
                        @click.stop="increment"
                    />
                </div>
            </template>
        </v-text-field>

        <div v-if="filteredPresets.length > 0" class="d-flex flex-wrap ga-1 mt-1">
            <v-chip
                v-for="preset in filteredPresets"
                :key="preset"
                data-cy="stepper-preset"
                :data-preset="preset"
                size="x-small"
                :color="Number(modelValue) === preset ? 'primary' : undefined"
                :variant="Number(modelValue) === preset ? 'flat' : 'tonal'"
                @click="selectPreset(preset)"
            >
                {{ formatPreset(preset) }}
            </v-chip>
        </div>
    </div>
</template>

<script>
export default {
    name: 'NumberStepperField',
    props: {
        modelValue: {
            type: [Number, String],
            default: null
        },
        label: {
            type: String,
            default: ''
        },
        min: {
            type: Number,
            default: -Infinity
        },
        max: {
            type: Number,
            default: Infinity
        },
        step: {
            type: Number,
            default: 1
        },
        prependInnerIcon: {
            type: String,
            default: ''
        },
        suffix: {
            type: String,
            default: ''
        },
        rules: {
            type: Array,
            default: () => []
        },
        presets: {
            type: Array,
            default: () => []
        },
        dataCy: {
            type: String,
            default: ''
        },
        hideDetails: {
            type: [Boolean, String],
            default: 'auto'
        }
    },
    emits: ['update:modelValue'],
    computed: {
        numericValue () {
            const parsed = Number(this.modelValue)
            return Number.isFinite(parsed) && this.modelValue !== '' && this.modelValue !== null ? parsed : 0
        },
        filteredPresets () {
            return this.presets.filter(p => p >= this.min && p <= this.max)
        }
    },
    methods: {
        clamp (val) {
            let next = val
            if (Number.isFinite(this.min)) {
                next = Math.max(this.min, next)
            }
            if (Number.isFinite(this.max)) {
                next = Math.min(this.max, next)
            }
            return next
        },
        onInput (raw) {
            if (raw === '' || raw === null || raw === undefined) {
                this.$emit('update:modelValue', null)
                return
            }
            const parsed = Number(raw)
            if (Number.isFinite(parsed)) {
                this.$emit('update:modelValue', parsed)
            }
        },
        onBlur () {
            if (this.modelValue === '' || this.modelValue === null || this.modelValue === undefined) {
                return
            }
            const parsed = Number(this.modelValue)
            if (Number.isFinite(parsed)) {
                const clamped = this.clamp(Math.trunc(parsed))
                if (clamped !== parsed) {
                    this.$emit('update:modelValue', clamped)
                }
            }
        },
        decrement () {
            const base = (this.modelValue === '' || this.modelValue === null || this.modelValue === undefined)
                ? (Number.isFinite(this.min) ? this.min : 0)
                : this.numericValue
            this.$emit('update:modelValue', this.clamp(base - this.step))
        },
        increment () {
            const base = (this.modelValue === '' || this.modelValue === null || this.modelValue === undefined)
                ? (Number.isFinite(this.min) ? this.min : 0)
                : this.numericValue
            this.$emit('update:modelValue', this.clamp(base + this.step))
        },
        selectPreset (preset) {
            this.$emit('update:modelValue', this.clamp(preset))
        },
        formatPreset (preset) {
            if (this.min < 0 && preset > 0) {
                return `+${preset}`
            }
            return String(preset)
        }
    }
}
</script>
