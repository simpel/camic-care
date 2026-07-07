import { useState, useEffect } from 'react'

export type Theme = 'dark' | 'light' | 'system'

const STORAGE_KEY = 'theme'

function resolveTheme(theme: Theme): 'dark' | 'light' {
	if (theme !== 'system') return theme
	if (typeof window === 'undefined') return 'light'
	return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

export function useTheme() {
	const [theme, setThemeState] = useState<Theme>('system')

	useEffect(() => {
		const stored = localStorage.getItem(STORAGE_KEY) as Theme | null
		if (stored) setThemeState(stored)
	}, [])

	function setTheme(t: Theme) {
		localStorage.setItem(STORAGE_KEY, t)
		const resolved = resolveTheme(t)
		document.documentElement.classList.remove('light', 'dark')
		document.documentElement.classList.add(resolved)
		setThemeState(t)
	}

	return { theme, setTheme }
}
