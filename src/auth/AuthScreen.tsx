import { useState, type FormEvent } from 'react'
import { Activity, ArrowLeft, ArrowRight, Check, Eye, EyeOff, Fingerprint, LockKeyhole, Mail, Shield, ShieldCheck, Sparkles } from 'lucide-react'
import { requireInsForge } from '../services/insforge'
import './AuthScreen.css'

type AuthView = 'login' | 'signup' | 'forgot' | 'verify-signup' | 'reset-password'
const currentYear = new Date().getFullYear()

export function AuthScreen({ onAuthenticated, initialError = '' }: { onAuthenticated: () => Promise<void>; initialError?: string }) {
  const [view, setView] = useState<AuthView>(() => new URLSearchParams(window.location.search).get('insforge_status') === 'ready' ? 'reset-password' : 'login')
  const [email, setEmail] = useState(() => new URLSearchParams(window.location.search).get('email') ?? '')
  const [name, setName] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [code, setCode] = useState(() => {
    const params = new URLSearchParams(window.location.search)
    return params.get('insforge_status') === 'ready' ? params.get('token') ?? '' : ''
  })
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState(initialError)

  const switchView = (next: AuthView) => {
    setView(next)
    setMessage('')
    setError('')
    setCode('')
  }

  const run = async (event: FormEvent<HTMLFormElement>, action: () => Promise<void>) => {
    event.preventDefault()
    if (loading) return
    setError('')
    setMessage('')
    setLoading(true)
    try {
      await action()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Something went wrong. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  const validatePassword = () => {
    if (password.length < 6) throw new Error('Password must be at least 6 characters.')
    if (password !== confirmPassword) throw new Error('Passwords do not match.')
  }

  const client = requireInsForge()
  const login = (event: FormEvent<HTMLFormElement>) => run(event, async () => {
    const { error: loginError } = await client.auth.signInWithPassword({ email: email.trim(), password })
    if (loginError) throw new Error(loginError.statusCode === 403 ? 'Verify your email before signing in.' : loginError.message)
    await onAuthenticated()
  })

  const loginWithGoogle = async () => {
    if (loading) return
    setError('')
    setMessage('')
    setLoading(true)
    try {
      const { error: oauthError } = await client.auth.signInWithOAuth('google', {
        redirectTo: window.location.origin,
        additionalParams: { prompt: 'select_account' },
      })
      if (oauthError) throw new Error(oauthError.message)
      setLoading(false)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not start Google sign-in.')
      setLoading(false)
    }
  }

  const signup = (event: FormEvent<HTMLFormElement>) => run(event, async () => {
    if (name.trim().length < 2) throw new Error('Enter your full name.')
    validatePassword()
    const { data, error: signupError } = await client.auth.signUp({
      email: email.trim(),
      password,
      name: name.trim(),
    })
    if (signupError) throw new Error(signupError.message)
    if (data?.requireEmailVerification) {
      setView('verify-signup')
      setMessage(`We sent a verification code to ${email.trim()}.`)
      return
    }
    if (data?.accessToken) {
      await onAuthenticated()
      return
    }
    throw new Error('The account was created, but no session was returned. Try signing in.')
  })

  const verifySignup = (event: FormEvent<HTMLFormElement>) => run(event, async () => {
    const { error: verifyError } = await client.auth.verifyEmail({ email: email.trim(), otp: code.trim() })
    if (verifyError) throw new Error(verifyError.message)
    await onAuthenticated()
  })

  const requestReset = (event: FormEvent<HTMLFormElement>) => run(event, async () => {
    const { error: resetError } = await client.auth.sendResetPasswordEmail({ email: email.trim() })
    if (resetError) throw new Error(resetError.message)
    setView('reset-password')
    setMessage(`If an account exists for ${email.trim()}, a password reset code has been sent.`)
  })

  const completeReset = (event: FormEvent<HTMLFormElement>) => run(event, async () => {
    validatePassword()
    const { data, error: exchangeError } = await client.auth.exchangeResetPasswordToken({ email: email.trim(), code: code.trim() })
    if (exchangeError) throw new Error(exchangeError.message)
    if (!data?.token) throw new Error('The reset code could not be verified.')
    const { error: updateError } = await client.auth.resetPassword({ newPassword: password, otp: data.token })
    if (updateError) throw new Error(updateError.message)
    setPassword('')
    setConfirmPassword('')
    setCode('')
    setView('login')
    setMessage('Your password has been updated. Sign in with your new password.')
    window.history.replaceState({}, '', window.location.pathname)
  })

  const title = view === 'signup' ? 'Create your account'
    : view === 'forgot' ? 'Reset your password'
      : view === 'reset-password' ? 'Choose a new password'
        : view === 'verify-signup' ? 'Verify your email'
          : 'Welcome back'
  const subtitle = view === 'signup' ? 'Start protecting your transactions today.'
    : view === 'forgot' ? 'We’ll email you a one-time reset code.'
      : view === 'reset-password' ? 'Enter the code from your email and set a new password.'
        : view === 'verify-signup' ? 'Enter the 6-digit code we sent to your inbox.'
          : 'Sign in to your secure fraud monitoring workspace.'

  return <main className="auth-page">
    <div className="auth-backdrop auth-backdrop-one" /><div className="auth-backdrop auth-backdrop-two" />
    <header className="auth-topbar">
      <a className="auth-brand" href="/" aria-label="FraudShield home"><span className="auth-brand-mark"><Shield size={19} strokeWidth={2.2} /><i /></span><span className="auth-brand-name">fraud<span>shield</span></span><span className="auth-brand-ai">AI</span></a>
      <div className="auth-topbar-note"><span className="auth-online-dot" /> Secure workspace access</div>
    </header>
    <div className="auth-layout">
      <section className="auth-story">
        <div className="auth-eyebrow"><span className="auth-eyebrow-icon"><Activity size={13} /></span> INTELLIGENT TRANSACTION SECURITY</div>
        <h1>See risk clearly.<br /><span>Move with confidence.</span></h1>
        <p className="auth-story-intro">A clearer view of transaction activity starts here. Sign in to review explainable risk signals in one focused workspace.</p>
        <div className="auth-visual" aria-hidden="true">
          <div className="auth-visual-grid" />
          <svg className="auth-network-lines" viewBox="0 0 540 260" fill="none">
            <path d="M37 178 142 122l89 49 109-93 158 54M142 122l37-79 123 31 38 4M231 171l71-97 38 4 51 115 107-61M179 43l52 128 160 32 51-115" />
            <path className="auth-network-line-bright" d="m37 178 105-56 89 49 109-93 158 54" />
            <circle cx="37" cy="178" r="4" /><circle cx="142" cy="122" r="5" /><circle cx="179" cy="43" r="3" /><circle cx="231" cy="171" r="5" /><circle cx="302" cy="74" r="4" /><circle cx="340" cy="78" r="5" /><circle cx="391" cy="193" r="4" /><circle cx="498" cy="132" r="5" />
          </svg>
          <div className="auth-orbit auth-orbit-one" /><div className="auth-orbit auth-orbit-two" />
          <div className="auth-visual-core"><div className="auth-core-glow" /><div className="auth-core-shield"><ShieldCheck size={25} /></div><span>RISK INTELLIGENCE</span></div>
          <div className="auth-visual-label auth-label-top"><span><i /> Signals connected</span><strong>Private by design</strong></div>
          <div className="auth-visual-label auth-label-bottom"><span className="auth-label-icon"><Fingerprint size={15} /></span><div><strong>Every signal explained</strong><small>Clarity at every step</small></div><Check size={14} /></div>
        </div>
        <div className="auth-story-points">
          <div><div><Fingerprint size={16} /></div><span><strong>Explainable by design</strong><small>Understand the signals behind each demo assessment</small></span></div>
          <div><div><LockKeyhole size={16} /></div><span><strong>Your workspace, your data</strong><small>Private records scoped to your account</small></span></div>
        </div>
        <div className="auth-story-footer"><Sparkles size={14} /> Risk insights, built for clarity</div>
      </section>
      <section className="auth-card">
        <div className="auth-card-mark"><div><Shield size={17} /></div><span>YOUR SECURE WORKSPACE</span><span className="auth-card-lock"><LockKeyhole size={13} /> Encrypted sign-in</span></div>
        <h2>{title}</h2><p className="auth-subtitle">{subtitle}</p>
        {message && <div className="auth-message"><Mail size={15} />{message}</div>}
        {error && <div className="auth-error" role="alert">{error}</div>}
        {view === 'login' && <form className="auth-form" onSubmit={login}>
          <label className="field"><span>Email address</span><div className="auth-input"><Mail size={16} /><input type="email" required autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="name@company.com" /></div></label>
          <label className="field"><span>Password</span><div className="auth-input"><LockKeyhole size={16} /><input type={showPassword ? 'text' : 'password'} required autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Enter your password" /><button type="button" className="password-visibility" aria-label={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword(!showPassword)}>{showPassword ? <EyeOff size={16} /> : <Eye size={16} />}</button></div></label>
          <div className="auth-form-meta"><span><LockKeyhole size={12} /> Your credentials stay private</span><button type="button" className="auth-forgot-link" onClick={() => switchView('forgot')}>Forgot password?</button></div>
          <button className="button button-primary auth-submit" disabled={loading}>{loading ? <><span className="button-spinner" /> Signing in securely…</> : <>Sign in to FraudShield <ArrowRight size={16} /></>}</button>
        </form>}
        {view === 'login' && <>
          <div className="auth-provider-divider"><span /> <small>OR CONTINUE WITH</small> <span /></div>
          <button type="button" className="auth-google-button" onClick={() => void loginWithGoogle()} disabled={loading}>
            {loading ? <span className="button-spinner" /> : <svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5Z" /><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94a11.05 11.05 0 0 1-4.8 7.24l7.73 5.99c4.51-4.16 7.11-10.29 7.11-17.7Z" /><path fill="#FBBC05" d="M10.53 28.59a14.4 14.4 0 0 1 0-9.18l-7.98-6.19a24 24 0 0 0 0 21.56l7.98-6.19Z" /><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.9-5.75l-7.73-5.99c-2.15 1.45-4.9 2.3-8.17 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48Z" /></svg>}
            <span>{loading ? 'Connecting to Google…' : 'Continue with Google'}</span>
          </button>
          <button type="button" className="auth-passkey-button" disabled aria-describedby="passkey-support-note" title="Passkey sign-in is not enabled for this workspace">
            <Fingerprint size={16} /><span>Sign in with fingerprint</span><span className="passkey-coming-soon">Not enabled</span>
          </button>
          <p className="auth-passkey-note" id="passkey-support-note">Device fingerprint sign-in requires passkey support, which is not enabled for this workspace yet.</p>
        </>}
        {view === 'signup' && <form className="auth-form" onSubmit={signup}>
          <label className="field"><span>Full name</span><div className="auth-input"><Fingerprint size={15} /><input required autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} placeholder="Your full name" /></div></label>
          <label className="field"><span>Email address</span><div className="auth-input"><Mail size={15} /><input type="email" required autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@company.com" /></div></label>
          <label className="field"><span>Password</span><div className="auth-input"><LockKeyhole size={15} /><input type={showPassword ? 'text' : 'password'} required minLength={6} autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="At least 6 characters" /><button type="button" className="password-visibility" aria-label={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword(!showPassword)}>{showPassword ? <EyeOff size={15} /> : <Eye size={15} />}</button></div></label>
          <label className="field"><span>Confirm password</span><div className="auth-input"><LockKeyhole size={15} /><input type="password" required minLength={6} autoComplete="new-password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} placeholder="Re-enter your password" /></div></label>
          <button className="button button-primary auth-submit" disabled={loading}>{loading ? <span className="button-spinner" /> : <>Create account <ArrowRight size={15} /></>}</button>
        </form>}
        {view === 'forgot' && <form className="auth-form" onSubmit={requestReset}>
          <label className="field"><span>Email address</span><div className="auth-input"><Mail size={15} /><input type="email" required autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@company.com" /></div></label>
          <button className="button button-primary auth-submit" disabled={loading}>{loading ? <span className="button-spinner" /> : <>Send reset code <ArrowRight size={15} /></>}</button>
        </form>}
        {(view === 'verify-signup' || view === 'reset-password') && <form className="auth-form" onSubmit={view === 'verify-signup' ? verifySignup : completeReset}>
          <label className="field"><span>Email address</span><div className="auth-input"><Mail size={15} /><input type="email" required autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@company.com" /></div></label>
          <label className="field"><span>{view === 'verify-signup' ? 'Verification code' : 'Password reset code'}</span><input className="auth-code-input" inputMode="numeric" autoComplete="one-time-code" minLength={6} maxLength={6} required value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, ''))} placeholder="000000" /></label>
          {view === 'reset-password' && <>
            <label className="field"><span>New password</span><div className="auth-input"><LockKeyhole size={15} /><input type={showPassword ? 'text' : 'password'} required minLength={6} autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="At least 6 characters" /><button type="button" className="password-visibility" aria-label={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword(!showPassword)}>{showPassword ? <EyeOff size={15} /> : <Eye size={15} />}</button></div></label>
            <label className="field"><span>Confirm new password</span><div className="auth-input"><LockKeyhole size={15} /><input type="password" required minLength={6} autoComplete="new-password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} placeholder="Re-enter your password" /></div></label>
          </>}
          <button className="button button-primary auth-submit" disabled={loading}>{loading ? <span className="button-spinner" /> : <>{view === 'verify-signup' ? 'Verify email' : 'Update password'} <ArrowRight size={15} /></>}</button>
        </form>}
        <div className="auth-bottom">{view === 'login' ? <>New to FraudShield? <button onClick={() => switchView('signup')}>Create an account <ArrowRight size={13} /></button></> : view === 'signup' ? <>Already have an account? <button onClick={() => switchView('login')}>Sign in</button></> : <button className="auth-back-button" onClick={() => switchView('login')}><ArrowLeft size={13} /> Back to sign in</button>}</div>
        <div className="auth-card-foot"><LockKeyhole size={13} /><span>Protected with secure InsForge authentication.</span></div>
      </section>
    </div>
    <footer className="auth-footer"><span>© {currentYear} FraudShield AI</span><span><i /> Secure account access</span><span>Demo predictions are not verified findings</span></footer>
  </main>
}

export function BackendSetupScreen() {
  return <main className="auth-page setup-page"><div className="auth-backdrop auth-backdrop-one" /><header className="auth-brand"><span className="auth-brand-mark"><Shield size={19} /><i /></span><span className="auth-brand-name">fraud<span>shield</span></span><span className="auth-brand-ai">AI</span></header><section className="auth-card setup-card"><div className="auth-card-mark"><div><LockKeyhole size={17} /></div><span>BACKEND SETUP</span></div><h2>Connect your workspace</h2><p className="auth-subtitle">Add your InsForge project URL and public anon key to the local environment to enable authentication and persistence.</p><pre>VITE_INSFORGE_URL=your-project-url<br />VITE_INSFORGE_ANON_KEY=your-public-anon-key</pre><p className="setup-help">Never put a service-role or project API key in frontend environment variables.</p></section><footer className="auth-footer"><span>© {currentYear} FraudShield AI</span><span><i /> Secure setup</span></footer></main>
}
