import { createRoot } from 'react-dom/client'
import { appwrite } from './appwrite'

function App() {
  return (
    <main style={{ fontFamily: 'system-ui', maxWidth: '42rem', margin: '12vh auto', padding: '1rem' }}>
      <h1>Agenda Monitoring</h1>
      <p>{appwrite ? 'Appwrite client configured.' : 'Appwrite configuration pending.'}</p>
    </main>
  )
}

createRoot(document.getElementById('root')!).render(<App />)
