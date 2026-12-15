import { useEffect, useState } from 'react'
import { Sidebar, Header, FakeBanner, PageId } from './components/Shell'
import { initController } from './lib/controller'
import Dashboard from './pages/Dashboard'
import Telemetry from './pages/Telemetry'
import Trajectory from './pages/Trajectory'
import Link from './pages/Link'
import Events from './pages/Events'
import Logger from './pages/Logger'
import Connect from './pages/Connect'

export default function App() {
  const [page, setPage] = useState<PageId>('dashboard')
  useEffect(() => { initController() }, [])
  return (
    <div className="stage relative flex h-full overflow-hidden">
      <div className="halftone pointer-events-none absolute inset-0" aria-hidden />
      <Sidebar page={page} go={setPage} />
      <div className="relative flex min-w-0 flex-1 flex-col">
        <Header />
        <FakeBanner />
        <main className="min-h-0 flex-1 overflow-y-auto">
          {page === 'dashboard' && <Dashboard go={setPage} />}
          {page === 'telemetry' && <Telemetry />}
          {page === 'trajectory' && <Trajectory />}
          {page === 'link' && <Link />}
          {page === 'events' && <Events />}
          {page === 'logger' && <Logger />}
          {page === 'connect' && <Connect />}
        </main>
      </div>
    </div>
  )
}
