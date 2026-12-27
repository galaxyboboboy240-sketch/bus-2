import { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Bus as BusIcon,
  Clock,
  Eye,
  Gauge,
  MapPin,
  Search,
  Wrench,
} from 'lucide-react';
import {
  BUS_TIER_LABELS,
  CHASSIS_ORDER,
  CHASSIS_SPECS,
  DRIVING_STYLE_META,
  LIVERY_PRESETS,
} from '../game/constants';
import {
  computeBusStats,
  estimateRouteTravelMinutes,
  formatArrivalTime,
  formatDriveDuration,
  formatEta,
  formatHour,
  formatOperatingWindow,
  formatRupiah,
  getAllRoutes,
  getBusLiveLocation,
  getCorridorTraffic,
  getRouteById,
  getRouteDirectionFromBranch,
  getRouteLabel,
  getStaminaStatus,
  isBusAtTerminal,
  isHourWithinOperatingWindow,
  isRouteConnectedToBranches,
} from '../game/engine';
import { Bus, BusTier, ChassisId, DrivingStyle, GameStateSnapshot } from '../game/types';
import type { FleetSubTab, TutorialStepId } from './StarterTutorial';

export type AccessoryKind = 'strobo' | 'wingSpoiler' | 'uprightExhaust' | 'basuriHorn';

const HOUR_OPTIONS = Array.from({ length: 24 }, (_, h) => h);

interface FleetWorkshopViewProps {
  state: GameStateSnapshot;
  selectedBusId: string | null;
  onSelectBus: (busId: string) => void;
  onWatchBus: (busId: string) => void;
  onOpenWorkshop: (busId: string) => void;
  onChangeDrivingStyle: (busId: string, style: DrivingStyle) => void;
  onRenameBus: (busId: string, name: string, hullNumber: string) => void;
  onAssignRoute: (busId: string, routeId: string | null) => void;
  onAssignDriver: (busId: string, driverId: string | null) => void;
  onAssignBackupDriver: (busId: string, driverId: string | null) => void;
  onSwapBusDrivers: (busId: string) => void;
  onUpdateOperatingSchedule: (
    busId: string,
    enabled: boolean,
    startHour: number,
    endHour: number
  ) => void;
  onBuyBus: (chassisId: ChassisId, liveryColor: string, liveryStripe: string) => void;
  subTab?: FleetSubTab;
  onSubTabChange?: (tab: FleetSubTab) => void;
  tutorialStep?: TutorialStepId | null;
}

export function FleetWorkshopView({
  state,
  selectedBusId,
  onSelectBus,
  onWatchBus,
  onOpenWorkshop,
  onChangeDrivingStyle,
  onRenameBus,
  onAssignRoute,
  onAssignDriver,
  onAssignBackupDriver,
  onSwapBusDrivers,
  onUpdateOperatingSchedule,
  onBuyBus,
  subTab: controlledSubTab,
  onSubTabChange,
  tutorialStep = null,
}: FleetWorkshopViewProps) {
  const [internalSubTab, setInternalSubTab] = useState<FleetSubTab>(
    state.buses.length === 0 ? 'dealer' : 'garasi'
  );
  const subTab = controlledSubTab ?? internalSubTab;
  const setSubTab = (next: FleetSubTab) => {
    if (onSubTabChange) onSubTabChange(next);
    else setInternalSubTab(next);
  };

  const [dealerLiveryIdx, setDealerLiveryIdx] = useState(0);
  const [dealerTier, setDealerTier] = useState<'semua' | BusTier>('semua');
  const [dealerQuery, setDealerQuery] = useState('');
  const [dealerSort, setDealerSort] = useState<'harga_asc' | 'harga_desc' | 'kursi' | 'nyaman'>(
    'harga_asc'
  );
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});

  const tierCounts = useMemo(() => {
    const counts: Record<'semua' | BusTier, number> = {
      semua: CHASSIS_ORDER.length,
      ekonomi: 0,
      menengah: 0,
      eksekutif: 0,
    };
    for (const id of CHASSIS_ORDER) {
      counts[CHASSIS_SPECS[id].tier] += 1;
    }
    return counts;
  }, []);

  const filteredDealerChassis = useMemo(() => {
    const q = dealerQuery.trim().toLowerCase();
    const list = CHASSIS_ORDER.filter((id) => {
      const spec = CHASSIS_SPECS[id];
      if (dealerTier !== 'semua' && spec.tier !== dealerTier) return false;
      if (!q) return true;
      return (
        spec.name.toLowerCase().includes(q) ||
        spec.shortLabel.toLowerCase().includes(q) ||
        spec.description.toLowerCase().includes(q)
      );
    });
    return [...list].sort((a, b) => {
      const sa = CHASSIS_SPECS[a];
      const sb = CHASSIS_SPECS[b];
      if (dealerSort === 'harga_asc') return sa.purchasePrice - sb.purchasePrice;
      if (dealerSort === 'harga_desc') return sb.purchasePrice - sa.purchasePrice;
      if (dealerSort === 'kursi') return sb.seats - sa.seats;
      return sb.baseComfort - sa.baseComfort;
    });
  }, [dealerTier, dealerQuery, dealerSort]);

  const activeBus: Bus | undefined = useMemo(() => {
    return state.buses.find((b) => b.id === selectedBusId) ?? state.buses[0];
  }, [state.buses, selectedBusId]);

  const branchCityIds = useMemo(
    () =>
      state.branchCityIds && state.branchCityIds.length > 0
        ? state.branchCityIds
        : [state.homeCityId || 'jakarta'],
    [state.branchCityIds, state.homeCityId]
  );

  const unlockedRoutes = useMemo(
    () =>
      getAllRoutes(state.customRoutes).filter((r) =>
        isRouteConnectedToBranches(r, branchCityIds)
      ),
    [state.customRoutes, branchCityIds]
  );

  const selectedDealerLivery = LIVERY_PRESETS[dealerLiveryIdx] ?? LIVERY_PRESETS[0];

  return (
    <div className="space-y-5">
      {/* Sub-Header & Segmented Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">Armada &amp; Dealer</h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Kelola unit garasi, penugasan rute &amp; sopir, atau beli bus baru. Untuk upgrade &amp;
            servis buka tab <strong>Bengkel</strong>.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
          <button
            type="button"
            onClick={() => setSubTab('garasi')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
              subTab === 'garasi'
                ? 'bg-white text-slate-900 shadow-xs'
                : tutorialStep === 'assign-driver'
                ? 'bg-[#0369A1] text-white animate-guide-ring'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <span>Garasi Unit ({state.buses.length})</span>
            {tutorialStep === 'assign-driver' && subTab !== 'garasi' && (
              <span className="text-[10px] font-bold">← Klik</span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setSubTab('dealer')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
              subTab === 'dealer'
                ? 'bg-white text-slate-900 shadow-xs'
                : tutorialStep === 'buy-bus'
                ? 'bg-[#0369A1] text-white animate-guide-ring'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <span>Dealer Armada Baru</span>
            {tutorialStep === 'buy-bus' && subTab !== 'dealer' && (
              <span className="text-[10px] font-bold">← Klik</span>
            )}
          </button>
        </div>
      </div>

      {subTab === 'garasi' ? (
        state.buses.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
            <div className="w-12 h-12 rounded-full bg-[#E0F2FE] text-[#0369A1] flex items-center justify-center mx-auto">
              <BusIcon className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-slate-900">Garasi Masih Kosong</h3>
            <p className="text-xs text-slate-600 max-w-md mx-auto leading-relaxed">
              Anda memiliki modal awal{' '}
              <strong className="font-mono text-slate-900">{formatRupiah(state.cash)}</strong>. Beli
              unit bus pertama Anda di Dealer Armada Baru, lalu rekrut sopir di tab Karyawan.
            </p>
            <button
              type="button"
              onClick={() => setSubTab('dealer')}
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#0369A1] text-white hover:bg-[#075985]"
            >
              Buka Dealer Armada Baru
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Daftar Armada (Kiri) */}
            <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-900">Daftar Unit</span>
                <span className="text-xs font-mono text-slate-500 tabular-nums">
                  {state.buses.length} unit
                </span>
              </div>
              <div className="divide-y divide-slate-100 max-h-[600px] overflow-y-auto">
                {state.buses.map((bus) => {
                  const isSelected = activeBus?.id === bus.id;
                  const atTerminal = isBusAtTerminal(bus);
                  const route = getRouteById(bus.routeId, state.customRoutes);
                  const drv = bus.driverId
                    ? state.drivers.find((d) => d.id === bus.driverId)
                    : undefined;
                  const st = drv ? getStaminaStatus(drv.stamina) : null;
                  return (
                    <button
                      key={bus.id}
                      type="button"
                      onClick={() => onSelectBus(bus.id)}
                      className={`w-full text-left px-4 py-3 transition-colors ${
                        isSelected ? 'bg-[#E0F2FE]/60' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <svg viewBox="0 0 46 22" className="w-10 h-5 shrink-0" aria-hidden="true">
                          <rect
                            x="1"
                            y="2"
                            width="44"
                            height="15"
                            rx="3"
                            fill="#FFFFFF"
                            stroke="#475569"
                            strokeWidth="1"
                          />
                          <rect
                            x="1.5"
                            y="10.5"
                            width="43"
                            height="6.5"
                            rx="1.5"
                            fill={bus.liveryColor}
                          />
                          <rect x="1.5" y="9" width="43" height="2" fill={bus.liveryStripe} />
                          <rect x="4" y="4" width="32" height="5" rx="1" fill="#1E293B" />
                          <rect x="38" y="4" width="5.5" height="6" rx="1" fill="#0F172A" />
                          <circle cx="11" cy="17.5" r="3" fill="#0F172A" />
                          <circle cx="35" cy="17.5" r="3" fill="#0F172A" />
                        </svg>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="flex items-center gap-1.5 min-w-0">
                              <span className="font-mono text-xs font-semibold text-slate-900">
                                {bus.hullNumber}
                              </span>
                              <span className="text-xs text-slate-700 truncate">{bus.name}</span>
                            </span>
                            <span
                              className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border shrink-0 ${
                                atTerminal
                                  ? 'bg-emerald-50 text-[#15803D] border-emerald-200'
                                  : 'bg-amber-50 text-[#B45309] border-amber-200'
                              }`}
                            >
                              {atTerminal ? 'Terminal' : 'Jalan'}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 mt-0.5 text-[10.5px] text-slate-500 tabular-nums truncate">
                            <span>{CHASSIS_SPECS[bus.chassisId].shortLabel}</span>
                            <span aria-hidden="true">·</span>
                            <span>
                              {bus.operatingScheduleEnabled
                                ? formatOperatingWindow(
                                    bus.operatingStartHour ?? 6,
                                    bus.operatingEndHour ?? 22
                                  )
                                : '24 Jam'}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>
                              {route ? getRouteLabel(route, bus.direction) : 'Garasi'}
                            </span>
                          </div>
                          {drv && st && (
                            <div className="flex items-center gap-1.5 mt-1">
                              <span className="text-[10px] text-slate-500 shrink-0">Stamina</span>
                              <div className="flex-1 h-1 bg-slate-200 rounded-full overflow-hidden">
                                <div
                                  className={`h-full transition-all ${st.barClass}`}
                                  style={{ width: `${Math.min(100, Math.round(drv.stamina))}%` }}
                                />
                              </div>
                              <span
                                className={`font-mono text-[10px] font-semibold tabular-nums shrink-0 ${st.textClass}`}
                              >
                                {Math.round(drv.stamina)}%
                                {bus.backupDriverId ? ' · +1 Cad.' : ''}
                              </span>
                            </div>
                          )}
                          {!drv && bus.backupDriverId && (
                            <div className="mt-1 text-[10px] font-semibold text-indigo-700">
                              1 Sopir Cadangan terpasang
                            </div>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Panel Penugasan & Identitas (Kanan) */}
            {activeBus && (
              <div className="lg:col-span-8 space-y-5">
                {(() => {
                  const stats = computeBusStats(activeBus);
                  const atTerminal = isBusAtTerminal(activeBus);
                  const route = getRouteById(activeBus.routeId, state.customRoutes);
                  const liveLoc = getBusLiveLocation(activeBus, route);
                  const fuelPct = Math.round(
                    (activeBus.fuelLiters / stats.tankCapacityLiters) * 100
                  );
                  const condPct = Math.round(activeBus.condition);

                  return (
                    <>
                      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                        <div className="flex flex-wrap items-start justify-between gap-4">
                          <div className="space-y-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-xs font-mono text-slate-500">
                                {activeBus.hullNumber} · {CHASSIS_SPECS[activeBus.chassisId].name}
                              </span>
                              <span
                                className={`inline-flex items-center gap-1 text-[10.5px] font-semibold px-2 py-0.5 rounded border ${
                                  atTerminal
                                    ? 'bg-emerald-50 text-[#15803D] border-emerald-200'
                                    : 'bg-amber-50 text-[#B45309] border-amber-200'
                                }`}
                              >
                                <MapPin className="w-3 h-3" />
                                {atTerminal ? 'Di Terminal' : `${liveLoc.statusTag} · ${liveLoc.landmark}`}
                              </span>
                            </div>
                            <h3 className="text-lg font-bold text-slate-900">{activeBus.name}</h3>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => onWatchBus(activeBus.id)}
                              className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#0369A1] text-white hover:bg-[#075985] whitespace-nowrap flex items-center gap-1.5"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              Lihat di Jalan
                            </button>
                            <button
                              type="button"
                              onClick={() => onOpenWorkshop(activeBus.id)}
                              className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-slate-900 text-white hover:bg-slate-800 whitespace-nowrap flex items-center gap-1.5"
                            >
                              <Wrench className="w-3.5 h-3.5" />
                              Buka di Bengkel
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-3 border-t border-slate-100 text-xs tabular-nums">
                          <div>
                            <div className="text-slate-500">Kapasitas &amp; Nyaman</div>
                            <div className="font-mono font-semibold text-slate-900 mt-0.5">
                              {stats.seats} kursi · {stats.comfort}/100
                            </div>
                          </div>
                          <div>
                            <div className="text-slate-500">Sisa Solar</div>
                            <div className="font-mono font-semibold text-slate-900 mt-0.5">
                              {Math.round(activeBus.fuelLiters)}/{stats.tankCapacityLiters} L (
                              {fuelPct}%)
                            </div>
                          </div>
                          <div>
                            <div className="text-slate-500">Kondisi Unit</div>
                            <div className="font-mono font-semibold text-slate-900 mt-0.5 flex items-center gap-1">
                              <Gauge className="w-3.5 h-3.5 text-slate-400" />
                              {condPct}%
                            </div>
                          </div>
                          <div>
                            <div className="text-slate-500">Laba Bersih Unit</div>
                            <div
                              className={`font-mono font-semibold mt-0.5 ${
                                activeBus.totalRevenue - activeBus.totalExpenses >= 0
                                  ? 'text-[#15803D]'
                                  : 'text-slate-800'
                              }`}
                            >
                              {activeBus.totalTrips} trip · {Math.round(activeBus.totalKm)} km
                            </div>
                          </div>
                        </div>

                        {/* Foto Unit */}
                        <div className="rounded-lg overflow-hidden border border-slate-200 bg-[#F4F6F9]">
                          <img
                            src={CHASSIS_SPECS[activeBus.chassisId].imageUrl}
                            alt={CHASSIS_SPECS[activeBus.chassisId].name}
                            referrerPolicy="no-referrer"
                            className="w-full h-44 object-cover block"
                          />
                          <div
                            className="h-2 w-full"
                            style={{
                              background: `linear-gradient(90deg, ${activeBus.liveryColor} 65%, ${activeBus.liveryStripe} 65%)`,
                            }}
                          />
                        </div>
                      </div>

                      {/* Identitas, Gaya Mengemudi, Penugasan Rute & Sopir */}
                      <div className="bg-white border border-slate-200 rounded-xl p-5 grid grid-cols-1 md:grid-cols-2 gap-6">
                        <div className="space-y-4">
                          <h4 className="text-sm font-semibold text-slate-900">Identitas Armada</h4>
                          <div className="grid grid-cols-3 gap-2.5">
                            <div>
                              <label className="block text-[11px] text-slate-500 mb-1">
                                No. Lambung
                              </label>
                              <input
                                type="text"
                                maxLength={8}
                                value={activeBus.hullNumber}
                                onChange={(e) =>
                                  onRenameBus(
                                    activeBus.id,
                                    activeBus.name,
                                    e.target.value.toUpperCase()
                                  )
                                }
                                className="w-full px-2.5 py-1.5 text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                              />
                            </div>
                            <div className="col-span-2">
                              <label className="block text-[11px] text-slate-500 mb-1">
                                Nama Julukan
                              </label>
                              <input
                                type="text"
                                maxLength={24}
                                value={activeBus.name}
                                onChange={(e) =>
                                  onRenameBus(activeBus.id, e.target.value, activeBus.hullNumber)
                                }
                                className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                              />
                            </div>
                          </div>

                          <div className="pt-2 border-t border-slate-100 space-y-2">
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-semibold text-slate-900">
                                Gaya Mengemudi Kru
                              </span>
                              <span className="text-[11px] text-slate-500 tabular-nums">
                                Tepat {activeBus.onTimeTrips} · Telat {activeBus.lateTrips}
                              </span>
                            </div>
                            <div className="grid grid-cols-3 gap-1.5">
                              {(['hemat', 'normal', 'cepat'] as const).map((style) => {
                                const active = (activeBus.drivingStyle ?? 'normal') === style;
                                return (
                                  <button
                                    key={style}
                                    type="button"
                                    onClick={() => onChangeDrivingStyle(activeBus.id, style)}
                                    className={`px-2 py-2 rounded-lg border text-xs font-semibold transition-colors ${
                                      active
                                        ? style === 'cepat'
                                          ? 'border-amber-500 bg-amber-50 text-amber-900'
                                          : 'border-[#0369A1] bg-[#E0F2FE] text-[#0369A1]'
                                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                                    }`}
                                  >
                                    {DRIVING_STYLE_META[style].label.split(' ')[0]}
                                  </button>
                                );
                              })}
                            </div>
                            <p className="text-[11px] text-slate-500">
                              {DRIVING_STYLE_META[activeBus.drivingStyle ?? 'normal'].desc}
                            </p>
                          </div>

                          {(() => {
                            const opEnabled = Boolean(activeBus.operatingScheduleEnabled);
                            const opStart = activeBus.operatingStartHour ?? 6;
                            const opEnd = activeBus.operatingEndHour ?? 22;
                            const currentHour = Math.floor(state.minutesOfDay / 60) % 24;
                            const isActiveNow =
                              !opEnabled || isHourWithinOperatingWindow(currentHour, opStart, opEnd);
                            return (
                              <div className="pt-3 border-t border-slate-100 space-y-2.5">
                                <div className="flex items-center justify-between gap-2 flex-wrap">
                                  <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                                    <Clock className="w-3.5 h-3.5 text-[#0369A1]" />
                                    Jam Operasi Bus
                                  </span>
                                  <span
                                    className={`text-[10.5px] font-semibold px-2 py-0.5 rounded border ${
                                      isActiveNow
                                        ? 'bg-emerald-50 text-[#15803D] border-emerald-200'
                                        : 'bg-amber-50 text-[#B45309] border-amber-200'
                                    }`}
                                  >
                                    {isActiveNow ? 'Sedang Aktif' : 'Jam Istirahat'}
                                  </span>
                                </div>

                                <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
                                  <input
                                    type="checkbox"
                                    checked={opEnabled}
                                    onChange={(e) =>
                                      onUpdateOperatingSchedule(
                                        activeBus.id,
                                        e.target.checked,
                                        opStart,
                                        opEnd
                                      )
                                    }
                                    className="rounded border-slate-300 text-[#0369A1] focus:ring-[#0369A1]"
                                  />
                                  <span>
                                    {opEnabled
                                      ? `Batasi jam operasi (${formatOperatingWindow(opStart, opEnd)})`
                                      : 'Beroperasi 24 jam penuh'}
                                  </span>
                                </label>

                                {opEnabled && (
                                  <div className="space-y-2.5 bg-slate-50 border border-slate-200 rounded-lg p-3">
                                    <div className="grid grid-cols-2 gap-2.5">
                                      <div>
                                        <label className="block text-[11px] text-slate-500 mb-1">
                                          Mulai Jam
                                        </label>
                                        <select
                                          value={opStart}
                                          onChange={(e) =>
                                            onUpdateOperatingSchedule(
                                              activeBus.id,
                                              true,
                                              Number(e.target.value),
                                              opEnd
                                            )
                                          }
                                          className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-200 rounded-lg text-slate-900"
                                        >
                                          {HOUR_OPTIONS.map((h) => (
                                            <option key={h} value={h}>
                                              {formatHour(h)}
                                            </option>
                                          ))}
                                        </select>
                                      </div>
                                      <div>
                                        <label className="block text-[11px] text-slate-500 mb-1">
                                          Selesai Jam
                                        </label>
                                        <select
                                          value={opEnd}
                                          onChange={(e) =>
                                            onUpdateOperatingSchedule(
                                              activeBus.id,
                                              true,
                                              opStart,
                                              Number(e.target.value)
                                            )
                                          }
                                          className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-200 rounded-lg text-slate-900"
                                        >
                                          {HOUR_OPTIONS.map((h) => (
                                            <option key={h} value={h}>
                                              {formatHour(h)}
                                            </option>
                                          ))}
                                        </select>
                                      </div>
                                    </div>

                                    <div className="flex flex-wrap gap-1.5">
                                      {[
                                        { label: 'Pagi–Sore (06–18)', start: 6, end: 18 },
                                        { label: 'Normal (06–22)', start: 6, end: 22 },
                                        { label: 'Malam (18–06)', start: 18, end: 6 },
                                      ].map((preset) => {
                                        const isPresetActive =
                                          opStart === preset.start && opEnd === preset.end;
                                        return (
                                          <button
                                            key={preset.label}
                                            type="button"
                                            onClick={() =>
                                              onUpdateOperatingSchedule(
                                                activeBus.id,
                                                true,
                                                preset.start,
                                                preset.end
                                              )
                                            }
                                            className={`px-2 py-1 text-[10.5px] font-medium rounded-md border transition-colors ${
                                              isPresetActive
                                                ? 'bg-[#E0F2FE] text-[#0369A1] border-[#0369A1]/40'
                                                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                                            }`}
                                          >
                                            {preset.label}
                                          </button>
                                        );
                                      })}
                                    </div>

                                    <p className="text-[10.5px] text-slate-500 leading-relaxed">
                                      Pilihan jam penuh saja. Saat di luar jam operasi, bus tetap
                                      menyelesaikan trip terakhir lalu istirahat di terminal.
                                    </p>
                                  </div>
                                )}
                              </div>
                            );
                          })()}
                        </div>

                        <div className="space-y-4">
                          <div className="space-y-2">
                            <h4 className="text-sm font-semibold text-slate-900">Penugasan Rute</h4>
                            <label className="block text-[11px] text-slate-500">
                              Tarik ke terminal jika ingin melakukan upgrade atau servis di Bengkel.
                            </label>
                            <select
                              value={activeBus.routeId ?? ''}
                              onChange={(e) => onAssignRoute(activeBus.id, e.target.value || null)}
                              className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                            >
                              <option value="">Tarik / Istirahatkan di Terminal</option>
                              {unlockedRoutes.map((r) => {
                                const dir = getRouteDirectionFromBranch(
                                  r,
                                  branchCityIds,
                                  state.homeCityId
                                );
                                const traffic = getCorridorTraffic(
                                  r,
                                  state.day,
                                  state.minutesOfDay,
                                  state.weather
                                );
                                const estMin = estimateRouteTravelMinutes(
                                  r,
                                  traffic.speedFactor,
                                  stats.maxSpeedKmh
                                );
                                const arrival = formatArrivalTime(state.minutesOfDay, estMin);
                                return (
                                  <option key={r.id} value={r.id}>
                                    {getRouteLabel(r, dir)} ({r.distanceKm} km · {formatEta(estMin)}{' '}
                                    · Tiba ~{arrival})
                                  </option>
                                );
                              })}
                            </select>
                            {route && (() => {
                              const activeTraffic = getCorridorTraffic(
                                route,
                                state.day,
                                state.minutesOfDay,
                                state.weather
                              );
                              const fullEstMin = estimateRouteTravelMinutes(
                                route,
                                activeTraffic.speedFactor,
                                stats.maxSpeedKmh
                              );
                              const remMin = atTerminal
                                ? fullEstMin
                                : Math.max(1, Math.round(fullEstMin * (1 - activeBus.progress)));
                              const etaClock = formatArrivalTime(state.minutesOfDay, remMin);
                              return (
                                <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-[11px] text-slate-600 tabular-nums">
                                  <span className="flex items-center gap-1.5">
                                    <Clock className="w-3.5 h-3.5 text-[#0369A1] shrink-0" />
                                    <span>
                                      {atTerminal ? 'Est. tempuh' : 'Sisa estimasi'}:{' '}
                                      <strong className="font-mono text-slate-900">
                                        {formatEta(remMin)}
                                      </strong>
                                    </span>
                                  </span>
                                  <span className="font-mono font-semibold text-[#0369A1] whitespace-nowrap">
                                    Tiba ~{etaClock}
                                  </span>
                                </div>
                              );
                            })()}
                            {!atTerminal && (
                              <button
                                type="button"
                                onClick={() => onAssignRoute(activeBus.id, null)}
                                className="px-3 py-1.5 text-[11px] font-semibold rounded-lg border border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100"
                              >
                                Tarik Unit ke Terminal Sekarang
                              </button>
                            )}
                          </div>

                          <div
                            className={`space-y-2 pt-3 border-t ${
                              tutorialStep === 'assign-driver' && !activeBus.driverId
                                ? 'border-[#0369A1] bg-[#E0F2FE]/50 p-3 rounded-lg ring-2 ring-[#0369A1]/40'
                                : 'border-slate-100'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                              <h4 className="text-sm font-semibold text-slate-900">
                                Sopir Ditugaskan
                              </h4>
                              {tutorialStep === 'assign-driver' && !activeBus.driverId && (
                                <span className="text-[11px] font-bold text-[#0369A1]">
                                  👇 Pilih sopir di sini
                                </span>
                              )}
                            </div>
                            {tutorialStep === 'assign-driver' &&
                              !activeBus.driverId &&
                              state.drivers.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() => onAssignDriver(activeBus.id, state.drivers[0].id)}
                                  className="w-full py-2 px-3 rounded-lg bg-[#0369A1] text-white text-xs font-semibold hover:bg-[#075985] animate-guide-ring"
                                >
                                  Pasang Otomatis: {state.drivers[0].name}
                                </button>
                              )}
                            <select
                              value={activeBus.driverId ?? ''}
                              onChange={(e) =>
                                onAssignDriver(activeBus.id, e.target.value || null)
                              }
                              className={`w-full px-3 py-2 text-xs rounded-lg text-slate-900 ${
                                tutorialStep === 'assign-driver' && !activeBus.driverId
                                  ? 'bg-white border-2 border-[#0369A1]'
                                  : 'bg-slate-50 border border-slate-200'
                              }`}
                            >
                              <option value="">Belum Ada Sopir (Cadangan)</option>
                              {state.drivers.map((d) => {
                                const otherBus =
                                  d.assignedBusId && d.assignedBusId !== activeBus.id
                                    ? state.buses.find((b) => b.id === d.assignedBusId)
                                    : null;
                                return (
                                  <option key={d.id} value={d.id}>
                                    {d.name} ({d.rank} · Skill {d.skill} · Stamina{' '}
                                    {Math.round(d.stamina)}%)
                                    {otherBus ? ` — pindah dari ${otherBus.hullNumber}` : ''}
                                  </option>
                                );
                              })}
                            </select>
                            {(() => {
                              const assignedDrv = activeBus.driverId
                                ? state.drivers.find((d) => d.id === activeBus.driverId)
                                : undefined;
                              if (!assignedDrv) return null;
                              const st = getStaminaStatus(assignedDrv.stamina);
                              const contMin = assignedDrv.continuousDriveMinutes ?? 0;
                              const dayMin = assignedDrv.dailyDriveMinutes ?? 0;
                              return (
                                <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5 space-y-1.5 text-[11px] tabular-nums">
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="text-slate-600 font-medium">
                                      Stamina {assignedDrv.name.split(' ').slice(0, 2).join(' ')}
                                    </span>
                                    <span className={`font-mono font-semibold ${st.textClass}`}>
                                      {Math.round(assignedDrv.stamina)}% · {st.label}
                                    </span>
                                  </div>
                                  <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                                    <div
                                      className={`h-full transition-all duration-300 ${st.barClass}`}
                                      style={{
                                        width: `${Math.min(100, Math.round(assignedDrv.stamina))}%`,
                                      }}
                                    />
                                  </div>
                                  <div className="flex items-center justify-between text-[10.5px] text-slate-500">
                                    <span>
                                      Setir beruntun:{' '}
                                      <strong className="font-mono text-slate-700">
                                        {formatDriveDuration(contMin)}
                                      </strong>{' '}
                                      / 4j
                                    </span>
                                    <span>
                                      Hari ini:{' '}
                                      <strong className="font-mono text-slate-700">
                                        {formatDriveDuration(dayMin)}
                                      </strong>
                                    </span>
                                  </div>
                                </div>
                              );
                            })()}

                            {/* Slot Sopir Cadangan (Opsional) */}
                            <div className="pt-3 mt-1 border-t border-dashed border-slate-200 space-y-2">
                              <div className="flex items-center justify-between gap-2 flex-wrap">
                                <span className="text-xs font-semibold text-slate-900">
                                  Sopir Cadangan{' '}
                                  <span className="font-normal text-slate-500">(Opsional)</span>
                                </span>
                                {(activeBus.driverId || activeBus.backupDriverId) &&
                                  activeBus.backupDriverId && (
                                    <button
                                      type="button"
                                      onClick={() => onSwapBusDrivers(activeBus.id)}
                                      className="px-2 py-1 text-[10.5px] font-semibold rounded-md border border-indigo-200 bg-indigo-50 text-indigo-800 hover:bg-indigo-100 flex items-center gap-1 transition-colors"
                                    >
                                      <ArrowLeftRight className="w-3 h-3" />
                                      Tukar Posisi
                                    </button>
                                  )}
                              </div>

                              <select
                                value={activeBus.backupDriverId ?? ''}
                                onChange={(e) =>
                                  onAssignBackupDriver(activeBus.id, e.target.value || null)
                                }
                                aria-label="Sopir cadangan"
                                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                              >
                                <option value="">Tidak Pakai Cadangan (1 Sopir Saja)</option>
                                {state.drivers.map((d) => {
                                  const isSamePrimary = activeBus.driverId === d.id;
                                  const otherBus =
                                    d.assignedBusId && d.assignedBusId !== activeBus.id
                                      ? state.buses.find((b) => b.id === d.assignedBusId)
                                      : null;
                                  return (
                                    <option key={d.id} value={d.id}>
                                      {d.name} ({d.rank} · Skill {d.skill} · Stamina{' '}
                                      {Math.round(d.stamina)}%)
                                      {isSamePrimary
                                        ? ' — tukar dari utama'
                                        : otherBus
                                        ? ` — pindah dari ${otherBus.hullNumber}`
                                        : ''}
                                    </option>
                                  );
                                })}
                              </select>

                              {(() => {
                                const backupDrv = activeBus.backupDriverId
                                  ? state.drivers.find((d) => d.id === activeBus.backupDriverId)
                                  : undefined;
                                if (!backupDrv) {
                                  return (
                                    <p className="text-[10.5px] text-slate-500 leading-relaxed">
                                      Tambahkan sopir ke-2 agar otomatis bertukar posisi saat bus
                                      tiba di lokasi tujuan dan sopir yang lelah bisa istirahat.
                                    </p>
                                  );
                                }
                                const bst = getStaminaStatus(backupDrv.stamina);
                                return (
                                  <div className="bg-indigo-50/60 border border-indigo-200/80 rounded-lg p-2.5 space-y-1.5 text-[11px] tabular-nums">
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="text-indigo-900 font-medium">
                                        {backupDrv.name.split(' ').slice(0, 2).join(' ')} · Istirahat
                                        di kabin
                                      </span>
                                      <span className={`font-mono font-semibold ${bst.textClass}`}>
                                        {Math.round(backupDrv.stamina)}% · {bst.label}
                                      </span>
                                    </div>
                                    <div className="w-full h-1.5 bg-indigo-100 rounded-full overflow-hidden">
                                      <div
                                        className={`h-full transition-all duration-300 ${bst.barClass}`}
                                        style={{
                                          width: `${Math.min(100, Math.round(backupDrv.stamina))}%`,
                                        }}
                                      />
                                    </div>
                                    <div className="text-[10px] text-indigo-800/80">
                                      Otomatis bertukar mengambil kemudi saat tiba di kota tujuan.
                                    </div>
                                  </div>
                                );
                              })()}
                            </div>
                          </div>
                        </div>
                      </div>
                    </>
                  );
                })()}
              </div>
            )}
          </div>
        )
      ) : (
        /* Dealer Armada Baru */
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl px-4 py-3">
            <div className="text-xs text-slate-600">
              Pilih warna identitas untuk unit baru yang akan dibeli:
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {LIVERY_PRESETS.map((preset, idx) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => setDealerLiveryIdx(idx)}
                  className={`px-2.5 py-1 text-xs rounded-md border flex items-center gap-1.5 transition-colors ${
                    dealerLiveryIdx === idx
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <span
                    className="w-2.5 h-2.5 rounded-xs shrink-0"
                    style={{ backgroundColor: preset.base }}
                  />
                  {preset.name}
                </button>
              ))}
            </div>
          </div>

          {tutorialStep === 'buy-bus' && (
            <div className="bg-[#E0F2FE]/65 border border-[#0369A1]/40 rounded-xl px-4 py-3 text-xs text-slate-800 flex flex-wrap items-center justify-between gap-2">
              <span>
                <strong className="text-[#0369A1]">💡 Rekomendasi Pemula:</strong> Pilih{' '}
                <strong>Nusa Runner Ekonomi (Rp 1,25 M)</strong> atau{' '}
                <strong>Artha High Deck HDD (Rp 1,75 M)</strong> agar modal Rp 4 M Anda masih
                menyisakan kas untuk sopir, solar, dan biaya jalan.
              </span>
              <span className="font-semibold text-[#0369A1] whitespace-nowrap">
                👇 Klik &ldquo;Beli Unit&rdquo; di bawah
              </span>
            </div>
          )}

          {/* Filter Kelas, Pencarian & Urutan */}
          <div className="bg-white border border-slate-200 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(['semua', 'ekonomi', 'menengah', 'eksekutif'] as const).map((tierKey) => {
                const label = tierKey === 'semua' ? 'Semua' : BUS_TIER_LABELS[tierKey];
                const isActive = dealerTier === tierKey;
                return (
                  <button
                    key={tierKey}
                    type="button"
                    onClick={() => setDealerTier(tierKey)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors tabular-nums ${
                      isActive
                        ? 'bg-[#0369A1] text-white border-[#0369A1]'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {label} ({tierCounts[tierKey]})
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2 flex-1 sm:flex-initial justify-end">
              <div className="relative flex-1 sm:w-56">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={dealerQuery}
                  onChange={(e) => setDealerQuery(e.target.value)}
                  placeholder="Cari model / sasis bus..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 bg-slate-50 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0369A1]/25 focus:border-[#0369A1]"
                />
              </div>

              <select
                value={dealerSort}
                onChange={(e) =>
                  setDealerSort(
                    e.target.value as 'harga_asc' | 'harga_desc' | 'kursi' | 'nyaman'
                  )
                }
                aria-label="Urutkan bus dealer"
                className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 bg-slate-50 text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#0369A1]/25 focus:border-[#0369A1]"
              >
                <option value="harga_asc">Termurah</option>
                <option value="harga_desc">Termahal</option>
                <option value="kursi">Kursi Terbanyak</option>
                <option value="nyaman">Paling Nyaman</option>
              </select>
            </div>
          </div>

          {filteredDealerChassis.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-8 text-center">
              <p className="text-sm font-semibold text-slate-800">
                Tidak ada model bus yang cocok dengan pencarian Anda.
              </p>
              <button
                type="button"
                onClick={() => {
                  setDealerQuery('');
                  setDealerTier('semua');
                }}
                className="mt-3 px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-[#0369A1] text-white hover:bg-[#075985]"
              >
                Tampilkan Semua Bus ({CHASSIS_ORDER.length})
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {filteredDealerChassis.map((id) => {
                const spec = CHASSIS_SPECS[id];
                const cantAfford = state.cash < spec.purchasePrice;
                const imgBroken = Boolean(brokenImages[id]);
                const isStarterPick =
                  tutorialStep === 'buy-bus' && (id === 'ekonomi' || id === 'hdd');
                const tierColorClass =
                  spec.tier === 'ekonomi'
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : spec.tier === 'menengah'
                    ? 'bg-sky-50 text-sky-700 border-sky-200'
                    : 'bg-amber-50 text-amber-800 border-amber-200';

                return (
                  <div
                    key={id}
                    className={`bg-white rounded-xl overflow-hidden flex flex-col ${
                      isStarterPick
                        ? 'border-2 border-[#0369A1] ring-2 ring-[#0369A1]/15'
                        : 'border border-slate-200'
                    }`}
                  >
                    <div className="relative aspect-[16/9] bg-[#F4F6F9] border-b border-slate-200 overflow-hidden flex items-center justify-center">
                      {isStarterPick && (
                        <div className="absolute top-2.5 left-2.5 z-10 px-2.5 py-1 rounded-md bg-[#0369A1] text-white text-[10.5px] font-bold shadow-xs">
                          Disarankan Pemula
                        </div>
                      )}
                      <div
                        className={`absolute top-2.5 right-2.5 z-10 px-2 py-0.5 rounded-md border text-[10.5px] font-semibold ${tierColorClass}`}
                      >
                        {BUS_TIER_LABELS[spec.tier]}
                      </div>
                      {imgBroken ? (
                        <div className="flex flex-col items-center gap-2 text-slate-500">
                          <BusIcon className="w-10 h-10" />
                          <span className="text-xs font-medium">{spec.name}</span>
                        </div>
                      ) : (
                        <img
                          src={spec.imageUrl}
                          alt={spec.name}
                          referrerPolicy="no-referrer"
                          onError={() => setBrokenImages((prev) => ({ ...prev, [id]: true }))}
                          className="w-full h-full object-cover"
                        />
                      )}
                    </div>

                    <div className="p-4 flex-1 flex flex-col justify-between gap-3.5">
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="text-[11px] text-slate-500">{spec.shortLabel}</div>
                            <h3 className="text-sm font-bold text-slate-900 leading-snug">
                              {spec.name}
                            </h3>
                          </div>
                          <div className="font-mono text-xs font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                            {formatRupiah(spec.purchasePrice, true)}
                          </div>
                        </div>
                        <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                          {spec.description}
                        </p>

                        <div className="grid grid-cols-4 gap-2 mt-3.5 pt-3 border-t border-slate-100 text-[11px] tabular-nums">
                          <div>
                            <div className="text-slate-500">Kursi</div>
                            <div className="font-mono font-semibold text-slate-900">
                              {spec.seats}
                            </div>
                          </div>
                          <div>
                            <div className="text-slate-500">Laju</div>
                            <div className="font-mono font-semibold text-slate-900">
                              {spec.baseSpeedKmh} km/j
                            </div>
                          </div>
                          <div>
                            <div className="text-slate-500">Tangki</div>
                            <div className="font-mono font-semibold text-slate-900">
                              {spec.baseTankLiters} L
                            </div>
                          </div>
                          <div>
                            <div className="text-slate-500">Nyaman</div>
                            <div className="font-mono font-semibold text-slate-900">
                              {spec.baseComfort}
                            </div>
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={cantAfford}
                        onClick={() => {
                          onBuyBus(id, selectedDealerLivery.base, selectedDealerLivery.stripe);
                          setSubTab('garasi');
                        }}
                        className={`w-full py-2.5 px-3 text-xs font-semibold rounded-lg bg-[#0369A1] text-white hover:bg-[#075985] disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed transition-colors ${
                          isStarterPick ? 'animate-guide-ring' : ''
                        }`}
                      >
                        {cantAfford
                          ? 'Saldo Belum Mencukupi'
                          : isStarterPick
                          ? `Beli Unit Ini (${formatRupiah(spec.purchasePrice, true)})`
                          : `Beli Unit (${formatRupiah(spec.purchasePrice, true)})`}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
