import React, { useState } from 'react';
import { PackageCheck, ShieldCheck, Layers, Mail, Info, RefreshCw, LogOut } from 'lucide-react';
import {
  logOut,
  registerEmail,
  resendVerificationEmail,
  signInEmail,
} from '../../lib/firebase';
import { DEFAULT_ROLE_ACCOUNTS, ROLE_LABELS } from '../../types/simlog';
import { ErrorBanner, btnPrimaryCls, btnSecondaryCls, inputCls, labelCls } from '../ui/Primitives';

export function LoginView({
  externalError,
  onClearExternalError,
  unverifiedEmail,
  onRecheckVerification,
}: {
  externalError?: string | null;
  onClearExternalError?: () => void;
  unverifiedEmail?: string | null;
  onRecheckVerification?: () => Promise<void>;
}) {
  const [isRegister, setIsRegister] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const displayedError = error || externalError || null;

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMsg(null);
    onClearExternalError?.();
    if (!email.trim() || password.length < 6) {
      setError('Masukkan email yang valid dan kata sandi minimal 6 karakter.');
      return;
    }
    setLoading(true);
    try {
      if (isRegister) {
        await registerEmail(email, password);
        setInfoMsg(
          'Akun dibuat dan tautan verifikasi telah dikirim ke email Anda. Silakan buka email, klik tautan verifikasi, lalu tekan tombol cek ulang.',
        );
      } else {
        const cred = await signInEmail(email, password);
        if (!cred.user.emailVerified) {
          setError(
            `Email ${cred.user.email} belum terverifikasi. Cek kotak masuk atau spam Anda, klik tautan verifikasi, lalu klik "Sudah Verifikasi, Masuk".`,
          );
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('operation-not-allowed')) {
        setError(
          'Login Email/Password belum diaktifkan di Firebase Console. Aktifkan di Project gen-lang-client-0927997265 → Authentication → Sign-in method → Email/Password.',
        );
      } else if (
        msg.includes('invalid-credential') ||
        msg.includes('wrong-password') ||
        msg.includes('user-not-found')
      ) {
        setError('Email atau kata sandi tidak cocok.');
      } else if (msg.includes('email-already-in-use')) {
        setError('Email tersebut sudah terdaftar. Silakan beralih ke mode Masuk.');
      } else if (msg.includes('too-many-requests')) {
        setError('Terlalu banyak percobaan login. Tunggu beberapa saat lalu coba kembali.');
      } else {
        setError(msg || 'Gagal memproses autentikasi email.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    setError(null);
    setInfoMsg(null);
    setLoading(true);
    try {
      await resendVerificationEmail();
      setInfoMsg('Tautan verifikasi baru telah dikirim ke email Anda. Periksa kotak masuk dan folder spam.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengirim ulang email verifikasi.');
    } finally {
      setLoading(false);
    }
  };

  const handleRecheck = async () => {
    if (!onRecheckVerification) return;
    setError(null);
    setInfoMsg(null);
    setLoading(true);
    try {
      await onRecheckVerification();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memeriksa status verifikasi.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F0E6] grid grid-cols-1 lg:grid-cols-12">
      {/* Left: Editorial Logistics Photography */}
      <div className="relative hidden lg:flex lg:col-span-6 xl:col-span-7 overflow-hidden bg-[#1A2B49]">
        <img
          src="/src/assets/images/simlog_login_warehouse_1797933335042.jpg"
          alt="Ruang manajemen paket dan logistik pesantren yang tertata rapi"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-85"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#1A2B49]/95 via-[#243B64]/55 to-[#1A2B49]/35" />
        <div className="relative z-10 flex flex-col justify-between p-10 xl:p-14 text-white w-full">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#C6A66B] text-[#1A2B49] flex items-center justify-center">
              <PackageCheck className="w-5 h-5" />
            </div>
            <span className="font-heading font-semibold text-lg tracking-wide">SIMLOG</span>
          </div>

          <div className="max-w-lg">
            <h1 className="text-3xl xl:text-4xl font-heading font-semibold leading-tight text-balance">
              Sistem Informasi Manajemen Paket & Logistik Pesantren
            </h1>
            <p className="mt-4 text-sm text-[#F5F0E6]/85 leading-relaxed">
              Kelola penerimaan paket santri, identifikasi QR Code, pelacakan rak penyimpanan,
              distribusi serah terima, hingga persediaan gudang dan pengadaan unit secara
              transparan dan terukur.
            </p>
            <div className="mt-8 pt-6 border-t border-white/15 grid grid-cols-3 gap-6 text-xs">
              <div>
                <p className="font-heading font-semibold text-[#C6A66B] text-base tabular-nums">7 Peran</p>
                <p className="text-[#F5F0E6]/75 mt-0.5">Kontrol akses RBAC</p>
              </div>
              <div>
                <p className="font-heading font-semibold text-[#C6A66B] text-base">QR & PIN</p>
                <p className="text-[#F5F0E6]/75 mt-0.5">Verifikasi serah terima</p>
              </div>
              <div>
                <p className="font-heading font-semibold text-[#C6A66B] text-base">Audit Log</p>
                <p className="text-[#F5F0E6]/75 mt-0.5">Mutasi stok tercatat</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Right: Email & Password Sign-In Panel */}
      <div className="lg:col-span-6 xl:col-span-5 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md bg-white border border-[#E3DDD0] rounded-2xl p-7 sm:p-8">
          <div className="flex items-center gap-3 lg:hidden mb-6">
            <div className="w-9 h-9 rounded-lg bg-[#243B64] text-[#C6A66B] flex items-center justify-center">
              <PackageCheck className="w-5 h-5" />
            </div>
            <span className="font-heading font-semibold text-base text-[#243B64]">
              SIMLOG Pesantren
            </span>
          </div>

          <h2 className="text-2xl font-heading font-semibold text-[#243B64]">
            {unverifiedEmail
              ? 'Verifikasi Email Diperlukan'
              : isRegister
                ? 'Daftar Akun SIMLOG'
                : 'Masuk ke SIMLOG'}
          </h2>
          <p className="text-xs text-[#646B75] mt-1.5 leading-relaxed">
            {unverifiedEmail
              ? `Akun ${unverifiedEmail} sudah terdaftar, tetapi status verifikasi email belum diperbarui pada sesi ini.`
              : 'Gunakan email dan kata sandi Anda untuk mengakses dashboard sesuai peran di lingkungan operasional pesantren.'}
          </p>

          {displayedError && (
            <div className="mt-4">
              <ErrorBanner
                message={displayedError}
                onDismiss={() => {
                  setError(null);
                  onClearExternalError?.();
                }}
              />
            </div>
          )}

          {infoMsg && (
            <div className="mt-4 flex items-start gap-2.5 px-3.5 py-3 rounded-xl bg-[#F5F0E6] border border-[#C6A66B]/60 text-[#243B64] text-xs">
              <Info className="w-4 h-4 shrink-0 mt-0.5 text-[#9D7F47]" />
              <span>{infoMsg}</span>
            </div>
          )}

          {unverifiedEmail ? (
            <div className="mt-5 space-y-2.5">
              <button
                type="button"
                disabled={loading}
                onClick={handleRecheck}
                className={`${btnPrimaryCls} w-full py-2.5`}
              >
                <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                <span>Sudah Verifikasi, Cek Ulang & Masuk</span>
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={handleResend}
                className={`${btnSecondaryCls} w-full py-2.5`}
              >
                <Mail className="w-4 h-4" />
                <span>Kirim Ulang Tautan Verifikasi</span>
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() => logOut()}
                className="w-full inline-flex items-center justify-center gap-1.5 py-2 text-xs text-[#646B75] hover:text-[#243B64] cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Ganti Akun Email</span>
              </button>
            </div>
          ) : (
            <form onSubmit={handleEmailSubmit} className="mt-5 space-y-3.5">
              <div>
                <label className={labelCls}>Email Akun</label>
                <input
                  required
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nama@pesantren.sch.id"
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Kata Sandi</label>
                <input
                  required
                  type="password"
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimal 6 karakter"
                  className={inputCls}
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full flex items-center justify-center gap-2 px-5 py-3 text-xs font-medium bg-[#243B64] text-white rounded-xl hover:bg-[#1A2B49] transition-colors disabled:opacity-60 cursor-pointer"
              >
                <Mail className="w-4 h-4 text-[#C6A66B]" />
                <span>
                  {loading ? 'Memproses...' : isRegister ? 'Daftar & Kirim Verifikasi' : 'Masuk'}
                </span>
              </button>
              <p className="text-center text-[11px] text-[#646B75]">
                {isRegister ? 'Sudah punya akun?' : 'Belum punya akun?'}{' '}
                <button
                  type="button"
                  onClick={() => {
                    setIsRegister((v) => !v);
                    setError(null);
                    setInfoMsg(null);
                    onClearExternalError?.();
                  }}
                  className="font-medium text-[#243B64] underline cursor-pointer"
                >
                  {isRegister ? 'Masuk di sini' : 'Daftar akun'}
                </button>
              </p>
            </form>
          )}

          {/* Reference list of the 7 roles */}
          <div className="mt-6 pt-5 border-t border-[#EAE2D3]">
            <p className="text-[11px] font-heading font-semibold text-[#243B64] mb-2.5">
              Daftar Peran & Contoh Email Login
            </p>
            <div className="space-y-1.5 text-[11px]">
              {DEFAULT_ROLE_ACCOUNTS.map((acc) => (
                <div key={acc.role} className="flex items-center justify-between gap-2 text-[#646B75]">
                  <span className="truncate font-medium text-[#30343B]">{ROLE_LABELS[acc.role]}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setEmail(acc.suggestedEmail);
                      setIsRegister(false);
                    }}
                    className="font-mono text-[10px] text-[#9D7F47] hover:text-[#243B64] truncate cursor-pointer"
                    title="Klik untuk mengisi kolom email"
                  >
                    {acc.suggestedEmail}
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-5 pt-4 border-t border-[#EAE2D3] space-y-2 text-[11px] text-[#646B75]">
            <div className="flex items-start gap-2">
              <ShieldCheck className="w-3.5 h-3.5 text-[#243B64] shrink-0 mt-0.5" />
              <p>Otorisasi peran diverifikasi langsung oleh aturan database.</p>
            </div>
            <div className="flex items-start gap-2">
              <Layers className="w-3.5 h-3.5 text-[#C6A66B] shrink-0 mt-0.5" />
              <p>Modul paket santri terpisah dari inventaris gudang pesantren.</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
