import '@fontsource-variable/bricolage-grotesque'
import '@fontsource/dm-sans/400.css'
import '@fontsource/dm-sans/500.css'
import '@fontsource/dm-sans/700.css'
import './app.css'
import { mount } from 'svelte'
import App from './App.svelte'
import { pageLang } from './i18n/index.svelte'
import { trackPresses } from './lib/focus'
import { sendLanguage } from './lib/pb'
import { followHash } from './lib/router.svelte'
import { warnBeforeUnload } from './lib/unsaved.svelte'

sendLanguage(pageLang)
followHash()
warnBeforeUnload()
trackPresses()
mount(App, { target: document.getElementById('app')! })
