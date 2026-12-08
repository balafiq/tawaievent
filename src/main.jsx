import React from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import './styles.css'
import { useStore } from './store.js'
import { sceneApi } from './components/Scene.jsx'

// Akses untuk automasi/penyahpepijat: window.tawai.useStore.getState()
window.tawai = { useStore, sceneApi }

createRoot(document.getElementById('root')).render(<App />)
