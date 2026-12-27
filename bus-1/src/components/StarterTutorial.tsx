import { useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Sparkles,
  X,
} from 'lucide-react';
import { ActiveTab, GameStateSnapshot } from '../game/types';

export type FleetSubTab = 'garasi' | 'dealer';

export type TutorialStepId =
  | 'buy-bus'
  | 'hire-driver'
  | 'assign-driver'
  | 'assign-route'
  | 'first-trip'
  | 'done';

export interface TutorialStepInfo {
  id: Exclude<TutorialStepId, 'done'>;
  number: number;
  shortLabel: string;
  title: string;
  instruction: string;
  targetTab: ActiveTab;
  targetFleetSubTab?: FleetSubTab;
  ctaLabel: string;
  done: boolean;
}

export function getTutorialStatus(state: GameStateSnapshot): {
  steps: TutorialStepInfo[];
  currentStepId: TutorialStepId;
  activeStep: TutorialStepInfo | null;
  completedCount: number;
} {
  const hasBus = state.buses.length >= 1;
  const hasDriver = state.drivers.length >= 1;
  const hasDriverAssigned = state.buses.some((b) => Boolean(b.driverId));
  const hasRouteAssigned = state.buses.some((b) => Boolean(b.routeId));
  const hasTripDone = state.totalTrips >= 1;

  const steps: TutorialStepInfo[] = [
    {
      id: 'buy-bus',
      number: 1,
      shortLabel: 'Beli Bus',
      title: 'Beli bus pertama Anda di Dealer',
      instruction:
        'Klik tombol "Beli Unit" pada bus Ekonomi (Rp 1,25 M) atau Eksekutif HDD (Rp 1,75 M) yang bertanda Disarankan Pemula agar sisa modal cukup untuk sopir & solar.',
      targetTab: 'armada',
      targetFleetSubTab: 'dealer',
      ctaLabel: 'Ke Dealer Bus',
      done: hasBus,
    },
    {
      id: 'hire-driver',
      number: 2,
      shortLabel: 'Rekrut Sopir',
      title: 'Rekrut 1 sopir di tab Karyawan',
      instruction:
        'Klik tombol biru "Rekrut" yang menyala pada daftar Bursa Rekrutmen di sebelah kanan. Disarankan pilih Pak Agus atau Mas Riko untuk hemat biaya awal.',
      targetTab: 'karyawan',
      ctaLabel: 'Ke Tab Karyawan',
      done: hasDriver,
    },
    {
      id: 'assign-driver',
      number: 3,
      shortLabel: 'Pasang Sopir',
      title: 'Pasangkan sopir ke bus pertama',
      instruction:
        'Scroll sedikit ke bawah ke bagian "Sopir Ditugaskan", atau klik tombol "Pasang Otomatis" yang menyala agar sopir langsung masuk ke bus Anda.',
      targetTab: 'armada',
      targetFleetSubTab: 'garasi',
      ctaLabel: 'Ke Garasi Bus',
      done: hasDriverAssigned,
    },
    {
      id: 'assign-route',
      number: 4,
      shortLabel: 'Pilih Rute',
      title: `Berangkatkan bus dari cabang ${
        state.cities.find((c) => c.id === state.homeCityId)?.name ?? 'Anda'
      }`,
      instruction:
        'Buka Peta Operasi dan klik "+ Buat Rute di Peta" untuk memilih kota tujuan bebas dari cabang Anda, atau pilih rute yang terhubung di tab Rute.',
      targetTab: 'peta',
      ctaLabel: 'Ke Peta Operasi',
      done: hasRouteAssigned,
    },
    {
      id: 'first-trip',
      number: 5,
      shortLabel: 'Pantau Trip',
      title: 'Pantau GPS bus sampai tiba di tujuan',
      instruction:
        'Bus Anda sudah jalan! Klik kartu bus di bawah peta untuk melihat lokasi langsung, kecepatan, sisa BBM, dan tunggu hingga trip pertama selesai menghasilkan uang.',
      targetTab: 'peta',
      ctaLabel: 'Ke Peta Operasi',
      done: hasTripDone,
    },
  ];

  const activeStep = steps.find((s) => !s.done) ?? null;
  const completedCount = steps.filter((s) => s.done).length;
  return {
    steps,
    currentStepId: activeStep ? activeStep.id : 'done',
    activeStep,
    completedCount,
  };
}

interface StarterTutorialProps {
  state: GameStateSnapshot;
  activeTab: ActiveTab;
  fleetSubTab: FleetSubTab;
  onNavigate: (tab: ActiveTab, fleetSubTab?: FleetSubTab) => void;
  onDismiss: () => void;
  onQuickAction?: () => void;
  quickActionLabel?: string;
}

export function StarterTutorial({
  state,
  activeTab,
  fleetSubTab,
  onNavigate,
  onDismiss,
  onQuickAction,
  quickActionLabel,
}: StarterTutorialProps) {
  const [showAllSteps, setShowAllSteps] = useState(false);

  const { steps, activeStep, completedCount } = useMemo(() => getTutorialStatus(state), [state]);
  const allDone = !activeStep;
  const progressPct = Math.round((completedCount / steps.length) * 100);

  const isAlreadyOnTarget =
    activeStep &&
    activeTab === activeStep.targetTab &&
    (!activeStep.targetFleetSubTab || fleetSubTab === activeStep.targetFleetSubTab);

  return (
    <section
      aria-label="Petunjuk langkah awal"
      className="mb-4 bg-white border-2 border-[#0369A1]/40 rounded-xl shadow-xs overflow-hidden"
    >
      {/* Strip Fokus Utama 1 Baris (Mudah dibaca, tidak membingungkan) */}
      <div className="px-4 py-3 bg-[#E0F2FE]/55 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0 flex-1">
          <div className="w-8 h-8 rounded-lg bg-[#0369A1] text-white flex items-center justify-center shrink-0 font-mono text-sm font-bold mt-0.5">
            {allDone ? <Sparkles className="w-4 h-4" /> : activeStep.number}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[10.5px] font-bold uppercase tracking-wide text-[#0369A1]">
                {allDone
                  ? 'Semua Langkah Selesai'
                  : `Petunjuk Langkah ${activeStep.number} dari ${steps.length}`}
              </span>
              <span className="hidden sm:inline-flex items-center gap-1 text-[10.5px] text-slate-500">
                {steps.map((s) => (
                  <span
                    key={s.id}
                    className={`inline-block h-1.5 w-4 rounded-full ${
                      s.done
                        ? 'bg-[#15803D]'
                        : activeStep?.id === s.id
                        ? 'bg-[#0369A1]'
                        : 'bg-slate-300'
                    }`}
                    title={`${s.number}. ${s.shortLabel}`}
                  />
                ))}
              </span>
            </div>

            {allDone ? (
              <p className="text-xs text-slate-800 mt-0.5 leading-relaxed">
                <strong>Mantap!</strong> Bus pertama Anda sudah menghasilkan pendapatan. Kumpulkan
                laba untuk beli bus tambahan, upgrade komponen, dan buka rute luar Jawa.
              </p>
            ) : (
              <>
                <div className="text-sm font-bold text-slate-900 mt-0.5">{activeStep.title}</div>
                <p className="text-xs text-slate-700 mt-0.5 leading-relaxed">
                  {activeStep.instruction}
                </p>
              </>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          {allDone ? (
            <button
              type="button"
              onClick={onDismiss}
              className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#15803D] text-white hover:bg-[#166534] whitespace-nowrap"
            >
              Selesai &amp; Tutup
            </button>
          ) : isAlreadyOnTarget ? (
            onQuickAction && quickActionLabel ? (
              <button
                type="button"
                onClick={onQuickAction}
                className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#0369A1] text-white hover:bg-[#075985] flex items-center gap-1.5 whitespace-nowrap animate-guide-ring"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {quickActionLabel}
              </button>
            ) : (
              <span className="px-3 py-1.5 text-[11px] font-semibold rounded-lg bg-white border border-[#0369A1]/40 text-[#0369A1] whitespace-nowrap">
                👇 Ikuti kotak biru menyala di bawah
              </span>
            )
          ) : (
            <button
              type="button"
              onClick={() => onNavigate(activeStep.targetTab, activeStep.targetFleetSubTab)}
              className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#0369A1] text-white hover:bg-[#075985] flex items-center gap-1.5 whitespace-nowrap animate-guide-ring"
            >
              {activeStep.ctaLabel}
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowAllSteps((v) => !v)}
            className="px-2.5 py-2 text-[11px] font-medium text-slate-600 hover:text-slate-900 hover:bg-white/70 rounded-lg flex items-center gap-1 whitespace-nowrap"
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Daftar</span>
            {showAllSteps ? (
              <ChevronUp className="w-3.5 h-3.5" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" />
            )}
          </button>

          <button
            type="button"
            onClick={onDismiss}
            className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-white/70 rounded-lg"
            title="Tutup petunjuk (bisa dibuka lagi dari tombol Panduan di atas)"
            aria-label="Tutup petunjuk"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Progress Bar Tipis */}
      <div className="w-full h-1 bg-sky-100">
        <div
          className="h-full bg-[#0369A1] transition-all duration-300"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      {/* Daftar Ringkas 5 Langkah (Opsional Expand) */}
      {showAllSteps && (
        <div className="px-4 py-3 bg-slate-50/70 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
          {steps.map((step) => {
            const isCurr = activeStep?.id === step.id;
            return (
              <button
                key={step.id}
                type="button"
                onClick={() => onNavigate(step.targetTab, step.targetFleetSubTab)}
                className={`text-left rounded-lg border px-3 py-2 flex items-center gap-2 transition-colors ${
                  step.done
                    ? 'bg-emerald-50/60 border-emerald-200 text-slate-500'
                    : isCurr
                    ? 'bg-white border-[#0369A1] text-slate-900'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                {step.done ? (
                  <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0" />
                ) : (
                  <span
                    className={`w-4 h-4 rounded-full text-[10px] font-bold font-mono flex items-center justify-center shrink-0 ${
                      isCurr ? 'bg-[#0369A1] text-white' : 'bg-slate-200 text-slate-600'
                    }`}
                  >
                    {step.number}
                  </span>
                )}
                <span className={`text-[11.5px] font-semibold truncate ${step.done ? 'line-through' : ''}`}>
                  {step.shortLabel}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
