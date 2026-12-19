import { createSSRApp } from 'vue'
import { renderToString } from 'vue/server-renderer'
import App from './App.vue'

export function renderLanding() {
  return renderToString(createSSRApp(App, { pathname: '/' }))
}
