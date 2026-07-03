import { Home, History, BarChart3, Settings, Activity, SlidersHorizontal, GraduationCap, Tag, ChevronUp, User, LogOut } from 'lucide-react'
import {
	Sidebar,
	SidebarContent,
	SidebarFooter,
	SidebarGroup,
	SidebarGroupContent,
	SidebarGroupLabel,
	SidebarHeader,
	SidebarMenu,
	SidebarMenuButton,
	SidebarMenuItem,
} from '@/components/ui/sidebar'
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

interface AuthenticatedNavProps {
	isAdmin?: boolean
	userName?: string
	userEmail?: string
}

const personalLinks = [
	{ href: '/home', label: 'Home', icon: Home },
	{ href: '/history', label: 'History', icon: History },
]

const adminLinks = [
	{ href: '/admin', label: 'Dashboard', icon: BarChart3 },
	{ href: '/admin/tools', label: 'Tools', icon: Settings },
	{ href: '/admin/schools', label: 'Schools', icon: GraduationCap },
	{ href: '/admin/categories', label: 'Categories', icon: Tag },
	{ href: '/admin/analytics', label: 'Analytics', icon: Activity },
	{ href: '/admin/settings', label: 'Settings', icon: SlidersHorizontal },
]

export function AuthenticatedNav({ isAdmin, userName, userEmail }: AuthenticatedNavProps) {
	const currentPage = typeof window !== 'undefined' ? window.location.pathname : '/home'

	const handleSignOut = async () => {
		await fetch('/api/auth/sign-out', { method: 'POST', credentials: 'include' })
		window.location.href = '/login'
	}

	return (
		<Sidebar>
			<SidebarHeader className='px-4 py-4'>
				<span className='text-sm font-semibold text-muted-foreground tracking-wide uppercase'>Therapy</span>
			</SidebarHeader>
			<SidebarContent>
				<SidebarGroup>
					<SidebarGroupLabel>Personal</SidebarGroupLabel>
					<SidebarGroupContent>
						<SidebarMenu>
							{personalLinks.map(({ href, label, icon: Icon }) => (
								<SidebarMenuItem key={href}>
									<SidebarMenuButton render={<a href={href} />} isActive={currentPage === href}>
										<Icon />
										<span>{label}</span>
									</SidebarMenuButton>
								</SidebarMenuItem>
							))}
						</SidebarMenu>
					</SidebarGroupContent>
				</SidebarGroup>
				{isAdmin && (
					<SidebarGroup>
						<SidebarGroupLabel>Admin</SidebarGroupLabel>
						<SidebarGroupContent>
							<SidebarMenu>
								{adminLinks.map(({ href, label, icon: Icon }) => (
									<SidebarMenuItem key={href}>
										<SidebarMenuButton render={<a href={href} />} isActive={currentPage === href}>
											<Icon />
											<span>{label}</span>
										</SidebarMenuButton>
									</SidebarMenuItem>
								))}
							</SidebarMenu>
						</SidebarGroupContent>
					</SidebarGroup>
				)}
			</SidebarContent>
			<SidebarFooter className='px-2 pb-4'>
				<SidebarMenu>
					<SidebarMenuItem>
						<DropdownMenu>
							<DropdownMenuTrigger
								className='flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-sidebar-accent hover:text-sidebar-accent-foreground'
							>
								<User className='size-4 shrink-0' />
								<div className='flex flex-col items-start min-w-0 flex-1 text-left'>
									<span className='text-sm font-medium truncate w-full leading-tight'>{userName ?? 'Account'}</span>
									{userEmail && (
										<span className='text-xs text-muted-foreground truncate w-full leading-tight'>{userEmail}</span>
									)}
								</div>
								<ChevronUp className='ml-auto size-4 shrink-0' />
							</DropdownMenuTrigger>
							<DropdownMenuContent side='top' align='start' className='w-56'>
								<DropdownMenuItem onClick={handleSignOut}>
									<LogOut />
									Sign out
								</DropdownMenuItem>
							</DropdownMenuContent>
						</DropdownMenu>
					</SidebarMenuItem>
				</SidebarMenu>
			</SidebarFooter>
		</Sidebar>
	)
}
