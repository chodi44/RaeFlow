import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowLeft, Mail, Lock, KeyRound, User, Sparkles, Disc3 } from 'lucide-react';
import { authClient } from '../auth/authClient';

export default function AuthPage({ mode, onSwitchMode, onBack, onAuthSuccess }) {
  const [loginMethod, setLoginMethod] = useState('otp'); // 'otp' | 'password'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  const handleSendOtp = async (e) => {
    e.preventDefault();
    setError('');
    setInfo('');
    if (!email.trim()) return setError('Please enter your email.');
    setLoading(true);
    try {
      const res = await authClient.emailOtp.sendVerificationOtp({
        email: email.trim(),
        type: 'sign-in',
      });
      if (res?.error) {
        setError(res.error.message || 'Could not send OTP.');
      } else {
        setOtpSent(true);
        setInfo(`6-digit OTP sent to ${email.trim()}. Check your inbox (and spam folder).`);
      }
    } catch (err) {
      setError(err?.message || 'Failed to send OTP.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    setError('');
    if (!otp.trim()) return setError('Enter the 6-digit OTP from your email.');
    setLoading(true);
    try {
      const res = await authClient.signIn.emailOtp({
        email: email.trim(),
        otp: otp.trim(),
      });
      if (res?.error) {
        setError(res.error.message || 'Invalid or expired OTP.');
      } else {
        await onAuthSuccess();
        onBack();
      }
    } catch (err) {
      setError(err?.message || 'OTP verification failed.');
    } finally {
      setLoading(false);
    }
  };

  const handlePasswordLogin = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await authClient.signIn.email({
        email: email.trim(),
        password,
      });
      if (res?.error) {
        setError(res.error.message || 'Invalid email or password.');
      } else {
        await onAuthSuccess();
        onBack();
      }
    } catch (err) {
      setError(err?.message || 'Sign in failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleSignUp = async (e) => {
    e.preventDefault();
    setError('');
    if (password.length < 8) return setError('Password must be at least 8 characters.');
    setLoading(true);
    try {
      const res = await authClient.signUp.email({
        email: email.trim(),
        password,
        name: name.trim() || 'RaeFlow Listener',
      });
      if (res?.error) {
        setError(res.error.message || 'Could not create account.');
      } else {
        await onAuthSuccess();
        onBack();
      }
    } catch (err) {
      setError(err?.message || 'Sign up failed.');
    } finally {
      setLoading(false);
    }
  };

  const inputStyle = {
    width: '100%',
    background: 'rgba(255,255,255,0.08)',
    border: '1px solid rgba(255,255,255,0.16)',
    borderRadius: 12,
    padding: '11px 14px 11px 38px',
    color: '#fff',
    fontSize: 14,
    outline: 'none',
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      style={{
        minHeight: '100%',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '20px 12px 36px',
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: 420,
          background: 'rgba(20, 17, 34, 0.85)',
          backdropFilter: 'blur(24px)',
          border: '1px solid rgba(255,255,255,0.15)',
          borderRadius: 24,
          padding: 26,
          boxShadow: '0 24px 60px rgba(0,0,0,0.55)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 18 }}>
          <button className="btn-secondary" style={{ padding: '6px 12px', fontSize: 12 }} onClick={onBack}>
            <ArrowLeft size={14} /> Back
          </button>
          <div className="brand-logo" style={{ fontSize: 17 }}>
            <div className="brand-icon" style={{ width: 28, height: 28, borderRadius: 8 }}>
              <Disc3 size={15} />
            </div>
            <span>RaeFlow</span>
          </div>
        </div>

        <div style={{ textAlign: 'center', marginBottom: 20 }}>
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '4px 12px',
              borderRadius: 999,
              background: 'rgba(236,72,153,0.16)',
              border: '1px solid rgba(236,72,153,0.35)',
              color: '#f9a8d4',
              fontSize: 11.5,
              fontWeight: 700,
              marginBottom: 10,
            }}
          >
            <Sparkles size={12} /> {mode === 'login' ? 'WELCOME BACK' : 'JOIN RAEFLOW'}
          </div>
          <h2 style={{ margin: '0 0 6px', fontSize: 24, fontWeight: 800 }}>
            {mode === 'login' ? 'Log In to RaeFlow' : 'Create Your Account'}
          </h2>
          <p style={{ margin: 0, fontSize: 13, color: 'rgba(255,255,255,0.62)' }}>
            {mode === 'login'
              ? 'Sync your playlists, likes, and live playback across all your devices.'
              : 'Sign up once to save your playlists, likes, and Hi-Fi settings in the cloud.'}
          </p>
        </div>

        {error && (
          <div style={{ padding: '10px 12px', borderRadius: 12, background: 'rgba(239,68,68,0.18)', color: '#fca5a5', fontSize: 12.5, marginBottom: 14 }}>
            {error}
          </div>
        )}
        {info && (
          <div style={{ padding: '10px 12px', borderRadius: 12, background: 'rgba(52,211,153,0.16)', color: '#6ee7b7', fontSize: 12.5, marginBottom: 14 }}>
            {info}
          </div>
        )}

        {mode === 'login' ? (
          <>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 16 }}>
              <button
                type="button"
                className={`filter-pill ${loginMethod === 'otp' ? 'active' : ''}`}
                style={{ padding: '8px 10px', fontSize: 12.5 }}
                onClick={() => {
                  setLoginMethod('otp');
                  setError('');
                  setInfo('');
                }}
              >
                Email OTP
              </button>
              <button
                type="button"
                className={`filter-pill ${loginMethod === 'password' ? 'active' : ''}`}
                style={{ padding: '8px 10px', fontSize: 12.5 }}
                onClick={() => {
                  setLoginMethod('password');
                  setError('');
                  setInfo('');
                }}
              >
                Password
              </button>
            </div>

            {loginMethod === 'otp' ? (
              <form onSubmit={otpSent ? handleVerifyOtp : handleSendOtp} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div style={{ position: 'relative' }}>
                  <Mail size={16} color="rgba(255,255,255,0.5)" style={{ position: 'absolute', left: 12, top: 13 }} />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Enter your email"
                    style={inputStyle}
                  />
                </div>
                {otpSent && (
                  <div style={{ position: 'relative' }}>
                    <KeyRound size={16} color="rgba(255,255,255,0.5)" style={{ position: 'absolute', left: 12, top: 13 }} />
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={8}
                      value={otp}
                      onChange={(e) => setOtp(e.target.value)}
                      placeholder="Enter 6-digit OTP"
                      style={inputStyle}
                    />
                  </div>
                )}
                <button type="submit" className="btn-primary" style={{ justifyContent: 'center', marginTop: 4 }} disabled={loading}>
                  {loading ? 'Please wait...' : otpSent ? 'Verify OTP & Log In' : 'Send Email OTP'}
                </button>
                {otpSent && (
                  <button
                    type="button"
                    className="btn-secondary"
                    style={{ justifyContent: 'center', fontSize: 12 }}
                    onClick={handleSendOtp}
                    disabled={loading}
                  >
                    Resend OTP
                  </button>
                )}
              </form>
            ) : (
              <form onSubmit={handlePasswordLogin} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div style={{ position: 'relative' }}>
                  <Mail size={16} color="rgba(255,255,255,0.5)" style={{ position: 'absolute', left: 12, top: 13 }} />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Email address"
                    style={inputStyle}
                  />
                </div>
                <div style={{ position: 'relative' }}>
                  <Lock size={16} color="rgba(255,255,255,0.5)" style={{ position: 'absolute', left: 12, top: 13 }} />
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Password"
                    style={inputStyle}
                  />
                </div>
                <button type="submit" className="btn-primary" style={{ justifyContent: 'center', marginTop: 4 }} disabled={loading}>
                  {loading ? 'Logging in...' : 'Log In'}
                </button>
              </form>
            )}

            <div style={{ marginTop: 18, textAlign: 'center', fontSize: 13, color: 'rgba(255,255,255,0.65)' }}>
              Don&apos;t have an account?{' '}
              <button
                type="button"
                onClick={() => {
                  setError('');
                  setInfo('');
                  onSwitchMode('signup');
                }}
                style={{ background: 'none', border: 'none', color: '#f472b6', fontWeight: 700, cursor: 'pointer', padding: 0 }}
              >
                Sign Up
              </button>
            </div>
          </>
        ) : (
          <>
            <form onSubmit={handleSignUp} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ position: 'relative' }}>
                <User size={16} color="rgba(255,255,255,0.5)" style={{ position: 'absolute', left: 12, top: 13 }} />
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your display name"
                  style={inputStyle}
                />
              </div>
              <div style={{ position: 'relative' }}>
                <Mail size={16} color="rgba(255,255,255,0.5)" style={{ position: 'absolute', left: 12, top: 13 }} />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Email address"
                  style={inputStyle}
                />
              </div>
              <div style={{ position: 'relative' }}>
                <Lock size={16} color="rgba(255,255,255,0.5)" style={{ position: 'absolute', left: 12, top: 13 }} />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Password (8+ characters)"
                  style={inputStyle}
                />
              </div>
              <button type="submit" className="btn-primary" style={{ justifyContent: 'center', marginTop: 4 }} disabled={loading}>
                {loading ? 'Creating account...' : 'Create Account'}
              </button>
            </form>

            <div style={{ marginTop: 18, textAlign: 'center', fontSize: 13, color: 'rgba(255,255,255,0.65)' }}>
              Already have an account?{' '}
              <button
                type="button"
                onClick={() => {
                  setError('');
                  setInfo('');
                  onSwitchMode('login');
                }}
                style={{ background: 'none', border: 'none', color: '#f472b6', fontWeight: 700, cursor: 'pointer', padding: 0 }}
              >
                Log In
              </button>
            </div>
          </>
        )}
      </div>
    </motion.div>
  );
}
