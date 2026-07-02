import { useTransition, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { authClient } from '@/lib/auth-client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form'

const schema = z.object({
  email: z.string().email('Enter a valid email address'),
})

type FormValues = z.infer<typeof schema>

export function LoginForm() {
  const [isPending, startTransition] = useTransition()
  const [sent, setSent] = useState(false)

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { email: '' },
  })

  const onSubmit = (data: FormValues) => {
    startTransition(async () => {
      try {
        const { error } = await authClient.signIn.magicLink({
          email: data.email,
          callbackURL: `${import.meta.env.PUBLIC_BASE_WEB_URL}/me`,
        })
        if (error) {
          form.setError('root', { message: error.message ?? 'Failed to send link' })
        } else {
          setSent(true)
        }
      } catch (e) {
        form.setError('root', { message: e instanceof Error ? e.message : 'Something went wrong' })
      }
    })
  }

  return (
    <div className='flex items-center justify-center min-h-screen bg-slate-50'>
      <Card className='w-full max-w-md'>
        <CardHeader>
          <CardTitle>Sign in</CardTitle>
          <CardDescription>
            {sent ? 'Check your inbox' : 'Enter your email to receive a sign-in link'}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {sent ? (
            <div className='text-sm text-slate-600 space-y-3'>
              <p>
                We sent a magic link to <strong>{form.getValues('email')}</strong>. Click it to sign in — it
                expires in 1 hour.
              </p>
              <button
                className='text-slate-900 underline underline-offset-4 text-sm'
                onClick={() => setSent(false)}
              >
                Use a different email
              </button>
            </div>
          ) : (
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className='space-y-4'>
                {form.formState.errors.root && (
                  <div className='bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded text-sm'>
                    {form.formState.errors.root.message}
                  </div>
                )}

                <FormField
                  control={form.control}
                  name='email'
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Email</FormLabel>
                      <FormControl>
                        <Input type='email' placeholder='you@example.com' disabled={isPending} {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <Button type='submit' className='w-full' disabled={isPending}>
                  {isPending ? 'Sending…' : 'Send magic link'}
                </Button>
              </form>
            </Form>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
