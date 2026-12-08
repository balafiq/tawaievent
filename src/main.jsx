import React from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import './styles.css'
import { useStore } from './store.js'
import { sceneApi } from './components/Scene.jsx'
import { runCommand } from './chat/commands.js'

// Akses untuk automasi/penyahpepijat: window.tawai.useStore.getState()
window.tawai = { useStore, sceneApi, runCommand }

createRoot(document.getElementById('root')).render(<App />)
