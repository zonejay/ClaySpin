import { createApp } from 'vue'
import App from './App.vue'

if (new URLSearchParams(location.search).get('fps') === '1') {
  void import('./trial/Trial.vue').then(({ default: Trial }) => createApp(Trial).mount('#app'))
} else {
  createApp(App).mount('#app')
}
