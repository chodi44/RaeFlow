import React, { useEffect, useState } from 'react';
import { Download, Smartphone, ShieldCheck, Megaphone, CheckCircle2, AlertTriangle, Upload, Lock } from 'lucide-react';

function formatMb(bytes) {
  if (!bytes) return '';
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function NativeDownloadsView({ compact = false, onOpenFullDownloads }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [iosNotice, setIosNotice] = useState('');
  const [showIosWebAppGuide, setShowIosWebAppGuide] = useState(false);
  const [showAdmin, setShowAdmin] = useState(false);
  const [adminKey, setAdminKey] = useState('');
  const [adminMsg, setAdminMsg] = useState('');

  // Admin form states
  const [newVersion, setNewVersion] = useState('1.0.1');
  const [newNotes, setNewNotes] = useState('');
  const [markPrevOutdated, setMarkPrevOutdated] = useState(true);
  const [apkBase64, setApkBase64] = useState('');
  const [apkFileName, setApkFileName] = useState('');
  const [announcementInput, setAnnouncementInput] = useState('');
  const [iosStatus, setIosStatus] = useState('xcode_only');
  const [iosLatestVersion, setIosLatestVersion] = useState('1.0.0');
  const [iosReleaseNotes, setIosReleaseNotes] = useState('');
  const [iosUrl, setIosUrl] = useState('');
  const [iosNotes, setIosNotes] = useState('');
  const [contentVersion, setContentVersion] = useState('1.0.1');
  const [contentNotes, setContentNotes] = useState('');
  const [contentThemeAccent, setContentThemeAccent] = useState('#dcb4e8');

  const loadReleases = async () => {
    try {
      const res = await fetch('/api/releases');
      const json = await res.json();
      setData(json);
      setAnnouncementInput(json.announcement || '');
      setIosStatus(json.ios?.status || 'xcode_only');
      setIosLatestVersion(json.ios?.latestVersion || '1.0.0');
      setIosReleaseNotes(json.ios?.releaseNotes || '');
      setIosUrl(json.ios?.url || '');
      setIosNotes(json.ios?.notes || '');
      if (json.contentManifest?.themeAccent) setContentThemeAccent(json.contentManifest.themeAccent);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadReleases();
  }, []);

  const latestRelease =
    data?.releases?.find((r) => r.version === data?.latestVersion) ||
    data?.releases?.[0] ||
    null;

  const userTimeZone = (() => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    } catch {
      return '';
    }
  })();
  const isLikelyEuRegion = userTimeZone.startsWith('Europe/') && !userTimeZone.includes('London') && !userTimeZone.includes('Moscow');
  const iosHasUrl = Boolean(data?.ios?.url);
  const effectiveIosStatus = data?.ios?.status || 'xcode_only';
  const iosDirectInstallSupported =
    iosHasUrl &&
    (effectiveIosStatus === 'testflight' ||
      effectiveIosStatus === 'appstore' ||
      (effectiveIosStatus === 'web_distribution' && isLikelyEuRegion));

  const handleAndroidDownload = () => {
    if (!latestRelease?.hasApk) return;
    window.location.href = `/api/releases/download/android?version=${encodeURIComponent(latestRelease.version)}`;
  };

  const handleIosInstall = () => {
    const ios = data?.ios || {};
    if (['testflight', 'appstore', 'web_distribution'].includes(ios.status) && ios.url) {
      window.open(ios.url, '_blank', 'noopener,noreferrer');
      return;
    }
    setIosNotice(
      ios.notes ||
        'Native iOS Xcode project (ios/App) is included in the repository. Direct .ipa download alone cannot install on iPhone/iPad; installation requires Apple TestFlight, the App Store, or Apple-notarized Web Distribution (EU).'
    );
  };

  const sendAdminAction = async (action, payload) => {
    setAdminMsg('');
    try {
      const res = await fetch('/api/releases/admin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ adminKey, action, payload }),
      });
      const json = await res.json();
      if (!res.ok) {
        setAdminMsg(json.error || 'Action failed');
        return;
      }
      setAdminMsg('Saved release update.');
      await loadReleases();
    } catch {
      setAdminMsg('Network error updating release.');
    }
  };

  const handleApkFilePick = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setApkFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => setApkBase64(String(reader.result || ''));
    reader.readAsDataURL(file);
  };

  if (loading && !data) {
    return (
      <div style={{ padding: 20, color: 'rgba(255,255,255,0.65)', fontSize: 13.5 }}>
        Loading native app releases...
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {data?.announcement && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            padding: '12px 16px',
            borderRadius: 16,
            background: 'linear-gradient(135deg, rgba(220,180,232,0.18), rgba(147,197,253,0.14))',
            border: '1px solid rgba(220,180,232,0.35)',
            fontSize: 13.5,
          }}
        >
          <Megaphone size={17} color="#DCB4E8" />
          <span>{data.announcement}</span>
        </div>
      )}

      {/* Main Website Download Card */}
      <div
        style={{
          padding: compact ? '22px 18px' : '28px 24px',
          borderRadius: 24,
          background: 'rgba(10, 11, 22, 0.72)',
          border: '1px solid rgba(220, 180, 232, 0.24)',
          backdropFilter: 'blur(18px)',
          maxWidth: compact ? '100%' : 560,
          margin: compact ? 0 : '0 auto',
          width: '100%',
          textAlign: 'center',
        }}
      >
        <div style={{ fontSize: 11.5, fontWeight: 800, letterSpacing: '0.16em', color: '#DCB4E8', marginBottom: 14 }}>
          RAEFLOW
        </div>

        <img
          src="/icon-192.png"
          alt="RaeFlow App Icon"
          style={{
            width: 72,
            height: 72,
            borderRadius: 18,
            margin: '0 auto 14px',
            display: 'block',
            boxShadow: '0 10px 30px rgba(220,180,232,0.28)',
          }}
        />

        <h2 style={{ margin: '0 0 6px', fontSize: 22, fontWeight: 800 }}>Get the Native App</h2>
        <p style={{ margin: '0 0 18px', fontSize: 13.5, color: 'rgba(245,243,248,0.72)' }}>
          Runs independently of Chrome with native icon, splash screen, lock-screen controls & background playback.
        </p>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, maxWidth: 340, margin: '0 auto' }}>
          {latestRelease?.hasApk ? (
            <button
              type="button"
              className="btn-primary"
              onClick={handleAndroidDownload}
              style={{
                minHeight: 48,
                justifyContent: 'center',
                fontSize: 14.5,
                background: 'linear-gradient(135deg, #dcb4e8 0%, #93c5fd 100%)',
                color: '#06070f',
                fontWeight: 700,
              }}
            >
              <Download size={17} /> Download Android APK {latestRelease.sizeBytes ? `(${formatMb(latestRelease.sizeBytes)})` : ''}
            </button>
          ) : (
            <div
              style={{
                padding: '11px 14px',
                borderRadius: 14,
                background: 'rgba(255,255,255,0.06)',
                border: '1px solid rgba(255,255,255,0.12)',
                fontSize: 13,
                color: 'rgba(255,255,255,0.7)',
              }}
            >
              Android APK binary is not uploaded on this server yet. Use the Admin Release Dashboard to publish one.
            </div>
          )}

          {iosDirectInstallSupported && (
            <>
              <button
                type="button"
                className="btn-secondary"
                onClick={handleIosInstall}
                style={{ minHeight: 48, justifyContent: 'center', fontSize: 14 }}
              >
                <Smartphone size={16} /> Install Native iOS App
              </button>
              <div style={{ fontSize: 11.5, color: 'rgba(245,243,248,0.68)' }}>
                {effectiveIosStatus === 'testflight'
                  ? 'Available worldwide via Apple TestFlight'
                  : effectiveIosStatus === 'appstore'
                    ? 'Available worldwide on the Apple App Store'
                    : `Available in your region (${userTimeZone || 'EU'}) via Apple-Notarized Web Distribution (iOS 17.4+)`}
              </div>
            </>
          )}

          <button
            type="button"
            className="btn-secondary"
            onClick={() => setShowIosWebAppGuide((s) => !s)}
            style={{ minHeight: 48, justifyContent: 'center', fontSize: 14 }}
          >
            <Smartphone size={16} /> Install Web App on iPhone & iPad
          </button>
          <div style={{ fontSize: 11.5, color: 'rgba(245,243,248,0.58)' }}>
            Safari Home Screen Web App (runs full-screen like the classic RaeFlow web app)
          </div>

          {showIosWebAppGuide && (
            <div
              style={{
                padding: '12px 14px',
                borderRadius: 14,
                background: 'rgba(220, 180, 232, 0.1)',
                border: '1px solid rgba(220, 180, 232, 0.28)',
                fontSize: 12.5,
                color: '#f5f3f8',
                textAlign: 'left',
                lineHeight: 1.55,
              }}
            >
              <strong style={{ color: '#DCB4E8' }}>Install Web App on iOS (Safari):</strong>
              <ol style={{ margin: '6px 0 0', paddingLeft: 18 }}>
                <li>Open <strong>raeflow.onrender.com</strong> in <strong>Safari</strong> on your iPhone or iPad.</li>
                <li>Tap the <strong>Share</strong> icon (square with arrow) → tap <strong>Add to Home Screen</strong> → tap <strong>Add</strong>.</li>
              </ol>
            </div>
          )}
        </div>

        {iosNotice && (
          <div
            style={{
              marginTop: 14,
              padding: '12px 14px',
              borderRadius: 12,
              background: 'rgba(245, 158, 11, 0.12)',
              border: '1px solid rgba(245, 158, 11, 0.35)',
              color: '#fde68a',
              fontSize: 12.5,
              textAlign: 'left',
              lineHeight: 1.5,
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
            }}
          >
            <div>
              <AlertTriangle size={14} style={{ verticalAlign: 'middle', marginRight: 6 }} />
              {iosNotice}
            </div>
            {compact && onOpenFullDownloads && (
              <button
                type="button"
                className="btn-secondary"
                style={{ alignSelf: 'flex-start', padding: '5px 12px', fontSize: 12 }}
                onClick={onOpenFullDownloads}
              >
                Open iOS Distribution & Release Setup
              </button>
            )}
          </div>
        )}

        <div
          style={{
            marginTop: 18,
            paddingTop: 14,
            borderTop: '1px solid rgba(255,255,255,0.08)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 8,
            fontSize: 12.5,
            color: 'rgba(245,243,248,0.72)',
          }}
        >
          <span>
            Version <strong>{data?.latestVersion || '1.0.0'}</strong>
            {latestRelease ? ` • ${latestRelease.downloadCount || 0} downloads` : ''}
          </span>
          {compact && onOpenFullDownloads ? (
            <button
              type="button"
              className="btn-secondary"
              style={{ padding: '5px 12px', fontSize: 12 }}
              onClick={onOpenFullDownloads}
            >
              Release Notes & Admin
            </button>
          ) : (
            <button
              type="button"
              className="btn-secondary"
              style={{ padding: '5px 12px', fontSize: 12 }}
              onClick={() => setShowAdmin((s) => !s)}
            >
              <Lock size={12} /> {showAdmin ? 'Hide Admin' : 'Admin Release Dashboard'}
            </button>
          )}
        </div>

        {latestRelease?.releaseNotes && (
          <div style={{ marginTop: 10, fontSize: 12.5, color: 'rgba(245,243,248,0.68)', textAlign: 'left', lineHeight: 1.5 }}>
            <strong style={{ color: '#DCB4E8' }}>Release Notes:</strong> {latestRelease.releaseNotes}
          </div>
        )}
      </div>

      {/* Full Release History + Admin Dashboard (non-compact view) */}
      {!compact && (
        <>
          <div
            style={{
              maxWidth: 720,
              margin: '0 auto',
              width: '100%',
              padding: 18,
              borderRadius: 18,
              background: 'rgba(10, 11, 22, 0.56)',
              border: '1px solid rgba(255,255,255,0.08)',
            }}
          >
            <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 10 }}>Release History</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {(data?.releases || []).map((r) => (
                <div
                  key={r.version}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    padding: '10px 12px',
                    borderRadius: 12,
                    background: 'rgba(255,255,255,0.04)',
                    flexWrap: 'wrap',
                  }}
                >
                  <div>
                    <div style={{ fontSize: 13.5, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span>v{r.version}</span>
                      {r.version === data.latestVersion && !r.outdated && (
                        <span style={{ fontSize: 11, color: '#86efac', display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                          <CheckCircle2 size={12} /> Latest
                        </span>
                      )}
                      {r.outdated && (
                        <span style={{ fontSize: 11, color: '#fca5a5' }}>Outdated</span>
                      )}
                    </div>
                    <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.65)', marginTop: 2 }}>{r.releaseNotes}</div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12 }}>
                    <span style={{ color: 'rgba(255,255,255,0.6)' }}>{r.downloadCount || 0} downloads</span>
                    {r.hasApk && (
                      <a
                        href={`/api/releases/download/android?version=${encodeURIComponent(r.version)}`}
                        className="btn-secondary"
                        style={{ padding: '5px 10px', fontSize: 11.5, textDecoration: 'none' }}
                      >
                        APK ({formatMb(r.sizeBytes)})
                      </a>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {showAdmin && (
            <div
              style={{
                maxWidth: 720,
                margin: '0 auto',
                width: '100%',
                padding: 20,
                borderRadius: 20,
                background: 'rgba(14, 15, 28, 0.85)',
                border: '1px solid rgba(220, 180, 232, 0.3)',
                display: 'flex',
                flexDirection: 'column',
                gap: 14,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 16, fontWeight: 700 }}>
                <ShieldCheck size={18} color="#DCB4E8" /> Admin Release Dashboard
              </div>
              <input
                type="password"
                placeholder="Admin Release Key (default: raeflow-admin)"
                value={adminKey}
                onChange={(e) => setAdminKey(e.target.value)}
                style={{ padding: '10px 12px', borderRadius: 10, background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.14)', color: '#fff' }}
              />

              {/* Publish Android Release */}
              <div style={{ padding: 14, borderRadius: 14, background: 'rgba(255,255,255,0.04)', display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ fontWeight: 700, fontSize: 13.5 }}>Publish Android APK Release</div>
                <input
                  type="text"
                  placeholder="Version (e.g. 1.0.1)"
                  value={newVersion}
                  onChange={(e) => setNewVersion(e.target.value)}
                  style={{ padding: '8px 10px', borderRadius: 8, background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)', color: '#fff' }}
                />
                <textarea
                  rows={2}
                  placeholder="Release notes..."
                  value={newNotes}
                  onChange={(e) => setNewNotes(e.target.value)}
                  style={{ padding: '8px 10px', borderRadius: 8, background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)', color: '#fff' }}
                />
                <label style={{ fontSize: 12.5, display: 'inline-flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                  <Upload size={14} /> Upload .apk binary {apkFileName ? `(${apkFileName})` : '(optional if already on server)'}
                  <input type="file" accept=".apk" onChange={handleApkFilePick} style={{ display: 'none' }} />
                </label>
                <label style={{ fontSize: 12.5, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <input type="checkbox" checked={markPrevOutdated} onChange={(e) => setMarkPrevOutdated(e.target.checked)} />
                  Mark older releases as outdated
                </label>
                <button
                  type="button"
                  className="btn-primary"
                  style={{ alignSelf: 'flex-start', padding: '8px 16px', fontSize: 13 }}
                  onClick={() =>
                    sendAdminAction('publish_android', {
                      version: newVersion,
                      releaseNotes: newNotes,
                      apkBase64,
                      markPreviousOutdated: markPrevOutdated,
                    })
                  }
                >
                  Publish Android Release
                </button>
              </div>

              {/* Manage iOS Distribution */}
              <div style={{ padding: 14, borderRadius: 14, background: 'rgba(255,255,255,0.04)', display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ fontWeight: 700, fontSize: 13.5 }}>Manage iOS Distribution Availability</div>
                <select
                  value={iosStatus}
                  onChange={(e) => setIosStatus(e.target.value)}
                  style={{ padding: '8px 10px', borderRadius: 8, background: '#121322', border: '1px solid rgba(255,255,255,0.14)', color: '#fff' }}
                >
                  <option value="xcode_only">Xcode Project Ready (Requires macOS Signing)</option>
                  <option value="testflight">Apple TestFlight Link Available</option>
                  <option value="appstore">Apple App Store Link Available</option>
                  <option value="web_distribution">Apple Web Distribution (EU Notarized)</option>
                  <option value="unavailable">Unavailable for Direct Install</option>
                </select>
                <input
                  type="text"
                  placeholder="iOS Latest Version (e.g. 1.0.1)"
                  value={iosLatestVersion}
                  onChange={(e) => setIosLatestVersion(e.target.value)}
                  style={{ padding: '8px 10px', borderRadius: 8, background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)', color: '#fff' }}
                />
                <input
                  type="text"
                  placeholder="iOS Release Notes"
                  value={iosReleaseNotes}
                  onChange={(e) => setIosReleaseNotes(e.target.value)}
                  style={{ padding: '8px 10px', borderRadius: 8, background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)', color: '#fff' }}
                />
                <input
                  type="url"
                  placeholder="TestFlight or App Store URL (when eligible)"
                  value={iosUrl}
                  onChange={(e) => setIosUrl(e.target.value)}
                  style={{ padding: '8px 10px', borderRadius: 8, background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)', color: '#fff' }}
                />
                <input
                  type="text"
                  placeholder="iOS availability notice"
                  value={iosNotes}
                  onChange={(e) => setIosNotes(e.target.value)}
                  style={{ padding: '8px 10px', borderRadius: 8, background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)', color: '#fff' }}
                />
                <button
                  type="button"
                  className="btn-secondary"
                  style={{ alignSelf: 'flex-start', padding: '8px 16px', fontSize: 13 }}
                  onClick={() =>
                    sendAdminAction('update_ios', {
                      status: iosStatus,
                      latestVersion: iosLatestVersion,
                      releaseNotes: iosReleaseNotes,
                      url: iosUrl,
                      notes: iosNotes,
                    })
                  }
                >
                  Save iOS Distribution
                </button>
              </div>

              {/* Publish & Rollback Content Updates */}
              <div style={{ padding: 14, borderRadius: 14, background: 'rgba(255,255,255,0.04)', display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ fontWeight: 700, fontSize: 13.5 }}>
                  Remote Content Updates (Current: v{data?.contentManifest?.version || '1.0.0'})
                </div>
                <input
                  type="text"
                  placeholder="Content Version (e.g. 1.0.1)"
                  value={contentVersion}
                  onChange={(e) => setContentVersion(e.target.value)}
                  style={{ padding: '8px 10px', borderRadius: 8, background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)', color: '#fff' }}
                />
                <input
                  type="text"
                  placeholder="Content update notes"
                  value={contentNotes}
                  onChange={(e) => setContentNotes(e.target.value)}
                  style={{ padding: '8px 10px', borderRadius: 8, background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)', color: '#fff' }}
                />
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 12.5 }}>
                  <span>Theme Accent:</span>
                  <input type="color" value={contentThemeAccent} onChange={(e) => setContentThemeAccent(e.target.value)} />
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn-primary"
                    style={{ padding: '8px 16px', fontSize: 13 }}
                    onClick={() =>
                      sendAdminAction('publish_content', {
                        version: contentVersion,
                        notes: contentNotes,
                        themeAccent: contentThemeAccent,
                      })
                    }
                  >
                    Publish Content Update
                  </button>
                  <button
                    type="button"
                    className="btn-secondary"
                    style={{ padding: '8px 16px', fontSize: 13 }}
                    onClick={() => sendAdminAction('rollback_content', {})}
                  >
                    Roll Back Content
                  </button>
                </div>
              </div>

              {/* Publish Announcement */}
              <div style={{ padding: 14, borderRadius: 14, background: 'rgba(255,255,255,0.04)', display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ fontWeight: 700, fontSize: 13.5 }}>Update Announcement</div>
                <input
                  type="text"
                  placeholder="Announcement banner (leave blank to clear)"
                  value={announcementInput}
                  onChange={(e) => setAnnouncementInput(e.target.value)}
                  style={{ padding: '8px 10px', borderRadius: 8, background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)', color: '#fff' }}
                />
                <button
                  type="button"
                  className="btn-secondary"
                  style={{ alignSelf: 'flex-start', padding: '8px 16px', fontSize: 13 }}
                  onClick={() => sendAdminAction('publish_announcement', { announcement: announcementInput })}
                >
                  Publish Announcement
                </button>
              </div>

              {adminMsg && <div style={{ fontSize: 13, color: '#DCB4E8' }}>{adminMsg}</div>}
            </div>
          )}
        </>
      )}
    </div>
  );
}
