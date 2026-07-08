import { useState, useEffect } from 'react'
import {
	Home, History, BarChart3, Settings, GraduationCap, Tag, Monitor,
	ChevronUp, ChevronDown, User, LogOut, Sun, Moon, SunMoon, LogIn,
	Shield,
} from 'lucide-react'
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
	SidebarMenuSub,
	SidebarMenuSubButton,
	SidebarMenuSubItem,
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

type SchoolTool = { id: string; name: string }
export type SchoolWithTools = { id: string; name: string; slug: string; tools: SchoolTool[] }

interface AppNavProps {
	schools: SchoolWithTools[]
	isLoggedIn?: boolean
	isAdmin?: boolean
	userName?: string
	userEmail?: string
	currentPath?: string
}

const personalLinks = [
	{ href: '/me', label: 'Home', icon: Home },
	{ href: '/me/history', label: 'History', icon: History },
]

const adminLinks = [
	{ href: '/admin', label: 'Dashboard', icon: BarChart3 },
	{ href: '/admin/sessions', label: 'Sessions', icon: Monitor },
	{ href: '/admin/tools', label: 'Tools', icon: Settings },
	{ href: '/admin/schools', label: 'Schools', icon: GraduationCap },
	{ href: '/admin/categories', label: 'Categories', icon: Tag },
]

export function AppNav({ schools, isLoggedIn, isAdmin, userName, userEmail, currentPath }: AppNavProps) {
	const path = currentPath ?? (typeof window !== 'undefined' ? window.location.pathname : '')
	const { theme, setTheme } = useTheme()

	const currentSchoolSlug = path.startsWith('/school/') ? path.split('/')[2] : null
	const [openSlugs, setOpenSlugs] = useState<Set<string>>(
		() => new Set<string>(currentSchoolSlug ? [currentSchoolSlug] : [])
	)

	useEffect(() => {
		const stored: string[] = JSON.parse(localStorage.getItem('sidebar-schools') ?? '[]')
		setOpenSlugs((prev) => {
			const next = new Set<string>([...stored, ...prev])
			return next
		})
	}, [])

	const toggleSchool = (slug: string) => {
		setOpenSlugs((prev) => {
			const next = new Set(prev)
			if (next.has(slug)) next.delete(slug)
			else next.add(slug)
			localStorage.setItem('sidebar-schools', JSON.stringify([...next]))
			return next
		})
	}

	const handleSignOut = async () => {
		await fetch('/api/auth/sign-out', {
			method: 'POST',
			credentials: 'include',
			headers: { 'content-type': 'application/json' },
			body: '{}',
		})
		window.location.href = '/login'
	}

	return (
		<Sidebar>
			<SidebarHeader className='px-4 py-4'>
				<span className='text-sm font-semibold text-muted-foreground tracking-wide uppercase'>Therapy</span>
			</SidebarHeader>
			<SidebarContent>
				{isLoggedIn && (
					<SidebarGroup>
						<SidebarGroupLabel>{userName ? `Hi, ${userName}` : "You"}</SidebarGroupLabel>
						<SidebarGroupContent>
							<SidebarMenu>
								{personalLinks.map(({ href, label, icon: Icon }) => (
									<SidebarMenuItem key={href}>
										<SidebarMenuButton render={<a href={href} />} isActive={path === href}>
											<Icon />
											<span>{label}</span>
										</SidebarMenuButton>
									</SidebarMenuItem>
								))}
							</SidebarMenu>
						</SidebarGroupContent>
					</SidebarGroup>
				)}

				<SidebarGroup>
					<SidebarGroupLabel>Schools</SidebarGroupLabel>
					<SidebarGroupContent>
						<SidebarMenu>
							{schools.map((school) => {
								const isOpen = openSlugs.has(school.slug)
								const visibleTools = school.tools.slice(0, 4)
								const hasMore = school.tools.length > 4
								const schoolPath = `/school/${school.slug}`

								return (
									<SidebarMenuItem key={school.slug}>
										<SidebarMenuButton
											onClick={() => toggleSchool(school.slug)}
											isActive={path === schoolPath}
											className="h-auto whitespace-normal py-2 items-start [&>span:last-child]:whitespace-normal [&>span:last-child]:overflow-visible"
										>
											<GraduationCap className="mt-0.5 shrink-0" />
											<span>{school.name}</span>
											<ChevronDown
												className={`ml-auto size-4 shrink-0 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}
											/>
										</SidebarMenuButton>
										{isOpen && (
											<SidebarMenuSub>
												{visibleTools.map((tool) => {
													const toolPath = `/school/${school.slug}/tool/${tool.id}`
													return (
														<SidebarMenuSubItem key={tool.id}>
															<SidebarMenuSubButton
																render={<a href={toolPath} />}
																isActive={path === toolPath}
																className="h-auto py-1 [&>span:last-child]:whitespace-normal [&>span:last-child]:overflow-visible"
															>
																{tool.name}
															</SidebarMenuSubButton>
														</SidebarMenuSubItem>
													)
												})}
												{hasMore && (
													<SidebarMenuSubItem>
														<SidebarMenuSubButton render={<a href={schoolPath} />} className="h-auto py-1">
															View all {school.tools.length} tools
														</SidebarMenuSubButton>
													</SidebarMenuSubItem>
												)}
											</SidebarMenuSub>
										)}
									</SidebarMenuItem>
								)
							})}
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
										<SidebarMenuButton render={<a href={href} />} isActive={path === href}>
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
					<SidebarMenuButton render={<a href='/info/privacy' />}>
						<Shield />
						<span>Privacy</span>
					</SidebarMenuButton>
					{isLoggedIn ? (
						<SidebarMenuItem>
							<DropdownMenu>
								<DropdownMenuTrigger className='flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-sidebar-accent hover:text-sidebar-accent-foreground'>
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
					) : (
						<SidebarMenuItem>
							<SidebarMenuButton render={<a href='/login' />}>
								<LogIn />
								<span>Log in</span>
							</SidebarMenuButton>
						</SidebarMenuItem>
					)}
				</SidebarMenu>
			</SidebarFooter>
		</Sidebar>
	)
}
