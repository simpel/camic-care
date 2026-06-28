import { ReactNode, useState } from 'react'
import { LogOut, Key } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { AdminNav } from './AdminNav'
import { ChangePasswordModal } from './ChangePasswordModal'

interface DashboardLayoutProps {
  children: ReactNode
}

export function DashboardLayout({ children }: DashboardLayoutProps) {
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false)

  const handleLogout = async () => {
    await fetch('/api/admin/auth/logout', { method: 'POST' })
    window.location.href = '/admin'
  }

  return (
    <>
      <div className='flex h-screen bg-slate-50'>
        <AdminNav />
        <div className='flex-1 flex flex-col overflow-hidden'>
          <div className='bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between'>
            <h1 className='text-2xl font-bold text-slate-900'>Admin Dashboard</h1>
            <div className='flex items-center gap-2'>
              <Button
                variant='outline'
                size='sm'
                onClick={() => setIsPasswordModalOpen(true)}
                className='flex items-center gap-2'
              >
                <Key className='h-4 w-4' />
                Change Password
              </Button>
              <Button variant='outline' size='sm' onClick={handleLogout} className='flex items-center gap-2'>
                <LogOut className='h-4 w-4' />
                Logout
              </Button>
            </div>
          </div>
          <div className='flex-1 overflow-auto'>
            <div className='p-6'>{children}</div>
          </div>
        </div>
      </div>

      <ChangePasswordModal isOpen={isPasswordModalOpen} onClose={() => setIsPasswordModalOpen(false)} />
    </>
  )
}
