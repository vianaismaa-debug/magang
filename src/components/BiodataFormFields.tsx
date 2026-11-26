import {
  POSISI_PENEMPATAN_OPTIONS,
  VALIDATION_LIMITS,
} from '../types';

export interface BiodataFormState {
  nama: string;
  email: string;
  nimNis: string;
  noHp: string;
  asalSekolah: string;
  jurusan: string;
  posisiOption: string;
  posisiCustom: string;
  periodeMulai: string;
  periodeSelesai: string;
  alamat: string;
}

interface BiodataFormFieldsProps {
  value: BiodataFormState;
  onChange: (next: BiodataFormState) => void;
  emailEditable?: boolean;
  idPrefix: string;
}

export function BiodataFormFields({
  value,
  onChange,
  emailEditable = false,
  idPrefix,
}: BiodataFormFieldsProps) {
  function updateField<K extends keyof BiodataFormState>(
    key: K,
    fieldValue: BiodataFormState[K]
  ) {
    onChange({ ...value, [key]: fieldValue });
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label
            htmlFor={`${idPrefix}-nama`}
            className="block text-xs font-semibold text-slate-700 mb-1.5"
          >
            Nama Lengkap <span className="text-red-600">*</span>
          </label>
          <input
            id={`${idPrefix}-nama`}
            type="text"
            required
            maxLength={VALIDATION_LIMITS.NAMA_MAX}
            value={value.nama}
            onChange={(e) => updateField('nama', e.target.value)}
            placeholder="Contoh: Nadia Putri Permata"
            className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-xl focus:bg-white focus:outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/15 transition-all"
          />
        </div>

        <div>
          <label
            htmlFor={`${idPrefix}-email`}
            className="block text-xs font-semibold text-slate-700 mb-1.5"
          >
            Alamat Email {emailEditable && <span className="text-red-600">*</span>}
          </label>
          <input
            id={`${idPrefix}-email`}
            type="email"
            required={emailEditable}
            disabled={!emailEditable}
            maxLength={VALIDATION_LIMITS.EMAIL_MAX}
            value={value.email}
            onChange={(e) => updateField('email', e.target.value)}
            placeholder="nama@gmail.com"
            className={`w-full px-3.5 py-2 text-sm border rounded-xl focus:outline-none transition-all ${
              emailEditable
                ? 'bg-white border-slate-300 focus:border-sky-500 focus:ring-2 focus:ring-sky-500/15'
                : 'bg-slate-100/80 border-slate-200 text-slate-500'
            }`}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label
            htmlFor={`${idPrefix}-nim`}
            className="block text-xs font-semibold text-slate-700 mb-1.5"
          >
            NIM / NIS / NISN
          </label>
          <input
            id={`${idPrefix}-nim`}
            type="text"
            maxLength={VALIDATION_LIMITS.NIM_MAX}
            value={value.nimNis}
            onChange={(e) => updateField('nimNis', e.target.value)}
            placeholder="Contoh: 21051204015"
            className="w-full px-3.5 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-xl focus:bg-white focus:outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/15 transition-all"
          />
        </div>

        <div>
          <label
            htmlFor={`${idPrefix}-hp`}
            className="block text-xs font-semibold text-slate-700 mb-1.5"
          >
            Nomor HP / WhatsApp
          </label>
          <input
            id={`${idPrefix}-hp`}
            type="tel"
            maxLength={VALIDATION_LIMITS.NO_HP_MAX}
            value={value.noHp}
            onChange={(e) => updateField('noHp', e.target.value)}
            placeholder="Contoh: 081234567890"
            className="w-full px-3.5 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-xl focus:bg-white focus:outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/15 transition-all"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label
            htmlFor={`${idPrefix}-sekolah`}
            className="block text-xs font-semibold text-slate-700 mb-1.5"
          >
            Asal Sekolah / Universitas <span className="text-red-600">*</span>
          </label>
          <input
            id={`${idPrefix}-sekolah`}
            type="text"
            required
            maxLength={VALIDATION_LIMITS.SEKOLAH_MAX}
            value={value.asalSekolah}
            onChange={(e) => updateField('asalSekolah', e.target.value)}
            placeholder="Contoh: Universitas Airlangga / SMKN 1 Surabaya"
            className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-xl focus:bg-white focus:outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/15 transition-all"
          />
        </div>

        <div>
          <label
            htmlFor={`${idPrefix}-jurusan`}
            className="block text-xs font-semibold text-slate-700 mb-1.5"
          >
            Jurusan / Program Studi
          </label>
          <input
            id={`${idPrefix}-jurusan`}
            type="text"
            maxLength={VALIDATION_LIMITS.JURUSAN_MAX}
            value={value.jurusan}
            onChange={(e) => updateField('jurusan', e.target.value)}
            placeholder="Contoh: Ilmu Komunikasi / DKV / Multimedia"
            className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-xl focus:bg-white focus:outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/15 transition-all"
          />
        </div>
      </div>

      <div>
        <label
          htmlFor={`${idPrefix}-posisi`}
          className="block text-xs font-semibold text-slate-700 mb-1.5"
        >
          Posisi Penempatan Tugas (Bidang IKP) <span className="text-red-600">*</span>
        </label>
        <select
          id={`${idPrefix}-posisi`}
          value={value.posisiOption}
          onChange={(e) => updateField('posisiOption', e.target.value)}
          className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-xl focus:bg-white focus:outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/15 transition-all"
        >
          {POSISI_PENEMPATAN_OPTIONS.map((opt) => (
            <option key={opt} value={opt}>
              {opt}
            </option>
          ))}
          <option value="Lainnya">Lainnya (Ketik manual)</option>
        </select>
        {value.posisiOption === 'Lainnya' && (
          <input
            type="text"
            required
            maxLength={VALIDATION_LIMITS.POSISI_MAX}
            value={value.posisiCustom}
            onChange={(e) => updateField('posisiCustom', e.target.value)}
            placeholder="Tulis posisi penempatan tugas Anda"
            className="mt-2.5 w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-xl focus:bg-white focus:outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/15 transition-all"
          />
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label
            htmlFor={`${idPrefix}-mulai`}
            className="block text-xs font-semibold text-slate-700 mb-1.5"
          >
            Tanggal Mulai Magang
          </label>
          <input
            id={`${idPrefix}-mulai`}
            type="date"
            value={value.periodeMulai}
            onChange={(e) => updateField('periodeMulai', e.target.value)}
            className="w-full px-3.5 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-xl focus:bg-white focus:outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/15 transition-all"
          />
        </div>

        <div>
          <label
            htmlFor={`${idPrefix}-selesai`}
            className="block text-xs font-semibold text-slate-700 mb-1.5"
          >
            Tanggal Selesai Magang
          </label>
          <input
            id={`${idPrefix}-selesai`}
            type="date"
            value={value.periodeSelesai}
            onChange={(e) => updateField('periodeSelesai', e.target.value)}
            className="w-full px-3.5 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-xl focus:bg-white focus:outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/15 transition-all"
          />
        </div>
      </div>

      <div>
        <label
          htmlFor={`${idPrefix}-alamat`}
          className="block text-xs font-semibold text-slate-700 mb-1.5"
        >
          Alamat Domisili Saat Magang
        </label>
        <textarea
          id={`${idPrefix}-alamat`}
          rows={2}
          maxLength={VALIDATION_LIMITS.ALAMAT_MAX}
          value={value.alamat}
          onChange={(e) => updateField('alamat', e.target.value)}
          placeholder="Contoh: Jl. Ketintang Baru No. 12, Gayungan, Surabaya"
          className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-xl focus:bg-white focus:outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/15 transition-all"
        />
      </div>
    </div>
  );
}
