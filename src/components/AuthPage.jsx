import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowLeft, Mail, Lock, User, Eye, EyeOff, Disc3, KeyRound } from 'lucide-react';
import { Browser } from '@capacitor/browser';
import { App as CapApp } from '@capacitor/app';
import { authClient } from '../auth/authClient';

export default function AuthPage({ mode, onSwitchMode, onBack, onAuthSuccess, onGuestMode }) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [forgotMode, setForgotMode] = useState(false);
  const [otpSent, setOtpSent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [info, setInfo] = useState('');
  const nativeAuthPendingRef = useRef(false);

  const isNativeApp = Boolean(typeof window !== 'undefined' && window.Capacitor?.isNativePlatform?.());

  useEffect(() => {
    if (!isNativeApp) return;
    let urlListener;
    let finishListener;
    const setup = async () => {
      urlListener = await CapApp.addListener('appUrlOpen', async ({ url }) => {
        if (!url) return;
        if (url.startsWith('app.musicuniverse.raeflow://auth-cancel')) {
          nativeAuthPendingRef.current = false;
          try { await Browser.close(); } catch {}
          setLoading(false);
          setFormError('Google sign-in was cancelled.');
          return;
        }
        if (!url.startsWith('app.musicuniverse.raeflow://auth-callback')) return;
        nativeAuthPendingRef.current = false;
        try {
          await Browser.close();
        } catch {}
        setInfo('Completing Google sign-in...');
        try {
          const parsed = new URL(url);
          const token = parsed.searchParams.get('token') || '';
          const id = parsed.searchParams.get('id') || '';
          const name = parsed.searchParams.get('name') || '';
          const email = parsed.searchParams.get('email') || '';
          if (token && (id || email)) {
            localStorage.setItem(
              'raeflow_device_auth',
              JSON.stringify({ token, user: { id: id || email, name: name || email.split('@')[0], email } })
            );
            await onAuthSuccess?.();
            return;
          }
          const { data } = await authClient.getSession();
          if (data?.user) {
            await onAuthSuccess?.();
          } else {
            setFormError('Google sign-in did not return an active session. Please try again.');
          }
        } catch (err) {
          setFormError(err?.message || 'Could not complete Google sign-in.');
        } finally {
          setLoading(false);
        }
      });

      finishListener = await CapApp.addListener('browserFinished', () => {
        // Not always fired on deep link; if still pending, user cancelled the in-app sheet
        setTimeout(() => {
          if (nativeAuthPendingRef.current) {
            nativeAuthPendingRef.current = false;
            setLoading(false);
            setFormError('Google sign-in was cancelled.');
          }
        }, 400);
      });
    };
    setup();
    return () => {
      urlListener?.remove?.();
      finishListener?.remove?.();
    };
  }, [isNativeApp, onAuthSuccess]);

  const clearErrors = () => {
    setFieldErrors({});
    setFormError('');
    setInfo('');
  };

  const handleGoogleSignIn = async () => {
    clearErrors();
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setFormError('No internet connection. Please check your network and try again.');
      return;
    }
    setLoading(true);
    try {
      if (isNativeApp) {
        const googleClientId = import.meta.env.VITE_GOOGLE_WEB_CLIENT_ID || '';
        const nativePlugin = window.Capacitor?.Plugins?.NativeGoogleAuth;
        if (googleClientId && nativePlugin?.signIn) {
          try {
            setInfo('Opening Google account picker...');
            const nativeRes = await nativePlugin.signIn({ clientId: googleClientId });
            if (nativeRes?.idToken) {
              const verifyRes = await fetch('/api/auth/google-idtoken', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ idToken: nativeRes.idToken }),
              });
              const verifyData = await verifyRes.json();
              if (!verifyRes.ok || !verifyData?.deviceToken) {
                throw new Error(verifyData?.error || 'Google sign-in verification failed.');
              }
              localStorage.setItem(
                'raeflow_device_auth',
                JSON.stringify({ token: verifyData.deviceToken, user: verifyData.user })
              );
              await onAuthSuccess?.();
              setLoading(false);
              return;
            }
          } catch (nativeErr) {
            if (String(nativeErr?.code || nativeErr?.message || '').toUpperCase().includes('CANCEL')) {
              setFormError('Google sign-in was cancelled.');
              setLoading(false);
              return;
            }
            // Fall through to system-managed Chrome Custom Tab / SFSafariViewController OAuth
          }
        }
        nativeAuthPendingRef.current = true;
        setInfo('Opening Google sign-in...');
        const res = await authClient.signIn.social({
          provider: 'google',
          callbackURL: 'https://raeflow.onrender.com/api/auth/mobile-callback',
          disableRedirect: true,
        });
        const oauthUrl = res?.data?.url || res?.url || 'https://raeflow.onrender.com/api/auth/mobile-start';
        await Browser.open({
          url: oauthUrl,
          toolbarColor: '#06070f',
          presentationStyle: 'popover',
        });
        return;
      }

      const res = await authClient.signIn.social({
        provider: 'google',
        callbackURL: window.location.origin,
      });
      if (res?.error) {
        setFormError(res.error.message || 'Google sign-in is unavailable right now.');
      }
      setLoading(false);
    } catch (err) {
      nativeAuthPendingRef.current = false;
      setFormError(err?.message || 'Could not start Google sign-in.');
      setLoading(false);
    }
  };

  const handleSendForgotOtp = async (e) => {
    e.preventDefault();
    clearErrors();
    if (!email.trim() || !email.includes('@')) {
      setFieldErrors({ email: 'Enter a valid email address.' });
      return;
    }
    setLoading(true);
    try {
      const res = await authClient.emailOtp.sendVerificationOtp({
        email: email.trim(),
        type: 'forget-password',
      });
      if (res?.error) {
        setFormError(res.error.message || 'Could not send reset OTP.');
      } else {
        setOtpSent(true);
        setInfo(`6-digit reset OTP sent to ${email.trim()}. Enter the OTP and your new password below.`);
      }
    } catch (err) {
      setFormError(err?.message || 'Failed to send reset OTP.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyForgotOtp = async (e) => {
    e.preventDefault();
    clearErrors();
    const errs = {};
    if (!otp.trim()) errs.otp = 'Enter the 6-digit OTP from your email.';
    if (newPassword.length < 8) errs.newPassword = 'New password must be at least 8 characters.';
    if (Object.keys(errs).length) {
      setFieldErrors(errs);
      return;
    }
    setLoading(true);
    try {
      const res = await authClient.emailOtp.resetPassword({
        email: email.trim(),
        otp: otp.trim(),
        password: newPassword,
      });
      if (res?.error) {
        setFormError(res.error.message || 'Invalid or expired OTP.');
      } else {
        const loginRes = await authClient.signIn.email({
          email: email.trim(),
          password: newPassword,
        });
        if (loginRes?.error) {
          setInfo('Password updated! Please log in with your new password.');
          setForgotMode(false);
          setOtpSent(false);
          setOtp('');
          setNewPassword('');
        } else {
          await onAuthSuccess();
        }
      }
    } catch (err) {
      setFormError(err?.message || 'Password reset failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    clearErrors();
    const errs = {};
    if (!email.trim() || !email.includes('@')) errs.email = 'Enter a valid email address.';
    if (!password) errs.password = 'Enter your password.';
    if (Object.keys(errs).length) {
      setFieldErrors(errs);
      return;
    }
    setLoading(true);
    try {
      const res = await authClient.signIn.email({
        email: email.trim(),
        password,
      });
      if (res?.error) {
        const msg = res.error.message || 'Invalid email or password.';
        setFormError(
          msg.toLowerCase().includes('invalid')
            ? `${msg} (If you originally signed up with Google, tap Continue with Google or Forgot password?)`
            : msg
        );
      } else {
        await onAuthSuccess();
      }
    } catch (err) {
      setFormError(err?.message || 'Log in failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleSignUp = async (e) => {
    e.preventDefault();
    clearErrors();
    const errs = {};
    if (!name.trim()) errs.name = 'Please enter your name.';
    if (!email.trim() || !email.includes('@')) errs.email = 'Enter a valid email address.';
    if (password.length < 8) errs.password = 'Password must be at least 8 characters.';
    if (Object.keys(errs).length) {
      setFieldErrors(errs);
      return;
    }
    setLoading(true);
    try {
      const res = await authClient.signUp.email({
        email: email.trim(),
        password,
        name: name.trim(),
      });
      if (res?.error) {
        setFormError(res.error.message || 'Could not create account.');
      } else {
        await onAuthSuccess();
      }
    } catch (err) {
      setFormError(err?.message || 'Sign up failed.');
    } finally {
      setLoading(false);
    }
  };

  const inputStyle = {
    width: '100%',
    minHeight: 44,
    background: 'rgba(255,255,255,0.08)',
    border: '1px solid rgba(255,255,255,0.16)',
    borderRadius: 12,
    padding: '10px 40px 10px 38px',
    color: '#f5f3f8',
    fontSize: 14,
    outline: 'none',
    fontFamily: 'inherit',
  };

  const errText = (msg) =>
    msg ? <div style={{ color: '#fca5a5', fontSize: 12, marginTop: 4, paddingLeft: 4 }}>{msg}</div> : null;

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      style={{
        minHeight: '100dvh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '20px 14px 36px',
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: 420,
          background: 'rgba(16, 15, 28, 0.86)',
          backdropFilter: 'blur(24px)',
          border: '1px solid rgba(220, 180, 232, 0.22)',
          borderRadius: 24,
          padding: 26,
          boxShadow: '0 24px 60px rgba(0,0,0,0.55)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 18 }}>
          <button
            type="button"
            className="btn-secondary"
            style={{ minHeight: 40, padding: '6px 12px', fontSize: 12 }}
            onClick={onBack}
            disabled={loading}
          >
            <ArrowLeft size={14} /> Back
          </button>
          <div className="brand-logo" style={{ fontSize: 17 }}>
            <div className="brand-icon" style={{ width: 28, height: 28, borderRadius: 8 }}>
              <Disc3 size={15} />
            </div>
            <span>RaeFlow</span>
          </div>
        </div>

        <h2 style={{ margin: '0 0 6px', fontSize: 24, fontWeight: 800, textAlign: 'center' }}>
          {mode === 'signup'
            ? 'Create your account'
            : forgotMode
              ? 'Reset with Email Code'
              : 'Welcome back'}
        </h2>
        <p style={{ margin: '0 0 18px', fontSize: 13, color: '#a9a6b8', textAlign: 'center' }}>
          {mode === 'signup'
            ? 'Join RaeFlow to save your mixes, likes, and rooms.'
            : forgotMode
              ? 'Enter your email to receive a 6-digit login code.'
              : 'Log in to pick up right where you left off.'}
        </p>

        {formError && (
          <div style={{ padding: '10px 12px', borderRadius: 12, background: 'rgba(239,68,68,0.18)', color: '#fca5a5', fontSize: 12.5, marginBottom: 14, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <span>{formError}</span>
            <button
              type="button"
              onClick={handleGoogleSignIn}
              style={{
                border: '1px solid rgba(248,113,113,0.45)',
                background: 'rgba(255,255,255,0.08)',
                color: '#fff',
                borderRadius: 8,
                padding: '4px 10px',
                fontSize: 12,
                fontWeight: 600,
                cursor: 'pointer',
                flexShrink: 0,
              }}
            >
              Try Again
            </button>
          </div>
        )}
        {info && (
          <div style={{ padding: '10px 12px', borderRadius: 12, background: 'rgba(52,211,153,0.16)', color: '#6ee7b7', fontSize: 12.5, marginBottom: 14 }}>
            {info}
          </div>
        )}

        {mode === 'signup' ? (
          <form onSubmit={handleSignUp} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div>
              <div style={{ position: 'relative' }}>
                <User size={16} color="#a9a6b8" style={{ position: 'absolute', left: 12, top: 14 }} />
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Name"
                  style={inputStyle}
                  disabled={loading}
                />
              </div>
              {errText(fieldErrors.name)}
            </div>

            <div>
              <div style={{ position: 'relative' }}>
                <Mail size={16} color="#a9a6b8" style={{ position: 'absolute', left: 12, top: 14 }} />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Email"
                  style={inputStyle}
                  disabled={loading}
                />
              </div>
              {errText(fieldErrors.email)}
            </div>

            <div>
              <div style={{ position: 'relative' }}>
                <Lock size={16} color="#a9a6b8" style={{ position: 'absolute', left: 12, top: 14 }} />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Password (8+ characters)"
                  style={inputStyle}
                  disabled={loading}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  style={{
                    position: 'absolute',
                    right: 8,
                    top: 6,
                    width: 32,
                    height: 32,
                    background: 'none',
                    border: 'none',
                    color: '#a9a6b8',
                    cursor: 'pointer',
                    display: 'grid',
                    placeItems: 'center',
                  }}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
              {errText(fieldErrors.password)}
            </div>

            <button
              type="submit"
              className="btn-primary"
              disabled={loading}
              style={{
                minHeight: 44,
                justifyContent: 'center',
                marginTop: 4,
                background: 'linear-gradient(135deg, #dcb4e8 0%, #93c5fd 100%)',
                color: '#06070f',
              }}
            >
              {loading ? 'Signing up...' : 'Sign up'}
            </button>

            <button
              type="button"
              className="btn-secondary"
              disabled={loading}
              style={{ minHeight: 44, justifyContent: 'center' }}
              onClick={handleGoogleSignIn}
            >
              Continue with Google
            </button>
            {onGuestMode && (
              <button
                type="button"
                className="btn-secondary"
                disabled={loading}
                style={{ minHeight: 44, justifyContent: 'center' }}
                onClick={onGuestMode}
              >
                Continue as Guest
              </button>
            )}

            <div style={{ marginTop: 10, textAlign: 'center', fontSize: 13, color: '#a9a6b8' }}>
              Already have an account?{' '}
              <button
                type="button"
                disabled={loading}
                onClick={() => {
                  clearErrors();
                  setForgotMode(false);
                  onSwitchMode('login');
                }}
                style={{ background: 'none', border: 'none', color: '#dcb4e8', fontWeight: 700, cursor: 'pointer', padding: 0 }}
              >
                Log in
              </button>
            </div>
          </form>
        ) : forgotMode ? (
          <form onSubmit={otpSent ? handleVerifyForgotOtp : handleSendForgotOtp} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div>
              <div style={{ position: 'relative' }}>
                <Mail size={16} color="#a9a6b8" style={{ position: 'absolute', left: 12, top: 14 }} />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Email"
                  style={inputStyle}
                  disabled={loading}
                />
              </div>
              {errText(fieldErrors.email)}
            </div>

            {otpSent && (
              <>
                <div>
                  <div style={{ position: 'relative' }}>
                    <KeyRound size={16} color="#a9a6b8" style={{ position: 'absolute', left: 12, top: 14 }} />
                    <input
                      type="text"
                      inputMode="numeric"
                      value={otp}
                      onChange={(e) => setOtp(e.target.value)}
                      placeholder="6-digit OTP"
                      style={inputStyle}
                      disabled={loading}
                    />
                  </div>
                  {errText(fieldErrors.otp)}
                </div>

                <div>
                  <div style={{ position: 'relative' }}>
                    <Lock size={16} color="#a9a6b8" style={{ position: 'absolute', left: 12, top: 14 }} />
                    <input
                      type={showNewPassword ? 'text' : 'password'}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="New password (8+ characters)"
                      style={inputStyle}
                      disabled={loading}
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPassword((s) => !s)}
                      aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                      style={{
                        position: 'absolute',
                        right: 8,
                        top: 6,
                        width: 32,
                        height: 32,
                        background: 'none',
                        border: 'none',
                        color: '#a9a6b8',
                        cursor: 'pointer',
                        display: 'grid',
                        placeItems: 'center',
                      }}
                    >
                      {showNewPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                  {errText(fieldErrors.newPassword)}
                </div>
              </>
            )}

            <button
              type="submit"
              className="btn-primary"
              disabled={loading}
              style={{
                minHeight: 44,
                justifyContent: 'center',
                background: 'linear-gradient(135deg, #dcb4e8 0%, #93c5fd 100%)',
                color: '#06070f',
              }}
            >
              {loading ? 'Please wait...' : otpSent ? 'Reset password & Log in' : 'Send OTP'}
            </button>

            {otpSent && (
              <button
                type="button"
                className="btn-secondary"
                disabled={loading}
                style={{ minHeight: 44, justifyContent: 'center' }}
                onClick={handleSendForgotOtp}
              >
                Resend OTP
              </button>
            )}

            <button
              type="button"
              className="btn-secondary"
              disabled={loading}
              style={{ minHeight: 44, justifyContent: 'center' }}
              onClick={() => {
                clearErrors();
                setForgotMode(false);
                setOtpSent(false);
              }}
            >
              Back to password log in
            </button>
          </form>
        ) : (
          <form onSubmit={handleLogin} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div>
              <div style={{ position: 'relative' }}>
                <Mail size={16} color="#a9a6b8" style={{ position: 'absolute', left: 12, top: 14 }} />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Email"
                  style={inputStyle}
                  disabled={loading}
                />
              </div>
              {errText(fieldErrors.email)}
            </div>

            <div>
              <div style={{ position: 'relative' }}>
                <Lock size={16} color="#a9a6b8" style={{ position: 'absolute', left: 12, top: 14 }} />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Password"
                  style={inputStyle}
                  disabled={loading}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  style={{
                    position: 'absolute',
                    right: 8,
                    top: 6,
                    width: 32,
                    height: 32,
                    background: 'none',
                    border: 'none',
                    color: '#a9a6b8',
                    cursor: 'pointer',
                    display: 'grid',
                    placeItems: 'center',
                  }}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
              {errText(fieldErrors.password)}
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button
                type="button"
                disabled={loading}
                onClick={() => {
                  clearErrors();
                  setForgotMode(true);
                }}
                style={{ background: 'none', border: 'none', color: '#dcb4e8', fontSize: 12.5, fontWeight: 600, cursor: 'pointer', padding: 0 }}
              >
                Forgot password?
              </button>
            </div>

            <button
              type="submit"
              className="btn-primary"
              disabled={loading}
              style={{
                minHeight: 44,
                justifyContent: 'center',
                background: 'linear-gradient(135deg, #dcb4e8 0%, #93c5fd 100%)',
                color: '#06070f',
              }}
            >
              {loading ? 'Logging in...' : 'Log in'}
            </button>

            <button
              type="button"
              className="btn-secondary"
              disabled={loading}
              style={{ minHeight: 44, justifyContent: 'center' }}
              onClick={handleGoogleSignIn}
            >
              Continue with Google
            </button>
            {onGuestMode && (
              <button
                type="button"
                className="btn-secondary"
                disabled={loading}
                style={{ minHeight: 44, justifyContent: 'center' }}
                onClick={onGuestMode}
              >
                Continue as Guest
              </button>
            )}

            <div style={{ marginTop: 10, textAlign: 'center', fontSize: 13, color: '#a9a6b8' }}>
              Don&apos;t have an account?{' '}
              <button
                type="button"
                disabled={loading}
                onClick={() => {
                  clearErrors();
                  onSwitchMode('signup');
                }}
                style={{ background: 'none', border: 'none', color: '#dcb4e8', fontWeight: 700, cursor: 'pointer', padding: 0 }}
              >
                Sign up
              </button>
            </div>
          </form>
        )}
      </div>
    </motion.div>
  );
}
