import { createApp, createSSRApp } from 'vue'
import './style.css'
import App from './App.vue'

const root = document.getElementById('app')
const pathname = window.location.pathname
const create = pathname === '/' && root.hasAttribute('data-prerendered') ? createSSRApp : createApp
create(App, { pathname }).mount(root)
