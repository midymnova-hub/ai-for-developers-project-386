import { useState } from 'react'
import './api'
import './App.css'
import GuestScreen from './GuestScreen'
import OwnerScreen from './OwnerScreen'

type Tab = 'owner' | 'guest'

function App() {
  const [tab, setTab] = useState<Tab>('owner')

  return (
    <main className="app">
      <header className="app-header">
        <h1>Календарь звонков</h1>
        <p>Создавайте типы встреч, а гости выберут удобное время для звонка.</p>
      </header>

      <nav className="app-tabs" aria-label="Разделы">
        <button
          type="button"
          className="app-tab"
          aria-pressed={tab === 'owner'}
          onClick={() => setTab('owner')}
        >
          Владелец
        </button>
        <button
          type="button"
          className="app-tab"
          aria-pressed={tab === 'guest'}
          onClick={() => setTab('guest')}
        >
          Гость
        </button>
      </nav>

      {tab === 'owner' ? <OwnerScreen /> : <GuestScreen />}
    </main>
  )
}

export default App
