import { useState } from 'react'
import './api'
import GuestScreen from './GuestScreen'
import OwnerScreen from './OwnerScreen'
import { Button } from './components/ui/button'

type Tab = 'owner' | 'guest'

function App() {
  const [tab, setTab] = useState<Tab>('owner')

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-8 sm:px-6">
      <header className="flex flex-col gap-2">
        <h1 className="text-3xl font-semibold tracking-tight">Календарь звонков</h1>
        <p className="text-muted-foreground">
          Создавайте типы встреч, а гости выберут удобное время для звонка.
        </p>
      </header>

      <nav className="app-tabs flex items-center gap-2" aria-label="Разделы">
        <Button
          type="button"
          variant={tab === 'owner' ? 'default' : 'outline'}
          className="app-tab"
          aria-pressed={tab === 'owner'}
          onClick={() => setTab('owner')}
        >
          Владелец
        </Button>
        <Button
          type="button"
          variant={tab === 'guest' ? 'default' : 'outline'}
          className="app-tab"
          aria-pressed={tab === 'guest'}
          onClick={() => setTab('guest')}
        >
          Гость
        </Button>
      </nav>

      {tab === 'owner' ? <OwnerScreen /> : <GuestScreen />}
    </main>
  )
}

export default App
