<template>
    <v-container class="pa-0">
        <v-data-table
            :headers="specialHeaders" hide-default-footer items-per-page="-1" :items="specialItems"
            class="elevation-1"
        >
            <template #top>
                <v-toolbar border color="navigation-background" rounded="lg">
                    <v-toolbar-title>{{ t('cronSpecialCharsTitle') }}</v-toolbar-title>
                </v-toolbar>
            </template>
        </v-data-table>
    </v-container>
</template>

<script>
export default {
    name: 'CronSpecialCharacters',
    props: {
        t: {
            type: Function,
            default: key => key
        }
    },
    computed: {
        specialHeaders () {
            return [
                { title: this.t('cronSpecialChar'), value: 'character' },
                { title: this.t('description'), value: 'description' },
                { title: this.t('cronApplicableFields'), value: 'fields' }
            ]
        },
        specialItems () {
            return [
                { character: '*', description: this.t('cronCharAsteriskDesc'), fields: this.t('cronFieldsAll') },
                { character: '-', description: this.t('cronCharDashDesc'), fields: this.t('cronFieldsAll') },
                { character: '/', description: this.t('cronCharSlashDesc'), fields: this.t('cronFieldsSlash') },
                { character: '?', description: this.t('cronCharQuestionDesc'), fields: this.t('cronFieldsDomDow') },
                { character: 'L', description: this.t('cronCharLDesc'), fields: this.t('cronFieldsDomDow') },
                { character: 'W', description: this.t('cronCharWDesc'), fields: this.t('cronFieldsDom') },
                { character: '#', description: this.t('cronCharHashDesc'), fields: this.t('cronFieldsDow') },
                { character: ',', description: this.t('cronCharCommaDesc'), fields: this.t('cronFieldsAll') }
            ]
        }
    }
}
</script>

<style scoped>
.v-data-table {
    width: 100%;
}
</style>
