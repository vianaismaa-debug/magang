import { useState } from 'react';
import { motion } from 'motion/react';
import { ArrowRight, Building2, CheckSquare, FileSpreadsheet, Mail } from 'lucide-react';

interface LoginViewProps {
  onSignIn: () => Promise<void>;
  loading: boolean;
  errorMessage: string | null;
}

export function LoginView({ onSignIn, loading, errorMessage }: LoginViewProps) {
  const [imageFailed, setImageFailed] = useState(false);

  return (
    <div className="min-h-screen bg-[#F6F8FC] flex flex-col relative overflow-x-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-0 right-0 h-[520px] bg-[radial-gradient(ellipse_75%_60%_at_25%_0%,rgba(14,165,233,0.10),transparent_70%),radial-gradient(ellipse_60%_50%_at_80%_10%,rgba(13,148,136,0.08),transparent_70%)]"
      />

      <header className="relative z-10 w-full border-b border-slate-200/80 bg-white/80 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between gap-8">
          <a
            href="/"
            className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 font-display"
          >
            SiMagang IKP
          </a>
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <a href="#alur-kerja" className="hover:text-sky-700 transition-colors whitespace-nowrap shrink-0">
              Alur Kerja
            </a>
            <a href="#fitur-humas" className="hover:text-sky-700 transition-colors whitespace-nowrap shrink-0">
              Pantauan Humas
            </a>
            <a href="#ekspor-laporan" className="hover:text-sky-700 transition-colors whitespace-nowrap shrink-0">
              Laporan PDF &amp; Excel
            </a>
          </nav>
          <button
            type="button"
            onClick={() => void onSignIn()}
            disabled={loading}
            className="px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-sky-600 to-teal-600 hover:from-sky-700 hover:to-teal-700 disabled:opacity-60 rounded-xl shadow-xs transition-all whitespace-nowrap shrink-0 cursor-pointer"
          >
            {loading ? 'Memproses...' : 'Masuk Portal'}
          </button>
        </div>
      </header>

      <main className="relative z-10 flex-1 max-w-7xl w-full mx-auto px-6 py-10 lg:py-16 flex items-center">
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-stretch">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-6 flex flex-col justify-center"
          >
            <p className="text-xs font-semibold text-sky-700 mb-3">
              Bidang Informasi &amp; Komunikasi Publik · Dinas Kominfo Provinsi Jawa Timur
            </p>
            <h1 className="text-3xl sm:text-4xl lg:text-[46px] font-bold tracking-tight text-slate-900 leading-[1.12] mb-5 text-balance font-display">
              Kelola Tugas Canva dan Kehadiran Magang Lebih Nyaman
            </h1>
            <p className="text-base text-slate-600 leading-relaxed mb-8 max-w-xl">
              Ruang kerja digital bagi adik magang untuk mengisi biodata, mencatat absensi harian, dan menyetor tautan Canva—terhubung langsung ke rekap real-time Humas IKP.
            </p>

            {errorMessage && (
              <div
                role="alert"
                className="mb-6 p-3.5 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700"
              >
                {errorMessage}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-4 mb-10">
              <button
                type="button"
                onClick={() => void onSignIn()}
                disabled={loading}
                className="inline-flex items-center gap-2.5 px-6 py-3.5 text-sm font-semibold text-white bg-gradient-to-r from-sky-600 to-teal-600 hover:from-sky-700 hover:to-teal-700 disabled:opacity-60 rounded-xl shadow-[0_8px_20px_-6px_rgba(2,132,199,0.45)] hover:shadow-[0_12px_24px_-6px_rgba(2,132,199,0.55)] transition-all whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-700"
              >
                <span>{loading ? 'Menghubungkan Akun Google...' : 'Masuk dengan Akun Google'}</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>
              <span className="text-xs text-slate-500">
                Otomatis terarah sesuai peran Adik Magang atau Admin Humas
              </span>
            </div>

            <div id="alur-kerja" className="border-t border-slate-200/80 pt-7 grid grid-cols-1 sm:grid-cols-3 gap-6">
              <div id="fitur-humas" className="space-y-2">
                <div className="w-9 h-9 rounded-xl bg-sky-100/80 text-sky-700 flex items-center justify-center">
                  <CheckSquare className="w-4 h-4 shrink-0" />
                </div>
                <p className="text-slate-900 font-semibold text-sm">Input Mandiri &amp; Canva</p>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Catat biodata lengkap, jam masuk/pulang, dan tautan desain Canva harian.
                </p>
              </div>
              <div className="space-y-2">
                <div className="w-9 h-9 rounded-xl bg-teal-100/80 text-teal-700 flex items-center justify-center">
                  <Mail className="w-4 h-4 shrink-0" />
                </div>
                <p className="text-slate-900 font-semibold text-sm">Notifikasi Email</p>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Pemberitahuan otomatis terkirim ke Humas setiap tugas ditandai selesai.
                </p>
              </div>
              <div id="ekspor-laporan" className="space-y-2">
                <div className="w-9 h-9 rounded-xl bg-amber-100/80 text-amber-700 flex items-center justify-center">
                  <FileSpreadsheet className="w-4 h-4 shrink-0" />
                </div>
                <p className="text-slate-900 font-semibold text-sm">Rekap &amp; Ekspor</p>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Grafik progres real-time lengkap dengan unduhan laporan PDF dan Excel.
                </p>
              </div>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-6 flex"
          >
            <div className="relative w-full min-h-[340px] lg:min-h-[500px] rounded-2xl overflow-hidden border border-slate-200/90 shadow-[0_20px_50px_-15px_rgba(15,23,42,0.18)] bg-slate-900">
              {!imageFailed ? (
                <img
                  src="/src/assets/images/kominfo_ikp_workspace_1795675555747.jpg"
                  alt="Ruang redaksi dan komunikasi publik Dinas Kominfo Provinsi Jawa Timur"
                  referrerPolicy="no-referrer"
                  onError={() => setImageFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center p-8 bg-gradient-to-br from-slate-800 to-slate-900 text-slate-200">
                  <Building2 className="w-12 h-12 text-sky-400 mb-3" />
                  <p className="text-sm font-semibold">Bidang IKP · Dinas Kominfo Jawa Timur</p>
                </div>
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/20 to-transparent pointer-events-none" />
              <div className="absolute bottom-5 left-5 right-5 rounded-xl bg-slate-950/60 backdrop-blur-md border border-white/15 p-5 text-white">
                <p className="text-xs text-sky-300 font-medium mb-1">
                  Surabaya · Jawa Timur
                </p>
                <p className="text-base font-semibold leading-snug font-display">
                  Kolaborasi tim komunikasi publik dan adik magang yang terukur, rapi, dan transparan.
                </p>
              </div>
            </div>
          </motion.div>
        </div>
      </main>

      <footer className="relative z-10 border-t border-slate-200/80 bg-white/70 py-4 px-6">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <span>Dinas Komunikasi dan Informatika Provinsi Jawa Timur · Bidang IKP</span>
          <span>Portal Internal Pemantauan Magang</span>
        </div>
      </footer>
    </div>
  );
}
