import type { ReactNode } from 'react'
import { SidebarProvider, SidebarInset, SidebarTrigger } from '@/components/ui/sidebar'
import { AuthenticatedNav } from './authenticated-nav'

interface AuthenticatedLayoutProps {
	children: ReactNode
	isAdmin?: boolean
	userName?: string
	userEmail?: string
}

export function AuthenticatedLayout({ children, isAdmin, userName, userEmail }: AuthenticatedLayoutProps) {
	return (
		<SidebarProvider>
			<AuthenticatedNav isAdmin={isAdmin} userName={userName} userEmail={userEmail} />
			<SidebarInset>
				<header className='flex h-14 shrink-0 items-stretch border-b'>
					<div className='flex items-center border-r px-4'>
						<SidebarTrigger className='-ml-1' />
					</div>
				</header>
				<div className='flex-1 overflow-auto p-6'>{children}</div>
			</SidebarInset>
		</SidebarProvider>
	)
}
