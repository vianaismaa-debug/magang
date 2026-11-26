import { VALIDATION_LIMITS } from '../types';

export function todayWibDate(): string {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(new Date());
}

export function nowWibTime(): string {
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  return formatter.format(new Date());
}

export function formatIndonesianDate(dateStr: string): string {
  if (!VALIDATION_LIMITS.DATE_REGEX.test(dateStr)) return dateStr;
  const [y, m, d] = dateStr.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}

export function clampText(value: string, maxLength: number): string {
  return value.trim().slice(0, maxLength);
}

export function sanitizeExternalUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.length > VALIDATION_LIMITS.LINK_MAX) return '';
  if (!VALIDATION_LIMITS.HTTP_URL_REGEX.test(trimmed)) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}

export function validateInternProfileInput(input: {
  nama: string;
  email?: string;
  asalSekolah: string;
  posisiPenempatan: string;
  noHp?: string;
  nimNis?: string;
  jurusan?: string;
  periodeMulai?: string;
  periodeSelesai?: string;
  alamat?: string;
}): string | null {
  const nama = input.nama.trim();
  const asalSekolah = input.asalSekolah.trim();
  const posisiPenempatan = input.posisiPenempatan.trim();

  if (nama.length < VALIDATION_LIMITS.NAMA_MIN || nama.length > VALIDATION_LIMITS.NAMA_MAX) {
    return `Nama lengkap harus ${VALIDATION_LIMITS.NAMA_MIN}–${VALIDATION_LIMITS.NAMA_MAX} karakter.`;
  }
  if (input.email !== undefined) {
    const email = input.email.trim();
    if (email.length < 3 || email.length > VALIDATION_LIMITS.EMAIL_MAX || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return 'Format alamat email tidak valid.';
    }
  }
  if (
    asalSekolah.length < VALIDATION_LIMITS.SEKOLAH_MIN ||
    asalSekolah.length > VALIDATION_LIMITS.SEKOLAH_MAX
  ) {
    return `Asal sekolah/universitas harus ${VALIDATION_LIMITS.SEKOLAH_MIN}–${VALIDATION_LIMITS.SEKOLAH_MAX} karakter.`;
  }
  if (
    posisiPenempatan.length < VALIDATION_LIMITS.POSISI_MIN ||
    posisiPenempatan.length > VALIDATION_LIMITS.POSISI_MAX
  ) {
    return `Posisi penempatan harus ${VALIDATION_LIMITS.POSISI_MIN}–${VALIDATION_LIMITS.POSISI_MAX} karakter.`;
  }
  if (input.noHp && input.noHp.trim().length > VALIDATION_LIMITS.NO_HP_MAX) {
    return `Nomor HP/WhatsApp maksimal ${VALIDATION_LIMITS.NO_HP_MAX} karakter.`;
  }
  if (input.nimNis && input.nimNis.trim().length > VALIDATION_LIMITS.NIM_MAX) {
    return `NIM/NIS maksimal ${VALIDATION_LIMITS.NIM_MAX} karakter.`;
  }
  if (input.jurusan && input.jurusan.trim().length > VALIDATION_LIMITS.JURUSAN_MAX) {
    return `Jurusan/Program Studi maksimal ${VALIDATION_LIMITS.JURUSAN_MAX} karakter.`;
  }
  if (input.periodeMulai && !VALIDATION_LIMITS.DATE_REGEX.test(input.periodeMulai.trim())) {
    return 'Format tanggal mulai magang tidak valid.';
  }
  if (input.periodeSelesai && !VALIDATION_LIMITS.DATE_REGEX.test(input.periodeSelesai.trim())) {
    return 'Format tanggal selesai magang tidak valid.';
  }
  if (
    input.periodeMulai &&
    input.periodeSelesai &&
    input.periodeSelesai.trim() < input.periodeMulai.trim()
  ) {
    return 'Tanggal selesai magang tidak boleh lebih awal dari tanggal mulai.';
  }
  if (input.alamat && input.alamat.trim().length > VALIDATION_LIMITS.ALAMAT_MAX) {
    return `Alamat maksimal ${VALIDATION_LIMITS.ALAMAT_MAX} karakter.`;
  }
  return null;
}

export function validateTaskInput(input: {
  judulTugas: string;
  kategori: string;
  linkCanva: string;
  tanggalTugas: string;
  deskripsi: string;
}): string | null {
  const judul = input.judulTugas.trim();
  const kategori = input.kategori.trim();
  const link = input.linkCanva.trim();
  const tanggal = input.tanggalTugas.trim();
  const deskripsi = input.deskripsi.trim();

  if (judul.length < VALIDATION_LIMITS.JUDUL_MIN || judul.length > VALIDATION_LIMITS.JUDUL_MAX) {
    return `Judul tugas harus ${VALIDATION_LIMITS.JUDUL_MIN}–${VALIDATION_LIMITS.JUDUL_MAX} karakter.`;
  }
  if (
    kategori.length < VALIDATION_LIMITS.KATEGORI_MIN ||
    kategori.length > VALIDATION_LIMITS.KATEGORI_MAX
  ) {
    return `Kategori tugas harus ${VALIDATION_LIMITS.KATEGORI_MIN}–${VALIDATION_LIMITS.KATEGORI_MAX} karakter.`;
  }
  if (!VALIDATION_LIMITS.DATE_REGEX.test(tanggal)) {
    return 'Format tanggal tugas tidak valid (YYYY-MM-DD).';
  }
  if (deskripsi.length > VALIDATION_LIMITS.DESKRIPSI_MAX) {
    return `Deskripsi maksimal ${VALIDATION_LIMITS.DESKRIPSI_MAX} karakter.`;
  }
  if (link) {
    if (link.length > VALIDATION_LIMITS.LINK_MAX) {
      return `Link Canva maksimal ${VALIDATION_LIMITS.LINK_MAX} karakter.`;
    }
    if (!sanitizeExternalUrl(link)) {
      return 'Tautan Canva harus diawali dengan https:// atau http:// yang valid.';
    }
  }
  return null;
}

export function getStatusLabel(status: string): string {
  switch (status) {
    case 'proses':
      return 'Sedang Dikerjakan';
    case 'selesai':
      return 'Selesai (Menunggu Tinjauan)';
    case 'revisi':
      return 'Perlu Revisi';
    case 'disetujui':
      return 'Disetujui Humas';
    default:
      return status;
  }
}
