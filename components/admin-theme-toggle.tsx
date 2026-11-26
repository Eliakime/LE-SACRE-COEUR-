'use client'

import { useEffect, useState } from 'react'
import { Moon, Sun } from 'lucide-react'

export function AdminThemeToggle() {
  const [dark, setDark] = useState(false)

  useEffect(() => () => document.body.classList.remove('admin-dark'), [])

  function toggleTheme() {
    const nextDark = !dark
    document.body.classList.toggle('admin-dark', nextDark)
    setDark(nextDark)
  }

  return (
    <button className="theme-toggle" type="button" onClick={toggleTheme} aria-label={dark ? 'Activer le thème clair' : 'Activer le thème sombre'} aria-pressed={dark}>
      {dark ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}
      <span>{dark ? 'Clair' : 'Sombre'}</span>
    </button>
  )
}
