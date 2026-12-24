import React, { useState } from 'react';
import { X, Mail, Lock, KeyRound, User, Sparkles } from 'lucide-react';
import { authClient } from '../auth/authClient';

export default function AuthModal({ open, onClose, onAuthSuccess }) {
  const [mode, setMode] = useState('otp'); // 'otp' | 'login' | 'signup'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  if (!open) return null;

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
        onClose();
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
        onClose();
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
        onClose();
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
    padding: '10px 12px 10px 36px',
    color: '#fff',
    fontSize: 13.5,
    outline: 'none',
  };

  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0,0,0,0.72)',
        backdropFilter: 'blur(10px)',
        zIndex: 1000,
        display: 'grid',
        placeItems: 'center',
        padding: 16,
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: 390,
          background: 'rgba(20, 17, 34, 0.98)',
          border: '1px solid rgba(255,255,255,0.16)',
          borderRadius: 22,
          padding: 24,
          boxShadow: '0 24px 60px rgba(0,0,0,0.6)',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 800, fontSize: 18 }}>
            <Sparkles size={18} color="#f472b6" /> RaeFlow Cloud Account
          </div>
          <button className="icon-btn" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6, marginBottom: 18 }}>
          {[
            { id: 'otp', label: 'Email OTP' },
            { id: 'login', label: 'Sign In' },
            { id: 'signup', label: 'Sign Up' },
          ].map((t) => (
            <button
              key={t.id}
              className={`filter-pill ${mode === t.id ? 'active' : ''}`}
              style={{ padding: '7px 6px', fontSize: 12 }}
              onClick={() => {
                setMode(t.id);
                setError('');
                setInfo('');
              }}
            >
              {t.label}
            </button>
          ))}
        </div>

        {error && (
          <div style={{ padding: '9px 12px', borderRadius: 10, background: 'rgba(239,68,68,0.18)', color: '#fca5a5', fontSize: 12.5, marginBottom: 12 }}>
            {error}
          </div>
        )}
        {info && (
          <div style={{ padding: '9px 12px', borderRadius: 10, background: 'rgba(52,211,153,0.16)', color: '#6ee7b7', fontSize: 12.5, marginBottom: 12 }}>
            {info}
          </div>
        )}

        {mode === 'otp' && (
          <form onSubmit={otpSent ? handleVerifyOtp : handleSendOtp} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ position: 'relative' }}>
              <Mail size={15} color="rgba(255,255,255,0.5)" style={{ position: 'absolute', left: 12, top: 13 }} />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Enter your email address"
                style={inputStyle}
              />
            </div>

            {otpSent && (
              <div style={{ position: 'relative' }}>
                <KeyRound size={15} color="rgba(255,255,255,0.5)" style={{ position: 'absolute', left: 12, top: 13 }} />
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={8}
                  value={otp}
                  onChange={(e) => setOtp(e.target.value)}
                  placeholder="Enter 6-digit OTP from email"
                  style={inputStyle}
                />
              </div>
            )}

            <button type="submit" className="btn-primary" style={{ justifyContent: 'center' }} disabled={loading}>
              {loading ? 'Please wait...' : otpSent ? 'Verify OTP & Sign In' : 'Send Email OTP'}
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
        )}

        {mode === 'login' && (
          <form onSubmit={handlePasswordLogin} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ position: 'relative' }}>
              <Mail size={15} color="rgba(255,255,255,0.5)" style={{ position: 'absolute', left: 12, top: 13 }} />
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
              <Lock size={15} color="rgba(255,255,255,0.5)" style={{ position: 'absolute', left: 12, top: 13 }} />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password"
                style={inputStyle}
              />
            </div>
            <button type="submit" className="btn-primary" style={{ justifyContent: 'center' }} disabled={loading}>
              {loading ? 'Signing in...' : 'Sign In'}
            </button>
          </form>
        )}

        {mode === 'signup' && (
          <form onSubmit={handleSignUp} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ position: 'relative' }}>
              <User size={15} color="rgba(255,255,255,0.5)" style={{ position: 'absolute', left: 12, top: 13 }} />
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your name"
                style={inputStyle}
              />
            </div>
            <div style={{ position: 'relative' }}>
              <Mail size={15} color="rgba(255,255,255,0.5)" style={{ position: 'absolute', left: 12, top: 13 }} />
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
              <Lock size={15} color="rgba(255,255,255,0.5)" style={{ position: 'absolute', left: 12, top: 13 }} />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password (8+ characters)"
                style={inputStyle}
              />
            </div>
            <button type="submit" className="btn-primary" style={{ justifyContent: 'center' }} disabled={loading}>
              {loading ? 'Creating account...' : 'Create Account'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
