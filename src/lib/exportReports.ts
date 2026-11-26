import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { AttendanceRecord, InternProfile, TaskItem } from '../types';
import { formatIndonesianDate, getStatusLabel, todayWibDate } from './validation';

export interface ReportExportPayload {
  tasks: TaskItem[];
  attendances: AttendanceRecord[];
  interns: InternProfile[];
  periodLabel: string;
}

interface InternSummaryRow {
  nama: string;
  asalSekolah: string;
  posisiPenempatan: string;
  totalTugas: number;
  tugasSelesai: number;
  tugasProsesRevisi: number;
  hadir: number;
  izin: number;
  sakit: number;
}

function buildInternSummaries(payload: ReportExportPayload): InternSummaryRow[] {
  const map = new Map<string, InternSummaryRow>();

  for (const intern of payload.interns) {
    map.set(intern.uid, {
      nama: intern.nama,
      asalSekolah: intern.asalSekolah,
      posisiPenempatan: intern.posisiPenempatan,
      totalTugas: 0,
      tugasSelesai: 0,
      tugasProsesRevisi: 0,
      hadir: 0,
      izin: 0,
      sakit: 0,
    });
  }

  for (const task of payload.tasks) {
    const existing = map.get(task.internUid) || {
      nama: task.internNama,
      asalSekolah: task.asalSekolah,
      posisiPenempatan: task.posisiPenempatan,
      totalTugas: 0,
      tugasSelesai: 0,
      tugasProsesRevisi: 0,
      hadir: 0,
      izin: 0,
      sakit: 0,
    };
    existing.totalTugas += 1;
    if (task.status === 'selesai' || task.status === 'disetujui') {
      existing.tugasSelesai += 1;
    } else {
      existing.tugasProsesRevisi += 1;
    }
    map.set(task.internUid, existing);
  }

  for (const att of payload.attendances) {
    const existing = map.get(att.internUid) || {
      nama: att.internNama,
      asalSekolah: att.asalSekolah,
      posisiPenempatan: att.posisiPenempatan,
      totalTugas: 0,
      tugasSelesai: 0,
      tugasProsesRevisi: 0,
      hadir: 0,
      izin: 0,
      sakit: 0,
    };
    if (att.statusKehadiran === 'Hadir') existing.hadir += 1;
    if (att.statusKehadiran === 'Izin') existing.izin += 1;
    if (att.statusKehadiran === 'Sakit') existing.sakit += 1;
    map.set(att.internUid, existing);
  }

  return Array.from(map.values()).sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
}

export function exportToExcel(payload: ReportExportPayload): void {
  const wb = XLSX.utils.book_new();
  const dateStamp = todayWibDate();

  const taskRows = payload.tasks.map((t, idx) => ({
    No: idx + 1,
    Tanggal: t.tanggalTugas,
    'Nama Adik Magang': t.internNama,
    'Asal Sekolah / Universitas': t.asalSekolah,
    'Posisi Penempatan': t.posisiPenempatan,
    'Judul Tugas': t.judulTugas,
    Kategori: t.kategori,
    'Link Canva': t.linkCanva || '-',
    Status: getStatusLabel(t.status),
    'Catatan Admin Humas': t.catatanAdmin || '-',
    Deskripsi: t.deskripsi || '-',
  }));

  const attendanceRows = payload.attendances.map((a, idx) => ({
    No: idx + 1,
    Tanggal: a.tanggal,
    'Nama Adik Magang': a.internNama,
    'Asal Sekolah / Universitas': a.asalSekolah,
    'Posisi Penempatan': a.posisiPenempatan,
    'Status Kehadiran': a.statusKehadiran,
    'Jam Masuk': a.jamMasuk || '-',
    'Jam Pulang': a.jamPulang || '-',
    Catatan: a.catatan || '-',
  }));

  const internMap = new Map(payload.interns.map((i) => [i.uid, i]));
  const summaryRows = buildInternSummaries(payload).map((s, idx) => {
    const profile = Array.from(internMap.values()).find((i) => i.nama === s.nama);
    const periode =
      profile?.periodeMulai || profile?.periodeSelesai
        ? `${profile?.periodeMulai || '?'} s.d. ${profile?.periodeSelesai || '?'}`
        : '-';
    return {
      No: idx + 1,
      'Nama Adik Magang': s.nama,
      'NIM / NIS': profile?.nimNis || '-',
      'Asal Sekolah / Universitas': s.asalSekolah,
      'Jurusan / Program Studi': profile?.jurusan || '-',
      'Posisi Penempatan': s.posisiPenempatan,
      'No. HP / WhatsApp': profile?.noHp || '-',
      'Periode Magang': periode,
      'Total Tugas': s.totalTugas,
      'Tugas Selesai / Disetujui': s.tugasSelesai,
      'Proses / Revisi': s.tugasProsesRevisi,
      'Jumlah Hadir': s.hadir,
      'Jumlah Izin': s.izin,
      'Jumlah Sakit': s.sakit,
    };
  });

  const wsTasks = XLSX.utils.json_to_sheet(
    taskRows.length > 0
      ? taskRows
      : [{ Info: 'Belum ada data tugas pada periode filter ini.' }]
  );
  wsTasks['!cols'] = [
    { wch: 5 },
    { wch: 12 },
    { wch: 24 },
    { wch: 26 },
    { wch: 24 },
    { wch: 32 },
    { wch: 22 },
    { wch: 38 },
    { wch: 22 },
    { wch: 28 },
    { wch: 36 },
  ];

  const wsAttendance = XLSX.utils.json_to_sheet(
    attendanceRows.length > 0
      ? attendanceRows
      : [{ Info: 'Belum ada data kehadiran pada periode filter ini.' }]
  );
  wsAttendance['!cols'] = [
    { wch: 5 },
    { wch: 12 },
    { wch: 24 },
    { wch: 26 },
    { wch: 24 },
    { wch: 16 },
    { wch: 12 },
    { wch: 12 },
    { wch: 32 },
  ];

  const wsSummary = XLSX.utils.json_to_sheet(
    summaryRows.length > 0
      ? summaryRows
      : [{ Info: 'Belum ada data ringkasan magang.' }]
  );
  wsSummary['!cols'] = [
    { wch: 5 },
    { wch: 24 },
    { wch: 26 },
    { wch: 24 },
    { wch: 13 },
    { wch: 22 },
    { wch: 16 },
    { wch: 13 },
    { wch: 12 },
    { wch: 13 },
  ];

  XLSX.utils.book_append_sheet(wb, wsTasks, 'Rekap Tugas');
  XLSX.utils.book_append_sheet(wb, wsAttendance, 'Absensi Harian');
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Ringkasan Magang');

  XLSX.writeFile(wb, `Laporan_Magang_IKP_Kominfo_Jatim_${dateStamp}.xlsx`);
}

export function exportToPdf(payload: ReportExportPayload): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const dateStamp = todayWibDate();
  const summaries = buildInternSummaries(payload);

  // Kop / Header Laporan Resmi
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, 297, 26, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text('PEMERINTAH PROVINSI JAWA TIMUR · DINAS KOMUNIKASI DAN INFORMATIKA', 14, 11);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(203, 213, 225);
  doc.text('Laporan Rekap Tugas & Kehadiran Magang — Bidang Informasi dan Komunikasi Publik (IKP)', 14, 18);

  // Metadata Periode & Ringkasan
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(9.5);
  doc.text(`Periode Laporan: ${payload.periodLabel}`, 14, 34);
  doc.text(`Tanggal Cetak: ${formatIndonesianDate(dateStamp)} (WIB)`, 14, 39.5);

  const completedTasks = payload.tasks.filter(
    (t) => t.status === 'selesai' || t.status === 'disetujui'
  ).length;
  const totalHadir = payload.attendances.filter((a) => a.statusKehadiran === 'Hadir').length;

  doc.setFont('helvetica', 'bold');
  doc.text(
    `Ringkasan: ${summaries.length} Adik Magang  |  ${payload.tasks.length} Total Tugas (${completedTasks} Selesai/Disetujui)  |  ${totalHadir} Catatan Hadir`,
    14,
    46
  );

  // Tabel 1: Ringkasan Progres Per Anak Magang
  doc.setFontSize(10.5);
  doc.text('1. Rekap Progres Per Adik Magang', 14, 54);

  autoTable(doc, {
    startY: 57,
    theme: 'grid',
    headStyles: { fillColor: [2, 132, 199], textColor: 255, fontSize: 8.5 },
    bodyStyles: { fontSize: 8, textColor: [15, 23, 42] },
    head: [
      [
        'No',
        'Nama Adik Magang',
        'Asal Sekolah / Univ',
        'Posisi Penempatan',
        'Total Tugas',
        'Selesai/Disetujui',
        'Proses/Revisi',
        'Hadir',
        'Izin',
        'Sakit',
      ],
    ],
    body:
      summaries.length > 0
        ? summaries.map((s, i) => [
            i + 1,
            s.nama,
            s.asalSekolah,
            s.posisiPenempatan,
            s.totalTugas,
            s.tugasSelesai,
            s.tugasProsesRevisi,
            s.hadir,
            s.izin,
            s.sakit,
          ])
        : [['-', 'Belum ada data magang pada periode ini', '-', '-', 0, 0, 0, 0, 0, 0]],
  });

  // Tabel 2: Daftar Tugas & Link Canva
  const afterSummaryY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 90;
  let nextY = afterSummaryY + 10;
  if (nextY > 170) {
    doc.addPage();
    nextY = 18;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text('2. Daftar Tugas & Tautan Canva', 14, nextY);

  autoTable(doc, {
    startY: nextY + 3,
    theme: 'grid',
    headStyles: { fillColor: [15, 23, 42], textColor: 255, fontSize: 8 },
    bodyStyles: { fontSize: 7.5, textColor: [15, 23, 42] },
    columnStyles: {
      5: { cellWidth: 68 },
    },
    head: [
      ['No', 'Tanggal', 'Nama Magang', 'Judul Tugas', 'Kategori', 'Link Canva', 'Status'],
    ],
    body:
      payload.tasks.length > 0
        ? payload.tasks.map((t, i) => [
            i + 1,
            t.tanggalTugas,
            `${t.internNama}\n(${t.posisiPenempatan})`,
            t.judulTugas,
            t.kategori,
            t.linkCanva || '-',
            getStatusLabel(t.status),
          ])
        : [['-', '-', 'Belum ada tugas pada periode ini', '-', '-', '-', '-']],
  });

  // Tabel 3: Rekap Absensi Harian
  const afterTasksY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 120;
  let attY = afterTasksY + 10;
  if (attY > 170) {
    doc.addPage();
    attY = 18;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text('3. Rekap Absensi Harian', 14, attY);

  autoTable(doc, {
    startY: attY + 3,
    theme: 'grid',
    headStyles: { fillColor: [30, 41, 59], textColor: 255, fontSize: 8 },
    bodyStyles: { fontSize: 7.5, textColor: [15, 23, 42] },
    head: [
      ['No', 'Tanggal', 'Nama Magang', 'Asal Sekolah/Univ', 'Status', 'Jam Masuk', 'Jam Pulang', 'Catatan'],
    ],
    body:
      payload.attendances.length > 0
        ? payload.attendances.map((a, i) => [
            i + 1,
            a.tanggal,
            a.internNama,
            a.asalSekolah,
            a.statusKehadiran,
            a.jamMasuk || '-',
            a.jamPulang || '-',
            a.catatan || '-',
          ])
        : [['-', '-', 'Belum ada catatan absensi pada periode ini', '-', '-', '-', '-', '-']],
  });

  // Footer tanda tangan + nomor halaman
  const pageCount = doc.getNumberOfPages();
  for (let p = 1; p <= pageCount; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `SiMagang IKP · Dinas Komunikasi dan Informatika Provinsi Jawa Timur`,
      14,
      202
    );
    doc.text(`Halaman ${p} dari ${pageCount}`, 283, 202, { align: 'right' });
  }

  doc.save(`Laporan_Magang_IKP_Kominfo_Jatim_${dateStamp}.pdf`);
}
