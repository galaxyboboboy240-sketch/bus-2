import { useMemo, useState } from 'react';
import { Coffee, Search, UserPlus, Users } from 'lucide-react';
import {
  formatDriveDuration,
  formatRupiah,
  getBusLiveLocation,
  getRouteById,
  getStaminaStatus,
} from '../game/engine';
import { Driver, GameStateSnapshot } from '../game/types';
import type { TutorialStepId } from './StarterTutorial';

interface EmployeesViewProps {
  state: GameStateSnapshot;
  onHireDriver: (driverId: string) => void;
  onAssignDriver: (busId: string, driverId: string | null) => void;
  onAssignBackupDriver: (busId: string, driverId: string | null) => void;
  onReleaseDriver: (driverId: string) => void;
  onGoToFleetWorkshop: () => void;
  tutorialStep?: TutorialStepId | null;
}

type EmployeeFilter = 'semua' | 'bertugas' | 'standby' | 'lelah';

export function EmployeesView({
  state,
  onHireDriver,
  onAssignDriver,
  onAssignBackupDriver,
  onReleaseDriver,
  onGoToFleetWorkshop,
  tutorialStep = null,
}: EmployeesViewProps) {
  const [filter, setFilter] = useState<EmployeeFilter>('semua');
  const [candRank, setCandRank] = useState<'semua' | Driver['rank']>('semua');
  const [candQuery, setCandQuery] = useState('');
  const [candSort, setCandSort] = useState<'skill' | 'safety' | 'salary' | 'hire'>('skill');

  const summary = useMemo(() => {
    const count = state.drivers.length;
    const avgStamina =
      count > 0 ? Math.round(state.drivers.reduce((acc, d) => acc + d.stamina, 0) / count) : 0;
    const tiredCount = state.drivers.filter((d) => {
      const assignedBus = d.assignedBusId
        ? state.buses.find((b) => b.id === d.assignedBusId)
        : undefined;
      return (
        d.stamina < 50 ||
        (assignedBus?.status === 'istirahat' && assignedBus.driverId === d.id)
      );
    }).length;
    const totalSalary = state.drivers.reduce((acc, d) => acc + d.dailySalary, 0);
    return { count, avgStamina, tiredCount, totalSalary };
  }, [state.drivers, state.buses]);

  const filteredDrivers = useMemo(() => {
    return state.drivers.filter((d) => {
      const assignedBus = d.assignedBusId
        ? state.buses.find((b) => b.id === d.assignedBusId)
        : undefined;
      if (filter === 'bertugas') return Boolean(d.assignedBusId);
      if (filter === 'standby') return !d.assignedBusId;
      if (filter === 'lelah') {
        return (
          d.stamina < 50 ||
          (assignedBus?.status === 'istirahat' && assignedBus.driverId === d.id)
        );
      }
      return true;
    });
  }, [state.drivers, state.buses, filter]);

  const filteredCandidates = useMemo(() => {
    const q = candQuery.trim().toLowerCase();
    const list = state.availableDrivers.filter((c) => {
      if (candRank !== 'semua' && c.rank !== candRank) return false;
      if (!q) return true;
      return c.name.toLowerCase().includes(q) || c.rank.toLowerCase().includes(q);
    });
    return [...list].sort((a, b) => {
      if (candSort === 'safety') return b.safety - a.safety || b.skill - a.skill;
      if (candSort === 'salary') return a.dailySalary - b.dailySalary;
      if (candSort === 'hire') return a.hireCost - b.hireCost;
      return b.skill - a.skill || b.safety - a.safety;
    });
  }, [state.availableDrivers, candRank, candQuery, candSort]);

  const recommendedDriverId =
    state.availableDrivers.find((d) => d.id === 'drv-2' && state.cash >= d.hireCost)?.id ??
    state.availableDrivers.find((d) => state.cash >= d.hireCost)?.id;

  const avgStaminaMeta = getStaminaStatus(summary.avgStamina);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">Karyawan &amp; Sopir</h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Pantau stamina nyata, jam setir beruntun (aturan istirahat 4 jam), dan penugasan armada
            setiap sopir.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg text-xs">
          {(
            [
              { id: 'semua', label: `Semua (${state.drivers.length})` },
              {
                id: 'bertugas',
                label: `Bertugas (${state.drivers.filter((d) => d.assignedBusId).length})`,
              },
              {
                id: 'standby',
                label: `Standby (${state.drivers.filter((d) => !d.assignedBusId).length})`,
              },
              { id: 'lelah', label: `Perlu Istirahat (${summary.tiredCount})` },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setFilter(item.id)}
              className={`px-3 py-1.5 font-semibold rounded-md transition-colors whitespace-nowrap tabular-nums ${
                filter === item.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Ringkasan KPI Karyawan */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 tabular-nums">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Karyawan Aktif</div>
          <div className="font-mono text-xl font-bold text-slate-900 mt-1">{summary.count}</div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            {state.availableDrivers.length} pelamar tersedia
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Rata-rata Stamina</div>
          <div
            className={`font-mono text-xl font-bold mt-1 ${
              summary.count > 0 ? avgStaminaMeta.textClass : 'text-slate-400'
            }`}
          >
            {summary.count > 0 ? `${summary.avgStamina}%` : '—'}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            {summary.count > 0 ? `Kondisi ${avgStaminaMeta.label}` : 'Belum ada sopir'}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Lelah / Istirahat</div>
          <div
            className={`font-mono text-xl font-bold mt-1 ${
              summary.tiredCount > 0 ? 'text-[#B45309]' : 'text-[#15803D]'
            }`}
          >
            {summary.tiredCount}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Stamina &lt; 50% atau Rest Area</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Total Gaji Harian</div>
          <div className="font-mono text-xl font-bold text-slate-900 mt-1">
            {formatRupiah(summary.totalSalary, true)}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Dipotong otomatis tiap ganti hari</div>
        </div>
      </div>

      {/* Grid Utama: Daftar Karyawan & Bursa Rekrutmen */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-[#0369A1]" />
              <h3 className="text-sm font-semibold text-slate-900">Daftar Karyawan Aktif</h3>
            </div>
            <span className="text-xs font-mono text-slate-500 tabular-nums">
              {filteredDrivers.length} orang
            </span>
          </div>

          {state.drivers.length === 0 ? (
            <div className="p-8 text-center space-y-2">
              <p className="text-sm font-semibold text-slate-800">Belum ada karyawan aktif</p>
              <p className="text-xs text-slate-500 max-w-sm mx-auto leading-relaxed">
                Rekrut minimal 1 sopir dari daftar Bursa Rekrutmen di sebelah kanan untuk mulai
                mengoperasikan bus Anda.
              </p>
            </div>
          ) : filteredDrivers.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              Tidak ada karyawan pada filter ini.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {filteredDrivers.map((drv) => {
                const st = getStaminaStatus(drv.stamina);
                const contMin = drv.continuousDriveMinutes ?? 0;
                const dayMin = drv.dailyDriveMinutes ?? 0;
                const assignedBus = drv.assignedBusId
                  ? state.buses.find((b) => b.id === drv.assignedBusId)
                  : undefined;
                const isBackup = Boolean(assignedBus && assignedBus.backupDriverId === drv.id);
                const roleValue = assignedBus
                  ? `${isBackup ? 'backup' : 'primary'}:${assignedBus.id}`
                  : '';
                const route = assignedBus
                  ? getRouteById(assignedBus.routeId, state.customRoutes)
                  : undefined;
                const liveLoc = assignedBus ? getBusLiveLocation(assignedBus, route) : null;

                return (
                  <div
                    key={drv.id}
                    className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-slate-900">{drv.name}</span>
                        <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-slate-100 text-slate-700">
                          {drv.rank}
                        </span>
                        {assignedBus && (
                          <span
                            className={`text-[10.5px] font-semibold px-2 py-0.5 rounded-md border ${
                              isBackup
                                ? 'bg-indigo-50 text-indigo-800 border-indigo-200'
                                : 'bg-sky-50 text-[#0369A1] border-sky-200'
                            }`}
                          >
                            {isBackup ? 'Cadangan · Istirahat' : 'Utama · Kemudi'}
                          </span>
                        )}
                        {assignedBus?.status === 'istirahat' && !isBackup && (
                          <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-amber-50 text-[#B45309] border border-amber-200">
                            Istirahat Rest Area
                          </span>
                        )}
                      </div>

                      <div className="text-[11px] text-slate-500 tabular-nums">
                        Skill{' '}
                        <span className="font-mono font-semibold text-slate-800">{drv.skill}</span>{' '}
                        · Keamanan{' '}
                        <span className="font-mono font-semibold text-slate-800">{drv.safety}</span>{' '}
                        · Gaji{' '}
                        <span className="font-mono font-semibold text-slate-800">
                          {formatRupiah(drv.dailySalary, true)}
                        </span>
                        /hari
                      </div>

                      <div className="max-w-[340px] space-y-1 pt-0.5">
                        <div className="flex items-center justify-between text-[11px] tabular-nums">
                          <span className="text-slate-600 font-medium">Stamina</span>
                          <span className={`font-mono font-semibold ${st.textClass}`}>
                            {Math.round(drv.stamina)}% · {st.label}
                          </span>
                        </div>
                        <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className={`h-full transition-all duration-300 ${st.barClass}`}
                            style={{ width: `${Math.min(100, Math.round(drv.stamina))}%` }}
                          />
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-slate-500 tabular-nums">
                          <span>
                            Setir beruntun{' '}
                            <strong className="font-mono text-slate-700">
                              {formatDriveDuration(contMin)}
                            </strong>
                            /4j
                          </span>
                          <span>
                            Hari ini{' '}
                            <strong className="font-mono text-slate-700">
                              {formatDriveDuration(dayMin)}
                            </strong>
                          </span>
                        </div>
                      </div>

                      {assignedBus && liveLoc && (
                        <div className="text-[11px] text-slate-600">
                          Unit: <strong className="font-mono text-slate-900">{assignedBus.hullNumber}</strong>{' '}
                          ({liveLoc.statusTag} · {liveLoc.landmark})
                        </div>
                      )}
                    </div>

                    <div className="flex sm:flex-col items-center sm:items-end gap-2 shrink-0">
                      <select
                        value={roleValue}
                        onChange={(e) => {
                          const val = e.target.value;
                          if (!val) {
                            onReleaseDriver(drv.id);
                          } else if (val.startsWith('primary:')) {
                            onAssignDriver(val.slice(8), drv.id);
                          } else if (val.startsWith('backup:')) {
                            onAssignBackupDriver(val.slice(7), drv.id);
                          }
                        }}
                        aria-label={`Penugasan bus untuk ${drv.name}`}
                        className="px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900 max-w-[200px]"
                      >
                        <option value="">Standby di Pool (Istirahat)</option>
                        {state.buses.map((b) => (
                          <option key={`p-${b.id}`} value={`primary:${b.id}`}>
                            {b.hullNumber} · Utama
                          </option>
                        ))}
                        {state.buses.map((b) => (
                          <option key={`b-${b.id}`} value={`backup:${b.id}`}>
                            {b.hullNumber} · Cadangan
                          </option>
                        ))}
                      </select>

                      {drv.assignedBusId && (
                        <button
                          type="button"
                          onClick={() => onReleaseDriver(drv.id)}
                          className="px-2.5 py-1.5 text-[11px] font-semibold rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-amber-50 hover:border-amber-300 hover:text-[#B45309] flex items-center gap-1 transition-colors"
                          title="Tarik sopir ke pool agar stamina cepat pulih"
                        >
                          <Coffee className="w-3 h-3" />
                          Istirahatkan
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Bursa Rekrutmen */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <UserPlus className="w-4 h-4 text-[#0369A1]" />
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Bursa Rekrutmen Harian</h3>
                <p className="text-[10.5px] text-slate-500">Refresh 30 lamaran baru tiap ganti hari</p>
              </div>
            </div>
            <span className="font-mono text-xs text-slate-600 font-semibold tabular-nums shrink-0">
              {state.availableDrivers.length} pelamar
            </span>
          </div>

          {state.availableDrivers.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              Semua pelamar hari ini sudah direkrut. Lamaran baru (30 orang) akan masuk saat ganti
              hari.
            </div>
          ) : (
            <>
              <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/60 space-y-2">
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={candQuery}
                      onChange={(e) => setCandQuery(e.target.value)}
                      placeholder="Cari nama pelamar..."
                      className="w-full pl-8 pr-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400"
                    />
                  </div>
                  <select
                    value={candSort}
                    onChange={(e) =>
                      setCandSort(e.target.value as 'skill' | 'safety' | 'salary' | 'hire')
                    }
                    aria-label="Urutkan pelamar"
                    className="px-2 py-1.5 text-[11px] bg-white border border-slate-200 rounded-lg text-slate-800"
                  >
                    <option value="skill">Skill tertinggi</option>
                    <option value="safety">Keamanan</option>
                    <option value="salary">Gaji termurah</option>
                    <option value="hire">Biaya termurah</option>
                  </select>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(['semua', 'Senior', 'Reguler', 'Pemula'] as const).map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setCandRank(r)}
                      className={`px-2.5 py-1 text-[10.5px] font-semibold rounded-md border transition-colors ${
                        candRank === r
                          ? 'bg-[#0369A1] text-white border-[#0369A1]'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {r === 'semua' ? 'Semua' : r}
                    </button>
                  ))}
                  <span className="ml-auto text-[10.5px] font-mono text-slate-500 self-center tabular-nums">
                    {filteredCandidates.length} tampil
                  </span>
                </div>
              </div>

              {tutorialStep === 'hire-driver' && (
                <div className="px-5 py-2.5 bg-[#E0F2FE]/60 border-b border-sky-200 text-xs font-semibold text-[#0369A1]">
                  👇 Klik tombol Rekrut yang menyala untuk merekrut sopir pertama Anda.
                </div>
              )}

              {filteredCandidates.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">
                  Tidak ada pelamar yang sesuai filter.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 max-h-[560px] overflow-y-auto">
                  {filteredCandidates.map((cand) => {
                    const cantAfford = state.cash < cand.hireCost;
                    const isGuidedPick =
                      tutorialStep === 'hire-driver' && cand.id === recommendedDriverId;

                    return (
                      <div
                        key={cand.id}
                        className={`px-4 py-3 flex items-center justify-between gap-3 ${
                          isGuidedPick ? 'bg-[#E0F2FE]/40' : ''
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-900 truncate flex items-center gap-1.5">
                            <span>{cand.name}</span>
                            {isGuidedPick && (
                              <span className="text-[10px] font-bold text-[#0369A1]">
                                · Disarankan
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                            {cand.rank} · Skill {cand.skill} · Aman {cand.safety} · Stamina{' '}
                            {Math.round(cand.stamina)}%
                          </div>
                          <div className="text-[11px] text-slate-600 font-mono mt-0.5 tabular-nums">
                            Gaji {formatRupiah(cand.dailySalary, true)}/hari
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={cantAfford}
                          onClick={() => {
                            onHireDriver(cand.id);
                            if (tutorialStep === 'hire-driver' && state.buses.length > 0) {
                              onGoToFleetWorkshop();
                            }
                          }}
                          className={`px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#0369A1] text-white hover:bg-[#075985] disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed whitespace-nowrap shrink-0 tabular-nums ${
                            isGuidedPick ? 'animate-guide-ring' : ''
                          }`}
                        >
                          {isGuidedPick
                            ? `Rekrut Ini · ${formatRupiah(cand.hireCost, true)}`
                            : `Rekrut · ${formatRupiah(cand.hireCost, true)}`}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Catatan Edukatif Aturan Stamina Realistis & Sistem 2 Sopir */}
      <div className="bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-xs text-slate-600 leading-relaxed">
        <strong className="text-slate-800">Sistem 2 Sopir (Opsional) &amp; Kelelahan:</strong> Setiap
        bus dapat diisi 1 sopir utama dan 1 <strong>sopir cadangan</strong>. Selama perjalanan,
        sopir cadangan beristirahat memulihkan stamina lalu otomatis bertukar kemudi saat tiba di
        lokasi tujuan. Bila hanya memakai 1 sopir dan stamina ≤ 24% (atau 4 jam setir beruntun),
        bus akan menepi di <strong>Rest Area</strong> (delay +35–60 menit).
      </div>
    </div>
  );
}
