import { AlertCircle, CheckCircle2, Clock3, ShieldCheck } from 'lucide-react';
import type { AttendanceStatus, TaskStatus } from '../types';

export function TaskStatusText({ status }: { status: TaskStatus }) {
  switch (status) {
    case 'proses':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 whitespace-nowrap">
          <Clock3 className="w-3.5 h-3.5 shrink-0" />
          Sedang Dikerjakan
        </span>
      );
    case 'selesai':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-700 whitespace-nowrap">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          Selesai · Menunggu Tinjauan
        </span>
      );
    case 'revisi':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-red-700 whitespace-nowrap">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          Perlu Revisi
        </span>
      );
    case 'disetujui':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 whitespace-nowrap">
          <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
          Disetujui Humas
        </span>
      );
  }
}

export function AttendanceStatusText({ status }: { status: AttendanceStatus }) {
  switch (status) {
    case 'Hadir':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 whitespace-nowrap">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          Hadir
        </span>
      );
    case 'Izin':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 whitespace-nowrap">
          <Clock3 className="w-3.5 h-3.5 shrink-0" />
          Izin
        </span>
      );
    case 'Sakit':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-red-700 whitespace-nowrap">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          Sakit
        </span>
      );
  }
}
