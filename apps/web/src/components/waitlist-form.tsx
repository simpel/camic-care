import { useState, useTransition } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Send } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

const schema = z.object({
  email: z.email({ error: 'Please enter a valid email address' }),
})

type Values = z.infer<typeof schema>

export function WaitlistForm() {
  const [submitted, setSubmitted] = useState(false)
  const [isPending, startTransition] = useTransition()

  const {
    register,
    handleSubmit,
    formState: { errors },
    setError,
  } = useForm<Values>({ resolver: zodResolver(schema) })

  const onSubmit = (data: Values) => {
    startTransition(async () => {
      try {
        const res = await fetch('/api/waitlist', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: data.email }),
        })
        if (!res.ok) throw new Error('Request failed')
        setSubmitted(true)
      } catch {
        setError('root', { message: 'Something went wrong. Please try again.' })
      }
    })
  }

  if (submitted) {
    return (
      <p className="text-sm text-muted-foreground mt-6">
        You're on the list. We'll be in touch.
      </p>
    )
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="mt-6 flex flex-col items-center gap-2">
      <div className="flex w-full max-w-sm gap-2">
        <Input
          type="email"
          placeholder="your@email.com"
          disabled={isPending}
          {...register('email')}
        />
        <Button type="submit" disabled={isPending}>
          <Send className="h-4 w-4" />
          {isPending ? 'Sending…' : 'Join waitlist'}
        </Button>
      </div>
      {errors.email && (
        <p className="text-sm text-destructive">{errors.email.message}</p>
      )}
      {errors.root && (
        <p className="text-sm text-destructive">{errors.root.message}</p>
      )}
    </form>
  )
}
