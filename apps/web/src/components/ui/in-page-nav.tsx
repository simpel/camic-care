import { useEffect, useState } from 'react'

interface NavItem {
	id: string
	label: string
}

export function InPageNav() {
	const [items, setItems] = useState<NavItem[]>([])
	const [activeId, setActiveId] = useState('')

	useEffect(() => {
		const sections = Array.from(document.querySelectorAll<HTMLElement>('[data-nav-label]'))
		const navItems = sections.map((el) => ({
			id: el.id,
			label: el.getAttribute('data-nav-label')!,
		}))
		setItems(navItems)
		if (navItems.length) setActiveId(navItems[0].id)

		const visible = new Map<string, number>()
		const observers = sections.map((el) => {
			const obs = new IntersectionObserver(
				([entry]) => {
					if (entry.isIntersecting) {
						visible.set(el.id, entry.intersectionRatio)
					} else {
						visible.delete(el.id)
					}
					if (visible.size > 0) {
						const top = [...visible.entries()].sort((a, b) => b[1] - a[1])[0][0]
						setActiveId(top)
					}
				},
				{ threshold: [0, 0.1, 0.5], rootMargin: '-80px 0px -40% 0px' }
			)
			obs.observe(el)
			return obs
		})

		return () => observers.forEach((o) => o.disconnect())
	}, [])

	const scrollTo = (id: string) => {
		document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
	}

	return (
		<nav className='flex gap-1 pb-0'>
			{items.map(({ id, label }) => (
				<button
					key={id}
					onClick={() => scrollTo(id)}
					className={[
						'px-3 py-2 text-sm font-medium border-b-2 -mb-px transition-colors',
						activeId === id
							? 'border-slate-900 text-slate-900'
							: 'border-transparent text-slate-500 hover:text-slate-700',
					].join(' ')}
				>
					{label}
				</button>
			))}
		</nav>
	)
}
