import type { ReactNode } from 'react'
import { Fragment } from 'react'
import { SidebarProvider, SidebarInset, SidebarTrigger } from '@/components/ui/sidebar'
import { TooltipProvider } from '@/components/ui/tooltip'
import { Toaster } from '@/components/ui/sonner'
import {
	Breadcrumb,
	BreadcrumbItem,
	BreadcrumbLink,
	BreadcrumbList,
	BreadcrumbPage,
	BreadcrumbSeparator,
} from '@/components/ui/breadcrumb'
import { AppNav, type SchoolWithTools } from '@/components/app-nav'

export type BreadcrumbEntry = { label: string; href?: string }

function computeDefaultBreadcrumbs(path: string, pageTitle?: string): BreadcrumbEntry[] {
	const cleanPath = path.replace(/\/$/, '')
	const segments = cleanPath.split('/').filter(Boolean)

	if (cleanPath === '' || cleanPath === '/') return []

	const breadcrumbs: BreadcrumbEntry[] = []

	if (cleanPath.startsWith('/admin')) {
		breadcrumbs.push({ label: 'Dashboard', href: '/admin' })

		let currentHref = '/admin'
		const adminSegments = segments.slice(1)
		for (let i = 0; i < adminSegments.length; i++) {
			const segment = adminSegments[i]
			currentHref += `/${segment}`
			const isLast = i === adminSegments.length - 1

			let label = segment.charAt(0).toUpperCase() + segment.slice(1)
			if (segment === 'tools') label = 'Tools'
			else if (segment === 'categories') label = 'Categories'
			else if (segment === 'schools') label = 'Schools'
			else if (segment === 'sessions') label = 'Sessions'

			if (isLast && pageTitle) label = pageTitle

			breadcrumbs.push({
				label,
				href: isLast ? undefined : currentHref,
			})
		}
	} else if (cleanPath.startsWith('/school/')) {
		breadcrumbs.push({ label: 'Schools', href: '/schools' })

		const schoolSlug = segments[1]
		if (schoolSlug) {
			breadcrumbs.push({
				label: schoolSlug.charAt(0).toUpperCase() + schoolSlug.slice(1),
				href: segments.length === 2 ? undefined : `/school/${schoolSlug}`,
			})

			if (segments.length > 2 && segments[2] === 'tool' && segments[3]) {
				breadcrumbs.push({
					label: pageTitle || segments[3],
					href: undefined,
				})
			}
		}
	}

	return breadcrumbs
}

interface AppLayoutProps {
	children: ReactNode
	schools: SchoolWithTools[]
	isLoggedIn?: boolean
	isAdmin?: boolean
	userName?: string
	userEmail?: string
	pathname?: string
	breadcrumbs?: BreadcrumbEntry[]
	breadcrumbPageTitle?: string
}

export function AppLayout({
	children,
	schools,
	isLoggedIn,
	isAdmin,
	userName,
	userEmail,
	pathname,
	breadcrumbs,
	breadcrumbPageTitle,
}: AppLayoutProps) {
	const currentPath = pathname || (typeof window !== 'undefined' ? window.location.pathname : '')

	const computedBreadcrumbs = breadcrumbs ?? computeDefaultBreadcrumbs(currentPath, breadcrumbPageTitle)

	return (
		<TooltipProvider>
			<SidebarProvider>
				<AppNav
					schools={schools}
					isLoggedIn={isLoggedIn}
					isAdmin={isAdmin}
					userName={userName}
					userEmail={userEmail}
					currentPath={currentPath}
				/>
				<SidebarInset>
					<header className='flex h-14 shrink-0 items-stretch border-b'>
						<div className='flex items-center border-r px-4'>
							<SidebarTrigger className='-ml-1' />
						</div>
						{computedBreadcrumbs.length > 0 && (
							<div className='flex items-center px-4'>
								<Breadcrumb>
									<BreadcrumbList>
										{computedBreadcrumbs.map((item, i) => {
											const isLast = i === computedBreadcrumbs.length - 1
											return (
												<Fragment key={i}>
													{i > 0 && <BreadcrumbSeparator />}
													<BreadcrumbItem>
														{isLast || !item.href ? (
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
							</div>
						)}
					</header>
					<div className='flex-1 min-w-0 overflow-y-auto overflow-x-hidden p-6'>{children}</div>
				</SidebarInset>
			</SidebarProvider>
			<Toaster />
		</TooltipProvider>
	)
}
