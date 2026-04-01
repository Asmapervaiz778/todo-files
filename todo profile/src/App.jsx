import { useEffect, useState } from 'react'
import './App.css'
import { isSupabaseConfigured, supabase } from './supabaseClient'
import useProfile from './useProfile'
import TodoList from './TodoList'

const initialSignupForm = {
  fullName: '',
  email: '',
  password: '',
}

const initialResetForm = {
  email: '',
  newPassword: '',
  confirmPassword: '',
}

const EMAIL_COOLDOWN_STORAGE_KEY = 'todo-profile-email-cooldown-until'
const DEFAULT_EMAIL_COOLDOWN_SECONDS = 60

const getStoredCooldownUntil = () => {
  if (typeof window === 'undefined') {
    return 0
  }

  const savedValue = Number(window.localStorage.getItem(EMAIL_COOLDOWN_STORAGE_KEY) || 0)
  return Number.isFinite(savedValue) ? savedValue : 0
}

const getRemainingCooldownSeconds = (cooldownUntil) =>
  Math.max(0, Math.ceil((cooldownUntil - Date.now()) / 1000))

const isEmailRateLimitError = (message = '') =>
  /rate limit|security purposes|too many requests|email.*exceed/i.test(message)

const getRateLimitWaitSeconds = (message = '') => {
  const match = message.match(/(\d+)\s*seconds?/i)
  return match ? Number(match[1]) : DEFAULT_EMAIL_COOLDOWN_SECONDS
}

function App() {
  const [view, setView] = useState('signup')
  const [formData, setFormData] = useState(initialSignupForm)
  const [resetData, setResetData] = useState(initialResetForm)
  const [loading, setLoading] = useState(false)
  const [status, setStatus] = useState({ type: '', message: '' })
  const [session, setSession] = useState(null)
  const [emailCooldownUntil, setEmailCooldownUntil] = useState(() => getStoredCooldownUntil())
  const [cooldownSeconds, setCooldownSeconds] = useState(() =>
    getRemainingCooldownSeconds(getStoredCooldownUntil()),
  )
  const profile = useProfile(session)

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const hashParams = new URLSearchParams(window.location.hash.replace('#', ''))

      if (hashParams.get('type') === 'recovery') {
        // Use setTimeout to avoid setState during render
        setTimeout(() => {
          setView('update-password')
          setStatus({
            type: 'success',
            message: 'Recovery link detected. Enter your new password below.',
          })
        }, 0)
      }
    }
  }, []) // Empty dependency array since this should only run once

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      return undefined
    }

    let isMounted = true

    const loadSession = async () => {
      const { data, error } = await supabase.auth.getSession()

      if (error) {
        console.error('Error getting session:', error)
        return
      }

      if (isMounted) {
        setSession(data.session ?? null)
      }
    }

    loadSession()

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!isMounted) {
        return
      }

      setSession(nextSession)

      if (event === 'PASSWORD_RECOVERY') {
        setView('update-password')
        setStatus({
          type: 'success',
          message: 'Recovery link verified. Choose a new password.',
        })
      }
    })

    return () => {
      isMounted = false
      subscription.unsubscribe()
    }
  }, [])

  useEffect(() => {
    const updateCountdown = () => {
      setCooldownSeconds(getRemainingCooldownSeconds(emailCooldownUntil))
    }

    updateCountdown()

    if (!emailCooldownUntil || emailCooldownUntil <= Date.now()) {
      if (typeof window !== 'undefined') {
        window.localStorage.removeItem(EMAIL_COOLDOWN_STORAGE_KEY)
      }
      return undefined
    }

    const timer = window.setInterval(updateCountdown, 1000)

    return () => {
      window.clearInterval(timer)
    }
  }, [emailCooldownUntil])

  const startEmailCooldown = (seconds = DEFAULT_EMAIL_COOLDOWN_SECONDS) => {
    const nextCooldownUntil = Date.now() + seconds * 1000
    setEmailCooldownUntil(nextCooldownUntil)
    setCooldownSeconds(seconds)

    if (typeof window !== 'undefined') {
      window.localStorage.setItem(EMAIL_COOLDOWN_STORAGE_KEY, String(nextCooldownUntil))
    }
  }

  const switchView = (nextView) => {
    setView(nextView)
    setStatus({ type: '', message: '' })
  }

  const handleChange = (event) => {
    const { name, value } = event.target
    setFormData((current) => ({ ...current, [name]: value }))
  }

  const handleResetChange = (event) => {
    const { name, value } = event.target
    setResetData((current) => ({ ...current, [name]: value }))
  }

  const handleSubmit = async (event) => {
    event.preventDefault()

    if (!isSupabaseConfigured || !supabase) {
      setStatus({
        type: 'error',
        message:
          'Add your Supabase URL and anon key to the project root .env.local file first.',
      })
      return
    }

    setLoading(true)
    setStatus({ type: '', message: '' })

    const { data, error } = await supabase.auth.signUp({
      email: formData.email,
      password: formData.password,
      options: {
        data: {
          full_name: formData.fullName,
        },
      },
    })

    if (error) {
      if (isEmailRateLimitError(error.message)) {
        const waitSeconds = getRateLimitWaitSeconds(error.message)
        startEmailCooldown(waitSeconds)
        setStatus({
          type: 'error',
          message: `Please wait ${waitSeconds} seconds before requesting another confirmation email.`,
        })
      } else {
        setStatus({ type: 'error', message: error.message })
      }
    } else {
      // If we have a session immediately (email confirmation disabled), use it
      if (data.session) {
        setSession(data.session)
        setStatus({
          type: 'success',
          message: 'Signup successful! Welcome to your todo list.',
        })
      } else {
        // If no immediate session (email confirmation required), try to sign in automatically
        // This works if email confirmation is disabled in Supabase settings
        const { data: signInData, error: signInError } = await supabase.auth.signInWithPassword({
          email: formData.email,
          password: formData.password,
        })

        if (signInData.session && !signInError) {
          setSession(signInData.session)
          setStatus({
            type: 'success',
            message: 'Signup successful! Welcome to your todo list.',
          })
        } else {
          // Email confirmation required - show appropriate message
          startEmailCooldown()
          setStatus({
            type: 'success',
            message: 'Signup successful. Check your email to confirm your account, then sign in.',
          })
        }
      }
      setFormData(initialSignupForm)
    }

    setLoading(false)
  }

  const handlePasswordResetRequest = async (event) => {
    event.preventDefault()

    if (!isSupabaseConfigured || !supabase) {
      setStatus({
        type: 'error',
        message:
          'Add your Supabase URL and anon key to the project root .env.local file first.',
      })
      return
    }

    if (cooldownSeconds > 0) {
      setStatus({
        type: 'error',
        message: `Please wait ${cooldownSeconds} seconds before sending another reset email.`,
      })
      return
    }

    setLoading(true)
    setStatus({ type: '', message: '' })

    const redirectTo = `${window.location.origin}${window.location.pathname}`
    const { error } = await supabase.auth.resetPasswordForEmail(resetData.email, {
      redirectTo,
    })

    if (error) {
      if (isEmailRateLimitError(error.message)) {
        const waitSeconds = getRateLimitWaitSeconds(error.message)
        startEmailCooldown(waitSeconds)
        setStatus({
          type: 'error',
          message: `Please wait ${waitSeconds} seconds before sending another reset email.`,
        })
      } else {
        setStatus({ type: 'error', message: error.message })
      }
    } else {
      startEmailCooldown()
      setStatus({
        type: 'success',
        message: 'Password reset email sent. Check your inbox for the recovery link.',
      })
      setResetData((current) => ({ ...current, email: '' }))
    }

    setLoading(false)
  }

  const handlePasswordUpdate = async (event) => {
    event.preventDefault()

    if (!isSupabaseConfigured || !supabase) {
      setStatus({
        type: 'error',
        message:
          'Add your Supabase URL and anon key to the project root .env.local file first.',
      })
      return
    }

    if (resetData.newPassword.length < 15) {
      setStatus({
        type: 'error',
        message: 'Use at least 15 characters for your new password.',
      })
      return
    }

    if (resetData.newPassword !== resetData.confirmPassword) {
      setStatus({
        type: 'error',
        message: 'The new password and confirmation do not match.',
      })
      return
    }

    setLoading(true)
    setStatus({ type: '', message: '' })

    const { error } = await supabase.auth.updateUser({
      password: resetData.newPassword,
    })

    if (error) {
      setStatus({ type: 'error', message: error.message })
    } else {
      setStatus({
        type: 'success',
        message: 'Password updated successfully. You can now sign in with your new password.',
      })
      setResetData(initialResetForm)
      setView('signup')

      if (typeof window !== 'undefined') {
        window.history.replaceState({}, document.title, window.location.pathname)
      }
    }

    setLoading(false)
  }

  const handleSignIn = async (event) => {
    event.preventDefault()

    if (!isSupabaseConfigured || !supabase) {
      setStatus({
        type: 'error',
        message:
          'Add your Supabase URL and anon key to the project root .env.local file first.',
      })
      return
    }

    setLoading(true)
    setStatus({ type: '', message: '' })

    const { data, error } = await supabase.auth.signInWithPassword({
      email: formData.email,
      password: formData.password,
    })

    if (error) {
      setStatus({ type: 'error', message: error.message })
    } else {
      setSession(data.session)
      setStatus({
        type: 'success',
        message: 'Sign in successful! Welcome back to your todo list.',
      })
      setFormData(initialSignupForm)
    }

    setLoading(false)
  }

  const handleLogout = async () => {
    if (!isSupabaseConfigured || !supabase) {
      return
    }

    setLoading(true)
    setStatus({ type: '', message: '' })

    const { error } = await supabase.auth.signOut()

    if (error) {
      setStatus({ type: 'error', message: error.message })
    } else {
      setSession(null)
      setView('signup')
      setFormData(initialSignupForm)
      setStatus({
        type: 'success',
        message: 'Logged out successfully.',
      })
    }

    setLoading(false)
  }

  const isSignupView = view === 'signup'
  const isSignInView = view === 'signin'
  const isResetView = view === 'reset-request'
  const isUpdatePasswordView = view === 'update-password'

  return (
    <main className="auth-shell">
      {session?.user ? (
        <TodoList session={session} profile={profile} onLogout={handleLogout} />
      ) : (
        <section className="auth-card">
          <span className="badge">
            {isSupabaseConfigured ? 'Supabase ready' : 'Setup needed'}
          </span>

          <div className="auth-switch" aria-label="Authentication views">
            <button
              type="button"
              className={`switch-button ${isSignupView ? 'active' : ''}`}
              onClick={() => switchView('signup')}
            >
              Sign up
            </button>
            <button
              type="button"
              className={`switch-button ${isSignInView ? 'active' : ''}`}
              onClick={() => switchView('signin')}
            >
              Sign in
            </button>
            <button
              type="button"
              className={`switch-button ${isResetView ? 'active' : ''}`}
              onClick={() => switchView('reset-request')}
            >
              Reset
            </button>
          </div>

          <h1>
            {isSignupView
              ? 'Create your account'
              : isSignInView
                ? 'Sign in to your account'
                : isUpdatePasswordView
                  ? 'Choose a new password'
                  : 'Reset your password'}
          </h1>
          <p className="subtitle">
            {isSignupView
              ? 'Sign up with your email and password using Supabase Auth.'
              : isSignInView
                ? 'Enter your email and password to access your todo list.'
                : isUpdatePasswordView
                  ? 'Your recovery link is active. Save a new password below.'
                  : 'Enter your email and Supabase will send you a recovery link.'}
          </p>

          {session?.user && isSignupView && (
            <div className="profile-panel">
              <p className="profile-label">Profile connected</p>
              <strong>
                {profile?.full_name || session.user.user_metadata?.full_name || 'New user'}
              </strong>
              <span>{profile?.email || session.user.email}</span>
            </div>
          )}

          {isSignupView ? (
            <form className="signup-form" onSubmit={handleSubmit}>
              <label className="field-label">
                <span>Full name</span>
                <input
                  type="text"
                  name="fullName"
                  placeholder="Name"
                  value={formData.fullName}
                  onChange={handleChange}
                />
              </label>

              <label className="field-label">
                <span>Email</span>
                <input
                  type="email"
                  name="email"
                  placeholder="you@example.com"
                  value={formData.email}
                  onChange={handleChange}
                  required
                />
              </label>

              <label className="field-label">
                <span>Password</span>
                <input
                  type="password"
                  name="password"
                  placeholder="At least 15 characters"
                  value={formData.password}
                  onChange={handleChange}
                  minLength={15}
                  required
                />
              </label>

              <p className="password-hint">
                {cooldownSeconds > 0
                  ? `Please wait ${cooldownSeconds} seconds before requesting another confirmation email.`
                  : 'Use 15 or more characters for your password. Use a strong password.'}
              </p>

              <button
                className="submit-button"
                type="submit"
                disabled={loading || (!session?.user && cooldownSeconds > 0)}
              >
                {loading
                  ? 'Creating account...'
                  : !session?.user && cooldownSeconds > 0
                    ? `Wait ${cooldownSeconds}s`
                    : 'Sign up'}
              </button>

              <button
                className="text-button"
                type="button"
                onClick={() => switchView('reset-request')}
              >
                Forgot your password?
              </button>
            </form>
          ) : isSignInView ? (
            <form className="signup-form" onSubmit={handleSignIn}>
              <label className="field-label">
                <span>Email</span>
                <input
                  type="email"
                  name="email"
                  placeholder="you@example.com"
                  value={formData.email}
                  onChange={handleChange}
                  required
                />
              </label>

              <label className="field-label">
                <span>Password</span>
                <input
                  type="password"
                  name="password"
                  placeholder="••••••••"
                  value={formData.password}
                  onChange={handleChange}
                  required
                />
              </label>

              <button className="submit-button" type="submit" disabled={loading}>
                {loading ? 'Signing in...' : 'Sign in'}
              </button>

              <button
                className="text-button"
                type="button"
                onClick={() => switchView('reset-request')}
              >
                Forgot your password?
              </button>
            </form>
          ) : isUpdatePasswordView ? (
            <form className="signup-form" onSubmit={handlePasswordUpdate}>
              <label className="field-label">
                <span>New password</span>
                <input
                  type="password"
                  name="newPassword"
                  placeholder="At least 15 characters"
                  value={resetData.newPassword}
                  onChange={handleResetChange}
                  minLength={15}
                  required
                />
              </label>

              <label className="field-label">
                <span>Confirm new password</span>
                <input
                  type="password"
                  name="confirmPassword"
                  placeholder="Re-enter your new password"
                  value={resetData.confirmPassword}
                  onChange={handleResetChange}
                  minLength={15}
                  required
                />
              </label>

              <p className="password-hint">
                Choose a strong password and keep it somewhere safe.
              </p>

              <button className="submit-button" type="submit" disabled={loading}>
                {loading ? 'Updating password...' : 'Update password'}
              </button>

              <button
                className="text-button"
                type="button"
                onClick={() => switchView('signup')}
              >
                Back to sign up
              </button>
            </form>
          ) : (
            <form className="signup-form" onSubmit={handlePasswordResetRequest}>
              <label className="field-label">
                <span>Email</span>
                <input
                  type="email"
                  name="email"
                  placeholder="you@example.com"
                  value={resetData.email}
                  onChange={handleResetChange}
                  required
                />
              </label>

              <p className="password-hint">
                {cooldownSeconds > 0
                  ? `Please wait ${cooldownSeconds} seconds before requesting another reset email.`
                  : 'Add this site URL to Supabase Auth redirect URLs so the recovery link can open here.'}
              </p>

              <button
                className="submit-button"
                type="submit"
                disabled={loading || cooldownSeconds > 0}
              >
                {loading
                  ? 'Sending link...'
                  : cooldownSeconds > 0
                    ? `Wait ${cooldownSeconds}s`
                    : 'Send reset link'}
              </button>

              <button
                className="text-button"
                type="button"
                onClick={() => switchView('signup')}
              >
                Back to sign up
              </button>
            </form>
          )}

          {status.message && (
            <p className={`status ${status.type}`}>{status.message}</p>
          )}
        </section>
      )}
    </main>
  )
}

export default App
