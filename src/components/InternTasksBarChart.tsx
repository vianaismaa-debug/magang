import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3 } from 'lucide-react';
import type { InternProfile } from '../types';

export interface InternRecapDatum {
  intern: InternProfile;
  totalTugas: number;
  selesai: number;
  disetujui: number;
  prosesRevisi: number;
  progressPct: number;
}

interface InternTasksBarChartProps {
  recaps: InternRecapDatum[];
  loading: boolean;
  periodLabel: string;
  selectedInternUid: string;
  onSelectIntern: (uid: string) => void;
}

interface ChartPoint {
  uid: string;
  shortName: string;
  fullName: string;
  asalSekolah: string;
  posisiPenempatan: string;
  selesai: number;
  prosesRevisi: number;
  totalTugas: number;
  progressPct: number;
}

type ChartMode = 'selesai' | 'perbandingan';

function formatShortName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/);
  if (parts.length <= 1) return fullName.slice(0, 14);
  const first = parts[0];
  const secondInitial = parts[1] ? `${parts[1][0]}.` : '';
  const combined = `${first} ${secondInitial}`.trim();
  return combined.length > 16 ? `${combined.slice(0, 14)}…` : combined;
}

function CustomTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ payload: ChartPoint }>;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0].payload;

  return (
    <div className="bg-white/95 backdrop-blur-md border border-slate-200 rounded-xl p-3.5 shadow-lg text-xs max-w-xs">
      <p className="font-bold text-slate-900 font-display text-sm">{item.fullName}</p>
      <p className="text-slate-500 mt-0.5">
        {item.asalSekolah} · {item.posisiPenempatan}
      </p>
      <div className="mt-2.5 pt-2.5 border-t border-slate-100 space-y-1.5 font-mono tabular-nums">
        <div className="flex items-center justify-between gap-4">
          <span className="text-slate-600 font-sans">Tugas Selesai &amp; Disetujui</span>
          <span className="font-semibold text-sky-700">{item.selesai}</span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-slate-600 font-sans">Proses / Revisi</span>
          <span className="font-semibold text-amber-700">{item.prosesRevisi}</span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-slate-600 font-sans">Total Tugas</span>
          <span className="font-semibold text-slate-900">
            {item.totalTugas} ({item.progressPct}%)
          </span>
        </div>
      </div>
    </div>
  );
}

export function InternTasksBarChart({
  recaps,
  loading,
  periodLabel,
  selectedInternUid,
  onSelectIntern,
}: InternTasksBarChartProps) {
  const [chartMode, setChartMode] = useState<ChartMode>('selesai');

  const chartData = useMemo<ChartPoint[]>(() => {
    return [...recaps]
      .sort((a, b) => b.selesai - a.selesai || b.totalTugas - a.totalTugas)
      .map((r) => ({
        uid: r.intern.uid,
        shortName: formatShortName(r.intern.nama),
        fullName: r.intern.nama,
        asalSekolah: r.intern.asalSekolah,
        posisiPenempatan: r.intern.posisiPenempatan,
        selesai: r.selesai,
        prosesRevisi: r.prosesRevisi,
        totalTugas: r.totalTugas,
        progressPct: r.progressPct,
      }));
  }, [recaps]);

  const totalCompleted = useMemo(
    () => chartData.reduce((acc, d) => acc + d.selesai, 0),
    [chartData]
  );

  return (
    <section className="surface-card rounded-2xl p-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-sky-50 text-sky-700 flex items-center justify-center shrink-0 mt-0.5">
            <BarChart3 className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900 font-display">
              Statistik Tugas Diselesaikan Per Adik Magang
            </h2>
            <p className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
              {periodLabel} · {totalCompleted} tugas selesai dari {chartData.length} adik magang
            </p>
          </div>
        </div>

        <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-xl self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setChartMode('selesai')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-lg transition-all whitespace-nowrap cursor-pointer ${
              chartMode === 'selesai'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Tugas Selesai
          </button>
          <button
            type="button"
            onClick={() => setChartMode('perbandingan')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-lg transition-all whitespace-nowrap cursor-pointer ${
              chartMode === 'perbandingan'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Selesai vs Proses
          </button>
        </div>
      </div>

      {loading ? (
        <div className="h-[300px] bg-slate-50 border border-slate-100 rounded-xl animate-pulse" />
      ) : chartData.length === 0 ? (
        <div className="h-[240px] flex flex-col items-center justify-center text-center border border-dashed border-slate-200 rounded-xl p-6 bg-slate-50/50">
          <p className="text-sm font-semibold text-slate-700 mb-1">
            Belum ada data statistik untuk ditampilkan
          </p>
          <p className="text-xs text-slate-500">
            Grafik akan otomatis muncul setelah ada adik magang terdaftar dan mengerjakan tugas.
          </p>
        </div>
      ) : (
        <div className="w-full h-[320px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={chartData}
              margin={{ top: 10, right: 16, left: -12, bottom: 16 }}
              barCategoryGap="24%"
            >
              <defs>
                <linearGradient id="skyBarGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#0EA5E9" />
                  <stop offset="100%" stopColor="#0369A1" />
                </linearGradient>
                <linearGradient id="skyBarMutedGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#BAE6FD" />
                  <stop offset="100%" stopColor="#E0F2FE" />
                </linearGradient>
                <linearGradient id="amberBarGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#FBBF24" />
                  <stop offset="100%" stopColor="#D97706" />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
              <XAxis
                dataKey="shortName"
                tick={{ fill: '#475569', fontSize: 12 }}
                axisLine={{ stroke: '#CBD5E1' }}
                tickLine={false}
                interval={0}
                angle={chartData.length > 7 ? -20 : 0}
                textAnchor={chartData.length > 7 ? 'end' : 'middle'}
                height={chartData.length > 7 ? 56 : 36}
              />
              <YAxis
                allowDecimals={false}
                tick={{ fill: '#64748B', fontSize: 12 }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                cursor={{ fill: 'rgba(241, 245, 249, 0.7)' }}
                content={<CustomTooltip />}
              />
              {chartMode === 'perbandingan' && (
                <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
              )}
              <Bar
                dataKey="selesai"
                name="Selesai & Disetujui"
                fill="url(#skyBarGrad)"
                radius={[8, 8, 0, 0]}
                maxBarSize={48}
                onClick={(entry) => {
                  const uid = (entry as unknown as { uid?: string })?.uid;
                  if (uid) {
                    onSelectIntern(selectedInternUid === uid ? 'semua' : uid);
                  }
                }}
                className="cursor-pointer"
              >
                {chartData.map((entry) => (
                  <Cell
                    key={entry.uid}
                    fill={
                      selectedInternUid === 'semua' || selectedInternUid === entry.uid
                        ? 'url(#skyBarGrad)'
                        : 'url(#skyBarMutedGrad)'
                    }
                  />
                ))}
              </Bar>
              {chartMode === 'perbandingan' && (
                <Bar
                  dataKey="prosesRevisi"
                  name="Proses / Revisi"
                  fill="url(#amberBarGrad)"
                  radius={[8, 8, 0, 0]}
                  maxBarSize={48}
                  onClick={(entry) => {
                    const uid = (entry as unknown as { uid?: string })?.uid;
                    if (uid) {
                      onSelectIntern(selectedInternUid === uid ? 'semua' : uid);
                    }
                  }}
                  className="cursor-pointer"
                />
              )}
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}
