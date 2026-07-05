import { Home, History, BarChart3, Settings, GraduationCap, Tag, Monitor, ChevronUp, User, LogOut, Sun, Moon, SunMoon } from 'lucide-react'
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
	DropdownMenuRadioGroup,
	DropdownMenuRadioItem,
	DropdownMenuSeparator,
	DropdownMenuSub,
	DropdownMenuSubContent,
	DropdownMenuSubTrigger,
	DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useTheme, type Theme } from './theme-provider'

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
	{ href: '/admin/sessions', label: 'Sessions', icon: Monitor },
	{ href: '/admin/tools', label: 'Tools', icon: Settings },
	{ href: '/admin/schools', label: 'Schools', icon: GraduationCap },
	{ href: '/admin/categories', label: 'Categories', icon: Tag },
]

export function AuthenticatedNav({ isAdmin, userName, userEmail }: AuthenticatedNavProps) {
	const currentPage = typeof window !== 'undefined' ? window.location.pathname : '/home'

	const { theme, setTheme } = useTheme()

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
								<DropdownMenuSub>
									<DropdownMenuSubTrigger>
										{theme === 'light' ? <Sun className='size-4' /> : theme === 'dark' ? <Moon className='size-4' /> : <SunMoon className='size-4' />}
										Theme
									</DropdownMenuSubTrigger>
									<DropdownMenuSubContent>
										<DropdownMenuRadioGroup value={theme} onValueChange={(v) => setTheme(v as Theme)}>
											<DropdownMenuRadioItem value='light'>
												<Sun className='size-4' />
												Light
											</DropdownMenuRadioItem>
											<DropdownMenuRadioItem value='dark'>
												<Moon className='size-4' />
												Dark
											</DropdownMenuRadioItem>
											<DropdownMenuRadioItem value='system'>
												<SunMoon className='size-4' />
												System
											</DropdownMenuRadioItem>
										</DropdownMenuRadioGroup>
									</DropdownMenuSubContent>
								</DropdownMenuSub>
								<DropdownMenuSeparator />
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
