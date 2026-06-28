import { BarChart3, Settings, Activity } from 'lucide-react'

export function AdminNav() {
  const getCurrentPage = () => {
    if (typeof window !== 'undefined') {
      return window.location.pathname
    }
    return '/admin/dashboard'
  }

  const currentPage = getCurrentPage()

  const links = [
    { href: '/admin/dashboard', label: 'Dashboard', icon: BarChart3 },
    { href: '/admin/tools', label: 'Tools', icon: Settings },
    { href: '/admin/analytics', label: 'Analytics', icon: Activity },
  ]

  return (
    <nav className='w-64 bg-white border-r border-slate-200 p-6'>
      <div className='mb-8'>
        <h2 className='text-lg font-bold text-slate-900'>Therapy Admin</h2>
      </div>
      <ul className='space-y-2'>
        {links.map((link) => {
          const Icon = link.icon
          const isActive = currentPage === link.href
          return (
            <li key={link.href}>
              <a
                href={link.href}
                className={`flex items-center gap-3 px-4 py-2 rounded-md transition-colors ${
                  isActive ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Icon className='h-5 w-5' />
                <span>{link.label}</span>
              </a>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
