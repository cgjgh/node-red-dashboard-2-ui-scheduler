import cs from '../locales/cs.json'
import de from '../locales/de.json'
import en from '../locales/en.json'
import es from '../locales/es.json'
import fr from '../locales/fr.json'
import it from '../locales/it.json'
import nl from '../locales/nl.json'
import pl from '../locales/pl.json'
import zhCN from '../locales/zh-CN.json'

const LOCALE_MESSAGES = {
    cs,
    de,
    en,
    es,
    fr,
    it,
    nl,
    pl,
    'zh-CN': zhCN
}

export function getLocaleMessages (locale) {
    return LOCALE_MESSAGES[locale] || LOCALE_MESSAGES.en
}

export function translate (localeMessages, key, params = null) {
    let text = (localeMessages && localeMessages[key]) || key
    if (params && typeof params === 'object') {
        for (const [paramKey, paramValue] of Object.entries(params)) {
            text = text.replaceAll(`{${paramKey}}`, String(paramValue))
        }
    }
    return text
}
