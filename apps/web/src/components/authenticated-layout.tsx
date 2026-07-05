import type { ReactNode } from 'react'
import { SidebarProvider, SidebarInset, SidebarTrigger } from '@/components/ui/sidebar'
import { TooltipProvider } from '@/components/ui/tooltip'
import { Toaster } from '@/components/ui/sonner'
import { ThemeProvider } from './theme-provider'
import { AuthenticatedNav } from './authenticated-nav'
import {
	Breadcrumb,
	BreadcrumbList,
	BreadcrumbItem,
	BreadcrumbLink,
	BreadcrumbPage,
	BreadcrumbSeparator,
} from '@/components/ui/breadcrumb'
import { Fragment } from 'react'

interface AuthenticatedLayoutProps {
	children: ReactNode
	isAdmin?: boolean
	userName?: string
	userEmail?: string
	pathname?: string
	breadcrumbPageTitle?: string
}

export function AuthenticatedLayout({
	children,
	isAdmin,
	userName,
	userEmail,
	pathname,
	breadcrumbPageTitle,
}: AuthenticatedLayoutProps) {
	const currentPath = pathname || (typeof window !== 'undefined' ? window.location.pathname : '')

	const renderBreadcrumbs = () => {
		if (!currentPath || !currentPath.startsWith('/admin')) {
			return null
		}

		const cleanPath = currentPath.replace(/\/$/, '')
		const segments = cleanPath.split('/').filter(Boolean).slice(1) // Skip "admin"

		const items = [
			{
				label: 'Dashboard',
				href: '/admin',
				isLast: segments.length === 0,
			},
		]

		let currentHref = '/admin'
		for (let i = 0; i < segments.length; i++) {
			const segment = segments[i]
			currentHref += `/${segment}`
			const isLast = i === segments.length - 1

			let label = segment.charAt(0).toUpperCase() + segment.slice(1)
			if (segment === 'tools') {
				label = 'Tools'
			} else if (segment === 'categories') {
				label = 'Categories'
			} else if (segment === 'schools') {
				label = 'Schools'
			} else if (segment === 'sessions') {
				label = 'Sessions'
			}

			if (isLast && breadcrumbPageTitle) {
				label = breadcrumbPageTitle
			}

			items.push({
				label,
				href: currentHref,
				isLast,
			})
		}

		return (
			<Breadcrumb>
				<BreadcrumbList>
					{items.map((item, index) => {
						const isLast = item.isLast
						return (
							<Fragment key={item.href}>
								{index > 0 && <BreadcrumbSeparator />}
								<BreadcrumbItem>
									{isLast ? (
										<BreadcrumbPage>{item.label}</BreadcrumbPage>
									) : (
										<BreadcrumbLink href={item.href}>{item.label}</BreadcrumbLink>
									)}
								</BreadcrumbItem>
							</Fragment>
						)
					})}
				</BreadcrumbList>
			</Breadcrumb>
		)
	}

	return (
		<ThemeProvider>
			<TooltipProvider>
			<SidebarProvider>
				<AuthenticatedNav isAdmin={isAdmin} userName={userName} userEmail={userEmail} />
				<SidebarInset>
					<header className='flex h-14 shrink-0 items-stretch border-b'>
						<div className='flex items-center border-r px-4'>
							<SidebarTrigger className='-ml-1' />
						</div>
						{currentPath.startsWith('/admin') && (
							<div className='flex items-center px-4'>
								{renderBreadcrumbs()}
							</div>
						)}
					</header>
					<div className='flex-1 min-w-0 overflow-y-auto overflow-x-hidden p-6'>{children}</div>
				</SidebarInset>
			</SidebarProvider>
		<Toaster />
			</TooltipProvider>
		</ThemeProvider>
	)
}
