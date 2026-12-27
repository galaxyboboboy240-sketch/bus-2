import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, BookOpen, CheckCircle2, Eye, Info, MapPin, Pause, Play, Volume2, VolumeX } from 'lucide-react';
import {
  ACCESSORY_PRICES,
  BUS_WASH_COST,
  CHASSIS_SPECS,
  EMERGENCY_LOAN_AMOUNT,
  ROUTES,
} from './game/constants';
import {
  playBasuriHorn,
  playCashChime,
  playIncidentAlert,
  playUiTick,
  playUpgradeClick,
  playWashSound,
} from './game/audio';
import {
  addLog,
  buildCustomRoute,
  clampAutoRepairThreshold,
  clampRouteFare,
  clearSavedState,
  computeBusStats,
  computeComponentCondition,
  computeEstimatedTripPassengers,
  computePlannedLegMinutes,
  createInitialState,
  formatClock,
  formatHour,
  formatOperatingWindow,
  formatRupiah,
  GAME_MINUTES_PER_REAL_SECOND_AT_1X,
  getAllRoutes,
  getBranchOpenCost,
  getCalendarDayInfo,
  getCityById,
  getDefaultDepartureTimes,
  getNextDepartureInfo,
  getRouteById,
  getRouteDirectionFromBranch,
  getRouteLabel,
  getServicePartCost,
  getTimeDemandPeriod,
  getUpgradeTier,
  isBusAtTerminal,
  isHourWithinOperatingWindow,
  isRouteConnectedToBranches,
  ledgerOperatingProfit,
  loadSavedState,
  normalizeDepartureTimes,
  saveState,
  tickSimulation,
} from './game/engine';
import {
  ActiveTab,
  Bus,
  ChassisId,
  DrivingStyle,
  GamePhase,
  GameStateSnapshot,
  IncidentOption,
  ServicePart,
  SimulationSpeed,
} from './game/types';
import { WEATHER_META } from './game/constants';
import { StartScreen } from './components/StartScreen';
import { NusantaraMap } from './components/NusantaraMap';
import { AccessoryKind, FleetWorkshopView } from './components/FleetWorkshopView';
import { WorkshopView } from './components/WorkshopView';
import { RoutesView } from './components/RoutesView';
import { FinanceView } from './components/FinanceView';
import { LiveRoadView } from './components/LiveRoadView';
import { FleetSubTab, getTutorialStatus, StarterTutorial } from './components/StarterTutorial';
import { EmployeesView } from './components/EmployeesView';

interface ToastMessage {
  id: string;
  text: string;
  detail?: string;
  tone: 'info' | 'success' | 'warning' | 'arrival';
}

const DEFAULT_BUS_NAMES = [
  'Surya Selatan',
  'Mutiara Khatulistiwa',
  'Cakrawala Timur',
  'Lentera Minang',
  'Pijar Celebes',
  'Arjuna Ekspres',
  'Bromo Perdana',
  'Sriwijaya Prima',
  'Kencana Borneo',
  'Dewata Sejati',
];

export default function App() {
  const savedOnLoad = useRef<GameStateSnapshot | null>(loadSavedState());
  const [phase, setPhase] = useState<GamePhase>('START');
  const [state, setState] = useState<GameStateSnapshot>(
    () => savedOnLoad.current ?? createInitialState()
  );
  const [activeTab, setActiveTab] = useState<ActiveTab>('peta');
  const [fleetSubTab, setFleetSubTab] = useState<FleetSubTab>('dealer');
  const [speed, setSpeed] = useState<SimulationSpeed>(1);
  const [selectedBusId, setSelectedBusId] = useState<string | null>(null);
  const [watchingBusId, setWatchingBusId] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [showResetConfirm, setShowResetConfirm] = useState(false);

  const stateRef = useRef(state);
  stateRef.current = state;
  const speedRef = useRef(speed);
  speedRef.current = speed;
  const activeTabRef = useRef(activeTab);
  activeTabRef.current = activeTab;
  const watchingBusIdRef = useRef(watchingBusId);
  watchingBusIdRef.current = watchingBusId;

  const pushToast = useCallback(
    (text: string, tone: ToastMessage['tone'] = 'info', detail?: string) => {
      const id = `t-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-3), { id, text, tone, detail }]);
      const duration = tone === 'arrival' ? 4800 : 3800;
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((item) => item.id !== id));
      }, duration);
    },
    []
  );

  // Loop simulasi adaptif: lebih hemat CPU/baterai tanpa mengurangi kelancaran animasi GPU
  useEffect(() => {
    if (phase !== 'PLAYING') return;

    let timerId = 0;
    let cancelled = false;
    let lastTime = performance.now();
    let saveAccumulator = 0;

    const scheduleNext = () => {
      if (cancelled) return;
      const delayMs =
        speedRef.current === 0
          ? 250
          : activeTabRef.current === 'peta' || watchingBusIdRef.current
          ? 200
          : 750;
      timerId = window.setTimeout(step, delayMs);
    };

    const step = () => {
      if (cancelled) return;
      const now = performance.now();
      const rawDt = Math.min(1.0, (now - lastTime) / 1000);
      lastTime = now;

      if (!document.hidden && speedRef.current > 0) {
        saveAccumulator += rawDt;
        const { next, events } = tickSimulation(stateRef.current, rawDt, speedRef.current);
        stateRef.current = next;
        setState(next);

        if (events.incidentSpawned) {
          playIncidentAlert(next.soundEnabled);
          pushToast('Ada kejadian jalan raya yang memerlukan keputusan Anda.', 'warning');
        } else if (events.tripCompletedCount > 0 && events.revenueEarned > 0) {
          playCashChime(next.soundEnabled);
        }

        if (events.arrivals.length > 0) {
          for (const arrival of events.arrivals) {
            const profitText = `${arrival.netProfit >= 0 ? '+' : ''}${formatRupiah(arrival.netProfit, true)}`;
            pushToast(
              `${arrival.busHullNumber} tiba di ${arrival.destinationName}`,
              'arrival',
              `${arrival.passengers} penumpang · ${arrival.onTime ? 'Tepat waktu' : 'Terlambat'} · ${profitText}`
            );
          }
        }

        if (events.restStops.length > 0) {
          for (const rs of events.restStops) {
            pushToast(
              `${rs.busHullNumber} istirahat di Rest Area`,
              'warning',
              `${rs.driverName} ${rs.reason === 'kritis' ? 'sangat lelah' : 'wajib istirahat 4 jam'} · delay +${rs.delayMinutes} mnt`
            );
          }
        }

        if (events.daySummary) {
          const ds = events.daySummary;
          const statusText =
            ds.netOperatingProfit > 0
              ? 'LABA'
              : ds.netOperatingProfit < 0
              ? 'RUGI'
              : 'IMPAS';
          pushToast(
            `Ringkasan ${ds.weekday}: ${statusText} ${formatRupiah(ds.netOperatingProfit, true)}`,
            ds.netOperatingProfit >= 0 ? 'success' : 'warning',
            `${ds.tripsCompleted} trip · ${ds.passengersCarried} pnp · Masuk ${formatRupiah(ds.revenue, true)} · Beban ${formatRupiah(ds.operatingExpense, true)}`
          );
        }

        if (events.seasonChanged) {
          const sc = events.seasonChanged;
          const extra =
            sc.fareCapMultiplier > 1
              ? ` · Tuslah +${Math.round((sc.fareCapMultiplier - 1) * 100)}%`
              : '';
          pushToast(
            `Kalender: ${sc.eventName} (${sc.badgeLabel})`,
            sc.demandMultiplier >= 1.25 ? 'arrival' : 'info',
            `${sc.description}${extra}`
          );
        }

        if (events.toast) {
          pushToast(events.toast, 'info');
        }

        if (saveAccumulator >= 15) {
          saveAccumulator = 0;
          saveState(stateRef.current);
        }
      }

      scheduleNext();
    };

    scheduleNext();
    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
    };
  }, [phase, pushToast]);

  const mutateAndSave = useCallback((updater: (prev: GameStateSnapshot) => GameStateSnapshot) => {
    setState((prev) => {
      const next = updater(prev);
      stateRef.current = next;
      saveState(next);
      return next;
    });
  }, []);

  const handleStartNew = (companyName: string, homeCityId = 'jakarta') => {
    clearSavedState();
    const fresh = createInitialState(companyName, homeCityId);
    const branchName = getCityById(fresh.homeCityId)?.name ?? 'Jakarta';
    savedOnLoad.current = fresh;
    stateRef.current = fresh;
    setState(fresh);
    saveState(fresh);
    setSelectedBusId(fresh.buses[0]?.id ?? null);
    setFleetSubTab(fresh.buses.length === 0 ? 'dealer' : 'garasi');
    setActiveTab('peta');
    setSpeed(1);
    setPhase('PLAYING');
    playUpgradeClick(true);
    pushToast(
      `${fresh.companyName} resmi berdiri di cabang ${branchName} (modal Rp 4,00 M).`,
      'success',
      'Buat rute dari pool cabang langsung di Peta atau tab Rute.'
    );
  };

  const handleOpenBranch = (cityId: string) => {
    const city = getCityById(cityId);
    if (!city) return;
    const currentBranches = stateRef.current.branchCityIds ?? [stateRef.current.homeCityId ?? 'jakarta'];
    if (currentBranches.includes(cityId)) {
      pushToast(`Cabang ${city.name} sudah aktif.`, 'info');
      return;
    }
    const cost = getBranchOpenCost(city);
    if (stateRef.current.cash < cost) {
      pushToast(
        `Saldo belum cukup untuk membuka cabang ${city.name} (${formatRupiah(cost, true)}).`,
        'warning'
      );
      return;
    }
    mutateAndSave((prev) => {
      const branches = prev.branchCityIds ?? [prev.homeCityId ?? 'jakarta'];
      if (branches.includes(cityId)) return prev;
      return {
        ...prev,
        cash: prev.cash - cost,
        branchCityIds: [...branches, cityId],
        currentLedger: {
          ...prev.currentLedger,
          upgradePurchaseExpense: prev.currentLedger.upgradePurchaseExpense + cost,
        },
        logs: addLog(
          prev.logs,
          prev.day,
          prev.minutesOfDay,
          'rute',
          `Cabang pool baru dibuka di ${city.name} (${city.island}).`,
          -cost
        ),
      };
    });
    playUpgradeClick(stateRef.current.soundEnabled);
    pushToast(
      `Cabang ${city.name} resmi dibuka!`,
      'success',
      'Rute dari/ke kota ini sekarang bisa langsung diberangkatkan.'
    );
  };

  const handleContinue = () => {
    if (savedOnLoad.current) {
      setState(savedOnLoad.current);
      stateRef.current = savedOnLoad.current;
      setFleetSubTab(savedOnLoad.current.buses.length === 0 ? 'dealer' : 'garasi');
    }
    setActiveTab('peta');
    setSpeed(1);
    setPhase('PLAYING');
    playUiTick(stateRef.current.soundEnabled);
  };

  const handleTutorialNavigate = useCallback((tab: ActiveTab, nextFleetSubTab?: FleetSubTab) => {
    if (nextFleetSubTab) setFleetSubTab(nextFleetSubTab);
    setActiveTab(tab);
  }, []);

  const handleDismissTutorial = useCallback(() => {
    mutateAndSave((prev) => ({ ...prev, tutorialDismissed: true }));
  }, [mutateAndSave]);

  const handleOpenTutorial = useCallback(() => {
    mutateAndSave((prev) => ({ ...prev, tutorialDismissed: false }));
  }, [mutateAndSave]);

  const handleResolveIncident = (incidentId: string, option: IncidentOption) => {
    mutateAndSave((prev) => {
      const inc = prev.activeIncidents.find((i) => i.id === incidentId);
      if (!inc) return prev;
      if (option.cost > 0 && prev.cash < option.cost) return prev;

      const currentLedger = { ...prev.currentLedger };
      if (option.cost > 0) currentLedger.incidentExpense += option.cost;
      else if (option.cost < 0) currentLedger.charterRevenue += -option.cost;

      const buses = prev.buses.map((b) => {
        if (b.id !== inc.busId) return b;
        const nextComponents =
          option.conditionDelta !== 0
            ? {
                tires: Math.max(8, Math.min(100, b.components.tires + option.conditionDelta)),
                brakes: Math.max(8, Math.min(100, b.components.brakes + option.conditionDelta)),
                oil: Math.max(8, Math.min(100, b.components.oil + option.conditionDelta * 0.6)),
              }
            : b.components;
        return {
          ...b,
          activeIncidentId: null,
          status: 'berjalan' as const,
          components: nextComponents,
          condition: computeComponentCondition(nextComponents),
          fuelLiters: option.fuelDelta ? Math.max(0, b.fuelLiters + option.fuelDelta) : b.fuelLiters,
          delaySecondsRemaining:
            b.delaySecondsRemaining + option.delayMinutes / GAME_MINUTES_PER_REAL_SECOND_AT_1X,
          legElapsedMinutes: b.legElapsedMinutes + option.delayMinutes,
          totalExpenses: b.totalExpenses + (option.cost > 0 ? option.cost : 0),
          totalRevenue: b.totalRevenue + (option.cost < 0 ? -option.cost : 0),
          lastLegNote: `Keputusan diterapkan: ${option.label}`,
        };
      });

      const targetBus = prev.buses.find((b) => b.id === inc.busId);
      const drivers =
        targetBus?.driverId && (inc.category === 'sopir' || inc.category === 'restarea')
          ? prev.drivers.map((d) => {
              if (d.id !== targetBus.driverId) return d;
              const boost =
                option.id === 'rest_area' ? 38 : option.id === 'rm_premium' ? 18 : option.id === 'rm_standar' ? 10 : 0;
              return {
                ...d,
                stamina: Math.min(100, d.stamina + boost),
                continuousDriveMinutes:
                  boost > 0 ? 0 : d.continuousDriveMinutes ?? 0,
              };
            })
          : prev.drivers;

      const logs = addLog(
        prev.logs,
        prev.day,
        prev.minutesOfDay,
        'insiden',
        `${inc.busHullNumber}: ${option.label} (${inc.title}).`,
        option.cost !== 0 ? -option.cost : undefined
      );

      if (option.cost < 0) playCashChime(prev.soundEnabled);
      else playUiTick(prev.soundEnabled);

      return {
        ...prev,
        cash: prev.cash - option.cost,
        reputation: Math.max(10, Math.min(100, prev.reputation + option.reputationDelta)),
        buses,
        drivers,
        activeIncidents: prev.activeIncidents.filter((i) => i.id !== incidentId),
        currentLedger,
        logs,
      };
    });
    pushToast(`Keputusan diterapkan: ${option.label}`, 'success');
  };

  const handleUpgradeBus = (busId: string, kind: 'engine' | 'fuelTank' | 'suspension') => {
    const target = stateRef.current.buses.find((b) => b.id === busId);
    if (!target) return;
    if (!isBusAtTerminal(target)) {
      pushToast(
        `${target.hullNumber} sedang di luar terminal. Tarik ke terminal dulu untuk upgrade.`,
        'warning'
      );
      return;
    }
    const currentLv = target.upgrades[kind];
    if (currentLv >= 5) return;
    const nextTier = getUpgradeTier(kind, currentLv + 1);
    if (stateRef.current.cash < nextTier.cost) {
      pushToast('Saldo kas belum mencukupi untuk upgrade ini.', 'warning');
      return;
    }

    mutateAndSave((prev) => {
      const buses = prev.buses.map((b) => {
        if (b.id !== busId) return b;
        const upgraded: Bus = {
          ...b,
          upgrades: {
            ...b.upgrades,
            [kind]: b.upgrades[kind] + 1,
          },
          totalExpenses: b.totalExpenses + nextTier.cost,
        };
        if (kind === 'fuelTank') {
          const stats = computeBusStats(upgraded);
          upgraded.fuelLiters = Math.min(stats.tankCapacityLiters, upgraded.fuelLiters + 60);
        }
        return upgraded;
      });
      const currentLedger = {
        ...prev.currentLedger,
        upgradePurchaseExpense: prev.currentLedger.upgradePurchaseExpense + nextTier.cost,
      };
      const kindLabel =
        kind === 'engine' ? 'Mesin' : kind === 'fuelTank' ? 'Tangki BBM' : 'Suspensi';
      const logs = addLog(
        prev.logs,
        prev.day,
        prev.minutesOfDay,
        'bengkel',
        `${target.hullNumber} upgrade ${kindLabel} ke Lv.${currentLv + 1} (${nextTier.label}).`,
        -nextTier.cost
      );
      return {
        ...prev,
        cash: prev.cash - nextTier.cost,
        buses,
        currentLedger,
        logs,
      };
    });
    playUpgradeClick(stateRef.current.soundEnabled);
    pushToast(
      `Upgrade selesai: ${target.hullNumber} sekarang menggunakan ${nextTier.label}.`,
      'success'
    );
  };

  const handleRefuelBus = (busId: string) => {
    const target = stateRef.current.buses.find((b) => b.id === busId);
    if (!target) return;
    const stats = computeBusStats(target);
    const needed = Math.max(0, stats.tankCapacityLiters - target.fuelLiters);
    if (needed < 5) return;
    const cost = Math.round(needed * stateRef.current.dieselPricePerLiter);
    if (stateRef.current.cash < cost) {
      pushToast('Saldo kas tidak cukup untuk mengisi solar penuh.', 'warning');
      return;
    }

    mutateAndSave((prev) => ({
      ...prev,
      cash: prev.cash - cost,
      buses: prev.buses.map((b) =>
        b.id === busId
          ? {
              ...b,
              fuelLiters: computeBusStats(b).tankCapacityLiters,
              totalExpenses: b.totalExpenses + cost,
              status: b.status === 'isi_bbm' ? 'berjalan' : b.status,
              delaySecondsRemaining: b.status === 'isi_bbm' ? 0 : b.delaySecondsRemaining,
            }
          : b
      ),
      currentLedger: {
        ...prev.currentLedger,
        fuelExpense: prev.currentLedger.fuelExpense + cost,
      },
      logs: addLog(
        prev.logs,
        prev.day,
        prev.minutesOfDay,
        'bengkel',
        `${target.hullNumber} diisi solar penuh (+${Math.round(needed)} L).`,
        -cost
      ),
    }));
    playUiTick(stateRef.current.soundEnabled);
    pushToast(`${target.hullNumber} terisi solar penuh.`, 'success');
  };

  const handleServiceBus = (busId: string, part: ServicePart = 'all') => {
    const target = stateRef.current.buses.find((b) => b.id === busId);
    if (!target) return;
    if (!isBusAtTerminal(target)) {
      pushToast(
        `${target.hullNumber} sedang beroperasi di luar terminal. Tarik ke terminal dulu untuk servis bengkel.`,
        'warning'
      );
      return;
    }
    const cost = getServicePartCost(target, part);
    if (stateRef.current.cash < cost) {
      pushToast('Saldo kas tidak cukup untuk biaya servis ini.', 'warning');
      return;
    }
    const partLabel =
      part === 'tires'
        ? 'penggantian ban'
        : part === 'brakes'
        ? 'servis kampas rem'
        : part === 'oil'
        ? 'ganti oli & tune-up mesin'
        : 'servis penuh';

    mutateAndSave((prev) => ({
      ...prev,
      cash: prev.cash - cost,
      buses: prev.buses.map((b) => {
        if (b.id !== busId) return b;
        const nextComponents = {
          tires: part === 'all' || part === 'tires' ? 100 : b.components.tires,
          brakes: part === 'all' || part === 'brakes' ? 100 : b.components.brakes,
          oil: part === 'all' || part === 'oil' ? 100 : b.components.oil,
        };
        const isFull = part === 'all';
        return {
          ...b,
          components: nextComponents,
          condition: computeComponentCondition(nextComponents),
          status: isFull && b.routeId ? 'perbaikan' : b.status,
          repairTimeRemaining: isFull && b.routeId ? 3.5 : b.repairTimeRemaining,
          totalExpenses: b.totalExpenses + cost,
        };
      }),
      currentLedger: {
        ...prev.currentLedger,
        maintenanceExpense: prev.currentLedger.maintenanceExpense + cost,
      },
      logs: addLog(
        prev.logs,
        prev.day,
        prev.minutesOfDay,
        'bengkel',
        `${target.hullNumber} menjalani ${partLabel}.`,
        -cost
      ),
    }));
    playUpgradeClick(stateRef.current.soundEnabled);
    pushToast(`${target.hullNumber}: ${partLabel} selesai.`, 'success');
  };

  const handleUpdateAutoRepair = (enabled: boolean, threshold: number) => {
    const safeThreshold = clampAutoRepairThreshold(threshold);
    const wasEnabled = Boolean(stateRef.current.autoRepairEnabled);
    mutateAndSave((prev) => ({
      ...prev,
      autoRepairEnabled: enabled,
      autoRepairThreshold: safeThreshold,
    }));
    if (wasEnabled !== enabled) {
      playUiTick(stateRef.current.soundEnabled);
      pushToast(
        enabled
          ? `Auto-perbaiki aktif (servis otomatis di ≤ ${safeThreshold}%).`
          : 'Auto-perbaiki dinonaktifkan.',
        enabled ? 'success' : 'info'
      );
    }
  };

  const handleChangeDrivingStyle = (busId: string, drivingStyle: DrivingStyle) => {
    mutateAndSave((prev) => ({
      ...prev,
      buses: prev.buses.map((b) => (b.id === busId ? { ...b, drivingStyle } : b)),
    }));
    playUiTick(stateRef.current.soundEnabled);
  };

  const handleWashBus = (busId: string) => {
    const target = stateRef.current.buses.find((b) => b.id === busId);
    if (!target || target.cleanliness >= 96) return;
    if (!isBusAtTerminal(target)) {
      pushToast(
        `${target.hullNumber} sedang di luar terminal. Tarik ke terminal dulu untuk mencuci bus.`,
        'warning'
      );
      return;
    }
    if (stateRef.current.cash < BUS_WASH_COST) {
      pushToast('Saldo kas belum cukup untuk mencuci bus.', 'warning');
      return;
    }

    mutateAndSave((prev) => ({
      ...prev,
      cash: prev.cash - BUS_WASH_COST,
      buses: prev.buses.map((b) =>
        b.id === busId
          ? {
              ...b,
              cleanliness: 100,
              totalExpenses: b.totalExpenses + BUS_WASH_COST,
            }
          : b
      ),
      currentLedger: {
        ...prev.currentLedger,
        maintenanceExpense: prev.currentLedger.maintenanceExpense + BUS_WASH_COST,
      },
      logs: addLog(
        prev.logs,
        prev.day,
        prev.minutesOfDay,
        'bengkel',
        `${target.hullNumber} selesai dicuci di Cuci Bus Otomatis.`,
        -BUS_WASH_COST
      ),
    }));
    playWashSound(stateRef.current.soundEnabled);
    pushToast(`${target.hullNumber} dicuci bersih hingga mengilap!`, 'success');
  };

  const handleUpdateLivery = (busId: string, baseColor: string, stripeColor: string) => {
    const target = stateRef.current.buses.find((b) => b.id === busId);
    if (!target || !isBusAtTerminal(target)) {
      if (target) {
        pushToast(`${target.hullNumber} harus berada di terminal untuk mengganti livery.`, 'warning');
      }
      return;
    }
    mutateAndSave((prev) => ({
      ...prev,
      buses: prev.buses.map((b) =>
        b.id === busId ? { ...b, liveryColor: baseColor, liveryStripe: stripeColor } : b
      ),
    }));
  };

  const handleUpdateRimColor = (busId: string, rimColor: string) => {
    const target = stateRef.current.buses.find((b) => b.id === busId);
    if (!target || !isBusAtTerminal(target)) {
      if (target) {
        pushToast(`${target.hullNumber} harus berada di terminal untuk mengganti velg.`, 'warning');
      }
      return;
    }
    mutateAndSave((prev) => ({
      ...prev,
      buses: prev.buses.map((b) => (b.id === busId ? { ...b, rimColor } : b)),
    }));
    playUiTick(stateRef.current.soundEnabled);
  };

  const handleBuyAccessory = (busId: string, kind: AccessoryKind) => {
    const target = stateRef.current.buses.find((b) => b.id === busId);
    if (!target) return;
    if (!isBusAtTerminal(target)) {
      pushToast(
        `${target.hullNumber} sedang di luar terminal. Tarik ke terminal dulu untuk memasang variasi.`,
        'warning'
      );
      return;
    }
    const price = ACCESSORY_PRICES[kind];
    if (
      (kind === 'strobo' && target.hasStrobo) ||
      (kind === 'wingSpoiler' && target.hasWingSpoiler) ||
      (kind === 'uprightExhaust' && target.hasUprightExhaust) ||
      (kind === 'basuriHorn' && target.hornStyle === 'basuri')
    ) {
      return;
    }
    if (stateRef.current.cash < price) {
      pushToast('Saldo kas belum cukup untuk memasang aksesoris ini.', 'warning');
      return;
    }

    const labelMap: Record<AccessoryKind, string> = {
      strobo: 'Lampu Strobo LED',
      wingSpoiler: 'Wing Spoiler',
      uprightExhaust: 'Knalpot Tegak Krom',
      basuriHorn: 'Klakson Basuri',
    };

    mutateAndSave((prev) => ({
      ...prev,
      cash: prev.cash - price,
      buses: prev.buses.map((b) => {
        if (b.id !== busId) return b;
        return {
          ...b,
          hasStrobo: kind === 'strobo' ? true : b.hasStrobo,
          hasWingSpoiler: kind === 'wingSpoiler' ? true : b.hasWingSpoiler,
          hasUprightExhaust: kind === 'uprightExhaust' ? true : b.hasUprightExhaust,
          hornStyle: kind === 'basuriHorn' ? 'basuri' : b.hornStyle,
          totalExpenses: b.totalExpenses + price,
        };
      }),
      currentLedger: {
        ...prev.currentLedger,
        upgradePurchaseExpense: prev.currentLedger.upgradePurchaseExpense + price,
      },
      logs: addLog(
        prev.logs,
        prev.day,
        prev.minutesOfDay,
        'bengkel',
        `${target.hullNumber} memasang aksesoris ${labelMap[kind]}.`,
        -price
      ),
    }));
    if (kind === 'basuriHorn') {
      playBasuriHorn(stateRef.current.soundEnabled);
    } else {
      playUpgradeClick(stateRef.current.soundEnabled);
    }
    pushToast(`${labelMap[kind]} terpasang pada ${target.hullNumber}!`, 'success');
  };

  const handleHireDriver = (driverId: string) => {
    const candidate = stateRef.current.availableDrivers.find((d) => d.id === driverId);
    if (!candidate) return;
    if (stateRef.current.cash < candidate.hireCost) {
      pushToast('Saldo kas belum cukup untuk merekrut sopir ini.', 'warning');
      return;
    }

    mutateAndSave((prev) => ({
      ...prev,
      cash: prev.cash - candidate.hireCost,
      drivers: [...prev.drivers, { ...candidate, assignedBusId: null }],
      availableDrivers: prev.availableDrivers.filter((d) => d.id !== driverId),
      currentLedger: {
        ...prev.currentLedger,
        maintenanceExpense: prev.currentLedger.maintenanceExpense + candidate.hireCost,
      },
      logs: addLog(
        prev.logs,
        prev.day,
        prev.minutesOfDay,
        'keuangan',
        `Sopir baru direkrut: ${candidate.name} (${candidate.rank}).`,
        -candidate.hireCost
      ),
    }));
    playUpgradeClick(stateRef.current.soundEnabled);
    pushToast(`${candidate.name} resmi bergabung dengan perusahaan Anda.`, 'success');
  };

  const syncDriversAssignedBus = (buses: Bus[], drivers: GameStateSnapshot['drivers']) => {
    const map = new Map<string, string>();
    for (const b of buses) {
      if (b.driverId) map.set(b.driverId, b.id);
      if (b.backupDriverId && b.backupDriverId !== b.driverId) map.set(b.backupDriverId, b.id);
    }
    return drivers.map((d) => ({
      ...d,
      assignedBusId: map.get(d.id) ?? null,
    }));
  };

  const handleAssignDriver = (busId: string, driverId: string | null) => {
    mutateAndSave((prev) => {
      const targetBus = prev.buses.find((b) => b.id === busId);
      if (!targetBus) return prev;

      const buses = prev.buses.map((b) => {
        if (b.id === busId) {
          // Jika sopir ini sebelumnya cadangan di bus yang sama, tukar posisi dengan sopir utama
          if (driverId && b.backupDriverId === driverId) {
            return { ...b, driverId, backupDriverId: b.driverId ?? null };
          }
          return { ...b, driverId };
        }
        let nextPrimary = b.driverId;
        let nextBackup = b.backupDriverId ?? null;
        if (driverId && nextPrimary === driverId) nextPrimary = null;
        if (driverId && nextBackup === driverId) nextBackup = null;
        if (nextPrimary !== b.driverId || nextBackup !== (b.backupDriverId ?? null)) {
          return { ...b, driverId: nextPrimary, backupDriverId: nextBackup };
        }
        return b;
      });

      return { ...prev, buses, drivers: syncDriversAssignedBus(buses, prev.drivers) };
    });
    playUiTick(stateRef.current.soundEnabled);
  };

  const handleAssignBackupDriver = (busId: string, driverId: string | null) => {
    mutateAndSave((prev) => {
      const targetBus = prev.buses.find((b) => b.id === busId);
      if (!targetBus) return prev;

      const buses = prev.buses.map((b) => {
        if (b.id === busId) {
          // Jika sopir ini sebelumnya sopir utama di bus yang sama, tukar posisi
          if (driverId && b.driverId === driverId) {
            return { ...b, driverId: b.backupDriverId ?? null, backupDriverId: driverId };
          }
          return { ...b, backupDriverId: driverId };
        }
        let nextPrimary = b.driverId;
        let nextBackup = b.backupDriverId ?? null;
        if (driverId && nextPrimary === driverId) nextPrimary = null;
        if (driverId && nextBackup === driverId) nextBackup = null;
        if (nextPrimary !== b.driverId || nextBackup !== (b.backupDriverId ?? null)) {
          return { ...b, driverId: nextPrimary, backupDriverId: nextBackup };
        }
        return b;
      });

      return { ...prev, buses, drivers: syncDriversAssignedBus(buses, prev.drivers) };
    });
    playUiTick(stateRef.current.soundEnabled);
  };

  const handleSwapBusDrivers = (busId: string) => {
    const bus = stateRef.current.buses.find((b) => b.id === busId);
    if (!bus || (!bus.driverId && !bus.backupDriverId)) return;
    mutateAndSave((prev) => {
      const buses = prev.buses.map((b) => {
        if (b.id !== busId) return b;
        return {
          ...b,
          driverId: b.backupDriverId ?? null,
          backupDriverId: b.driverId ?? null,
        };
      });
      const drivers = syncDriversAssignedBus(buses, prev.drivers).map((d) =>
        d.assignedBusId === busId ? { ...d, continuousDriveMinutes: 0 } : d
      );
      return { ...prev, buses, drivers };
    });
    playUiTick(stateRef.current.soundEnabled);
    pushToast(`Posisi sopir ${bus.hullNumber} berhasil ditukar.`, 'success');
  };

  const handleReleaseDriver = (driverId: string) => {
    mutateAndSave((prev) => {
      const buses = prev.buses.map((b) => {
        const nextPrimary = b.driverId === driverId ? null : b.driverId;
        const nextBackup = b.backupDriverId === driverId ? null : b.backupDriverId ?? null;
        if (nextPrimary !== b.driverId || nextBackup !== (b.backupDriverId ?? null)) {
          return { ...b, driverId: nextPrimary, backupDriverId: nextBackup };
        }
        return b;
      });
      return { ...prev, buses, drivers: syncDriversAssignedBus(buses, prev.drivers) };
    });
    playUiTick(stateRef.current.soundEnabled);
  };

  const handleRenameBus = (busId: string, name: string, hullNumber: string) => {
    mutateAndSave((prev) => ({
      ...prev,
      buses: prev.buses.map((b) =>
        b.id === busId ? { ...b, name, hullNumber: hullNumber || b.hullNumber } : b
      ),
    }));
  };

  const handleAssignRoute = (
    busId: string,
    routeId: string | null,
    preferredOriginCityId?: string
  ) => {
    if (routeId) {
      const checkState = stateRef.current;
      const checkRoute = getRouteById(routeId, checkState.customRoutes);
      const branches = checkState.branchCityIds ?? [checkState.homeCityId ?? 'jakarta'];
      if (checkRoute && !isRouteConnectedToBranches(checkRoute, branches)) {
        const fromName = getCityById(checkRoute.fromCityId)?.name ?? checkRoute.fromCityId;
        const toName = getCityById(checkRoute.toCityId)?.name ?? checkRoute.toCityId;
        pushToast(
          `Rute ${fromName} – ${toName} belum terhubung ke cabang Anda.`,
          'warning',
          `Buka cabang di ${fromName} atau ${toName} dulu agar bus selalu berangkat dari pool cabang.`
        );
        return;
      }
    }

    mutateAndSave((prev) => {
      const target = prev.buses.find((b) => b.id === busId);
      if (!target) return prev;
      const route = getRouteById(routeId, prev.customRoutes);
      const branches = prev.branchCityIds ?? [prev.homeCityId ?? 'jakarta'];
      if (route && !isRouteConnectedToBranches(route, branches)) return prev;
      const direction = route
        ? getRouteDirectionFromBranch(route, branches, preferredOriginCityId)
        : ('outbound' as const);
      const rState = routeId ? prev.routeStates[routeId] : undefined;
      const currentHour = Math.floor(((prev.minutesOfDay % 1440) + 1440) % 1440 / 60);
      const opEnabled = Boolean(target.operatingScheduleEnabled);
      const opStart = target.operatingStartHour ?? 6;
      const opEnd = target.operatingEndHour ?? 22;
      const outsideOpWindow = Boolean(
        route && opEnabled && !isHourWithinOperatingWindow(currentHour, opStart, opEnd)
      );

      const times = normalizeDepartureTimes(rState?.departureTimes);
      const isScheduled = Boolean(route && rState?.scheduleEnabled && times.length > 0);
      const nextDep = isScheduled ? getNextDepartureInfo(prev.minutesOfDay, times) : null;
      const waitForSchedule = Boolean(
        outsideOpWindow || (isScheduled && nextDep && nextDep.minutesUntil > 10)
      );

      const pax =
        route && rState && !waitForSchedule
          ? computeEstimatedTripPassengers(
              route,
              rState.fare,
              target,
              prev.reputation,
              prev.day,
              prev.minutesOfDay
            )
          : 0;
      const planned = route ? computePlannedLegMinutes(target, route) : 180;
      const label = route ? getRouteLabel(route, direction) : '';
      const homeName = getCityById(prev.homeCityId)?.name ?? 'Pool';

      const waitNote = outsideOpWindow
        ? `Di luar jam operasi (${formatOperatingWindow(opStart, opEnd)}) · aktif ${formatHour(opStart)}`
        : nextDep
        ? `Di terminal · menunggu jadwal ${nextDep.timeStr}`
        : `Ditugaskan ke ${label}`;

      const buses = prev.buses.map((b) =>
        b.id === busId
          ? {
              ...b,
              routeId,
              status: routeId
                ? waitForSchedule
                  ? ('siap' as const)
                  : ('berjalan' as const)
                : ('siap' as const),
              progress: 0,
              legElapsedMinutes: 0,
              legPlannedMinutes: planned,
              direction,
              passengersOnBoard: pax,
              delaySecondsRemaining: 0,
              activeIncidentId: null,
              lastLegNote: route
                ? waitForSchedule
                  ? waitNote
                  : `Ditugaskan ke ${label}`
                : `Pool ${homeName}`,
            }
          : b
      );

      const activeIncidents = prev.activeIncidents.filter((i) => i.busId !== busId);
      const logs = addLog(
        prev.logs,
        prev.day,
        prev.minutesOfDay,
        'rute',
        route
          ? waitForSchedule
            ? `${target.hullNumber} disiagakan di ${label} (${
                outsideOpWindow
                  ? `menunggu jam operasi ${formatHour(opStart)}`
                  : `menunggu jadwal ${nextDep?.timeStr}`
              }).`
            : `${target.hullNumber} diberangkatkan melayani ${label}.`
          : `${target.hullNumber} ditarik ke pool cabang ${homeName}.`
      );

      return { ...prev, buses, activeIncidents, logs };
    });
    playUiTick(stateRef.current.soundEnabled);
    if (routeId) {
      const r = getRouteById(routeId, stateRef.current.customRoutes);
      const branches = stateRef.current.branchCityIds ?? [stateRef.current.homeCityId ?? 'jakarta'];
      const dir = r ? getRouteDirectionFromBranch(r, branches, preferredOriginCityId) : 'outbound';
      const target = stateRef.current.buses.find((b) => b.id === busId);
      const currentHour = Math.floor(((stateRef.current.minutesOfDay % 1440) + 1440) % 1440 / 60);
      const opEnabled = Boolean(target?.operatingScheduleEnabled);
      const opStart = target?.operatingStartHour ?? 6;
      const opEnd = target?.operatingEndHour ?? 22;
      const outsideOpWindow = Boolean(
        r && opEnabled && !isHourWithinOperatingWindow(currentHour, opStart, opEnd)
      );
      const rs = stateRef.current.routeStates[routeId];
      const times = normalizeDepartureTimes(rs?.departureTimes);
      const nextDep = rs?.scheduleEnabled && times.length > 0 ? getNextDepartureInfo(stateRef.current.minutesOfDay, times) : null;
      if (outsideOpWindow) {
        pushToast(`Di luar jam operasi bus · mulai berangkat pukul ${formatHour(opStart)}.`, 'info');
      } else if (r && nextDep && nextDep.minutesUntil > 10) {
        pushToast(`Armada disiagakan di terminal · menunggu jadwal ${nextDep.timeStr}.`, 'info');
      } else if (r) {
        pushToast(`Armada berangkat di rute ${getRouteLabel(r, dir)}.`, 'info');
      }
    }
  };

  const handleUpdateBusOperatingSchedule = (
    busId: string,
    enabled: boolean,
    startHour: number,
    endHour: number
  ) => {
    const s = Math.max(0, Math.min(23, Math.floor(startHour)));
    const e = Math.max(0, Math.min(23, Math.floor(endHour)));
    mutateAndSave((prev) => ({
      ...prev,
      buses: prev.buses.map((b) =>
        b.id === busId
          ? {
              ...b,
              operatingScheduleEnabled: enabled,
              operatingStartHour: s,
              operatingEndHour: e,
            }
          : b
      ),
    }));
    playUiTick(stateRef.current.soundEnabled);
  };

  const handleCreateCustomRoute = (fromCityId: string, toCityId: string, assignBusId?: string) => {
    const branches = stateRef.current.branchCityIds ?? [stateRef.current.homeCityId ?? 'jakarta'];
    let originId = fromCityId;
    let destId = toCityId;
    const fromIsBranch = branches.includes(originId);
    const toIsBranch = branches.includes(destId);

    if (!fromIsBranch && !toIsBranch) {
      const fromName = getCityById(originId)?.name ?? originId;
      pushToast(
        `Rute harus dimulai dari pool cabang aktif Anda.`,
        'warning',
        `Pilih kota cabang Anda sebagai asal atau buka cabang di ${fromName} terlebih dahulu.`
      );
      return;
    }
    if (!fromIsBranch && toIsBranch) {
      originId = toCityId;
      destId = fromCityId;
    }

    const newRoute = buildCustomRoute(originId, destId);
    if (!newRoute) return;

    const existing = getAllRoutes(stateRef.current.customRoutes).find(
      (r) =>
        (r.fromCityId === originId && r.toCityId === destId) ||
        (r.fromCityId === destId && r.toCityId === originId)
    );
    if (existing) {
      if (assignBusId) handleAssignRoute(assignBusId, existing.id, originId);
      else pushToast(`Rute ${getRouteLabel(existing, 'outbound')} sudah ada di daftar.`, 'info');
      return;
    }

    mutateAndSave((prev) => {
      const customRoutes = [...(prev.customRoutes ?? []), newRoute];
      const routeStates = {
        ...prev.routeStates,
        [newRoute.id]: {
          routeId: newRoute.id,
          unlocked: true,
          fare: newRoute.recommendedFare,
          autoLoop: true,
          scheduleEnabled: false,
          departureTimes: getDefaultDepartureTimes(newRoute),
        },
      };
      const logs = addLog(
        prev.logs,
        prev.day,
        prev.minutesOfDay,
        'rute',
        `Rute bebas ditambahkan (gratis): ${getRouteLabel(newRoute, 'outbound')} (${newRoute.distanceKm} km).`
      );
      return { ...prev, customRoutes, routeStates, logs };
    });

    playUpgradeClick(stateRef.current.soundEnabled);
    pushToast(`Rute ${getRouteLabel(newRoute, 'outbound')} berhasil dibuat dari pool cabang!`, 'success');
    if (assignBusId) {
      handleAssignRoute(assignBusId, newRoute.id, originId);
    }
  };

  const handleBuyBus = (chassisId: ChassisId, liveryColor: string, liveryStripe: string) => {
    const spec = CHASSIS_SPECS[chassisId];
    if (stateRef.current.cash < spec.purchasePrice) {
      pushToast('Saldo kas belum mencukupi untuk membeli armada ini.', 'warning');
      return;
    }

    const seq = stateRef.current.nextBusSequence;
    const hullNumber = `NT-${String(seq).padStart(2, '0')}`;
    const name = DEFAULT_BUS_NAMES[(seq - 1) % DEFAULT_BUS_NAMES.length];
    const newId = `bus-${Date.now()}`;

    const newBus: Bus = {
      id: newId,
      hullNumber,
      name,
      chassisId,
      liveryColor,
      liveryStripe,
      rimColor: '#D0D7E2',
      hasStrobo: false,
      hasWingSpoiler: false,
      hasUprightExhaust: false,
      hornStyle: 'standar',
      cleanliness: 100,
      driverId: null,
      routeId: null,
      status: 'siap',
      progress: 0,
      direction: 'outbound',
      fuelLiters: spec.baseTankLiters,
      condition: 100,
      components: { tires: 100, brakes: 100, oil: 100 },
      drivingStyle: 'normal',
      upgrades: { engine: 1, fuelTank: 1, suspension: 1 },
      passengersOnBoard: 0,
      totalTrips: 0,
      onTimeTrips: 0,
      lateTrips: 0,
      totalRevenue: 0,
      totalExpenses: spec.purchasePrice,
      totalKm: 0,
      legElapsedMinutes: 0,
      legPlannedMinutes: 180,
      delaySecondsRemaining: 0,
      repairTimeRemaining: 0,
      activeIncidentId: null,
      lastLegNote: 'Unit baru siap ditugaskan',
      operatingScheduleEnabled: false,
      operatingStartHour: 6,
      operatingEndHour: 22,
    };

    mutateAndSave((prev) => ({
      ...prev,
      cash: prev.cash - spec.purchasePrice,
      buses: [...prev.buses, newBus],
      nextBusSequence: prev.nextBusSequence + 1,
      currentLedger: {
        ...prev.currentLedger,
        upgradePurchaseExpense: prev.currentLedger.upgradePurchaseExpense + spec.purchasePrice,
      },
      logs: addLog(
        prev.logs,
        prev.day,
        prev.minutesOfDay,
        'bengkel',
        `Pembelian armada baru ${hullNumber} (${spec.shortLabel}).`,
        -spec.purchasePrice
      ),
    }));
    setSelectedBusId(newId);
    playUpgradeClick(stateRef.current.soundEnabled);
    pushToast(`${hullNumber} (${spec.shortLabel}) tiba di garasi Anda.`, 'success');
  };

  const handleUnlockRoute = (routeId: string) => {
    const route = ROUTES.find((r) => r.id === routeId);
    if (!route || stateRef.current.routeStates[routeId]?.unlocked) return;
    if (stateRef.current.cash < route.unlockCost) {
      pushToast('Saldo kas belum cukup untuk membuka izin rute ini.', 'warning');
      return;
    }

    mutateAndSave((prev) => ({
      ...prev,
      cash: prev.cash - route.unlockCost,
      routeStates: {
        ...prev.routeStates,
        [routeId]: { ...prev.routeStates[routeId], unlocked: true },
      },
      currentLedger: {
        ...prev.currentLedger,
        upgradePurchaseExpense: prev.currentLedger.upgradePurchaseExpense + route.unlockCost,
      },
      logs: addLog(
        prev.logs,
        prev.day,
        prev.minutesOfDay,
        'rute',
        `Izin trayek dibuka: ${getRouteLabel(route, 'outbound')}.`,
        -route.unlockCost
      ),
    }));
    playUpgradeClick(stateRef.current.soundEnabled);
    pushToast(`Rute ${getRouteLabel(route, 'outbound')} resmi dibuka.`, 'success');
  };

  const handleChangeFare = (routeId: string, fare: number) => {
    mutateAndSave((prev) => {
      const route = getRouteById(routeId, prev.customRoutes);
      const safeFare = route ? clampRouteFare(route, fare, prev.day) : fare;
      return {
        ...prev,
        routeStates: {
          ...prev.routeStates,
          [routeId]: { ...prev.routeStates[routeId], fare: safeFare },
        },
      };
    });
  };

  const handleToggleAutoLoop = (routeId: string) => {
    mutateAndSave((prev) => ({
      ...prev,
      routeStates: {
        ...prev.routeStates,
        [routeId]: {
          ...prev.routeStates[routeId],
          autoLoop: !(prev.routeStates[routeId]?.autoLoop !== false),
        },
      },
    }));
  };

  const handleToggleSchedule = (routeId: string) => {
    mutateAndSave((prev) => {
      const route = getRouteById(routeId, prev.customRoutes);
      const existing = prev.routeStates[routeId];
      const nextEnabled = !existing?.scheduleEnabled;
      const normalized = normalizeDepartureTimes(existing?.departureTimes);
      const departureTimes =
        normalized.length > 0 ? normalized : getDefaultDepartureTimes(route);
      return {
        ...prev,
        routeStates: {
          ...prev.routeStates,
          [routeId]: {
            ...existing,
            routeId,
            unlocked: true,
            fare: existing?.fare ?? route?.recommendedFare ?? 100_000,
            autoLoop: existing?.autoLoop !== false,
            scheduleEnabled: nextEnabled,
            departureTimes,
          },
        },
      };
    });
    playUiTick(stateRef.current.soundEnabled);
  };

  const handleUpdateDepartureTimes = (routeId: string, times: string[]) => {
    const clean = normalizeDepartureTimes(times);
    mutateAndSave((prev) => {
      const route = getRouteById(routeId, prev.customRoutes);
      const existing = prev.routeStates[routeId];
      return {
        ...prev,
        routeStates: {
          ...prev.routeStates,
          [routeId]: {
            ...existing,
            routeId,
            unlocked: true,
            fare: existing?.fare ?? route?.recommendedFare ?? 100_000,
            autoLoop: existing?.autoLoop !== false,
            scheduleEnabled: clean.length > 0 ? true : false,
            departureTimes: clean,
          },
        },
      };
    });
    playUiTick(stateRef.current.soundEnabled);
  };

  const handleTakeLoan = () => {
    if (stateRef.current.loanTaken) return;
    mutateAndSave((prev) => ({
      ...prev,
      cash: prev.cash + EMERGENCY_LOAN_AMOUNT,
      loanTaken: true,
      loanAmountOwed: EMERGENCY_LOAN_AMOUNT,
      logs: addLog(
        prev.logs,
        prev.day,
        prev.minutesOfDay,
        'keuangan',
        'Pinjaman darurat modal kerja dari bank diterima.',
        EMERGENCY_LOAN_AMOUNT
      ),
    }));
    playCashChime(stateRef.current.soundEnabled);
    pushToast(`Pinjaman darurat ${formatRupiah(EMERGENCY_LOAN_AMOUNT, true)} masuk ke kas.`, 'info');
  };

  const handleRepayLoan = () => {
    const owed = stateRef.current.loanAmountOwed;
    if (owed <= 0 || stateRef.current.cash < owed) return;
    mutateAndSave((prev) => ({
      ...prev,
      cash: prev.cash - owed,
      loanAmountOwed: 0,
      logs: addLog(prev.logs, prev.day, prev.minutesOfDay, 'keuangan', 'Pinjaman bank dilunasi penuh.', -owed),
    }));
    playUpgradeClick(stateRef.current.soundEnabled);
    pushToast('Pinjaman bank berhasil dilunasi.', 'success');
  };

  const toggleSound = () => {
    mutateAndSave((prev) => ({ ...prev, soundEnabled: !prev.soundEnabled }));
  };

  if (phase === 'START') {
    return (
      <StartScreen
        hasSavedGame={Boolean(savedOnLoad.current)}
        savedCompanyName={savedOnLoad.current?.companyName}
        onStartNew={handleStartNew}
        onContinue={handleContinue}
      />
    );
  }

  const navItems: Array<{ id: ActiveTab; label: string }> = [
    { id: 'peta', label: 'Peta Operasi' },
    { id: 'armada', label: 'Armada' },
    { id: 'bengkel', label: 'Bengkel' },
    { id: 'karyawan', label: 'Karyawan' },
    { id: 'rute', label: 'Rute' },
    { id: 'keuangan', label: 'Keuangan' },
  ];
  const tiredDriverCount = state.drivers.filter((d) => d.stamina < 40).length;
  const todayOperatingProfit = ledgerOperatingProfit(state.currentLedger);
  const busInTerminalCount = state.buses.filter((b) => isBusAtTerminal(b)).length;
  const todayCal = getCalendarDayInfo(state.day);

  const tutorialStatus = getTutorialStatus(state);
  const tutorialStep = state.tutorialDismissed ? null : tutorialStatus.currentStepId;
  const activeTutorialTargetTab =
    !state.tutorialDismissed && tutorialStatus.activeStep
      ? tutorialStatus.activeStep.targetTab
      : null;

  let tutorialQuickAction: (() => void) | undefined;
  let tutorialQuickActionLabel: string | undefined;
  if (!state.tutorialDismissed && tutorialStatus.activeStep) {
    const stepId = tutorialStatus.activeStep.id;
    if (stepId === 'assign-driver' && state.buses[0] && state.drivers[0]) {
      tutorialQuickAction = () => handleAssignDriver(state.buses[0].id, state.drivers[0].id);
      tutorialQuickActionLabel = `Pasang ${state.drivers[0].name.split(' ').slice(0, 2).join(' ')}`;
    } else if (stepId === 'assign-route' && state.buses[0]) {
      const target = state.buses.find((b) => !b.routeId) ?? state.buses[0];
      const branches = state.branchCityIds ?? [state.homeCityId ?? 'jakarta'];
      const starterRoute =
        getAllRoutes(state.customRoutes).find(
          (r) => r.fromCityId === state.homeCityId || r.toCityId === state.homeCityId
        ) ??
        getAllRoutes(state.customRoutes).find((r) => isRouteConnectedToBranches(r, branches));
      if (starterRoute) {
        const dir = getRouteDirectionFromBranch(starterRoute, branches, state.homeCityId);
        const destCityId = dir === 'outbound' ? starterRoute.toCityId : starterRoute.fromCityId;
        const destName = getCityById(destCityId)?.name ?? 'Tujuan';
        tutorialQuickAction = () => handleAssignRoute(target.id, starterRoute.id, state.homeCityId);
        tutorialQuickActionLabel = `Berangkatkan ${target.hullNumber} → ${destName}`;
      }
    }
  }

  return (
    <div className="min-h-screen bg-[#F4F6F9] text-slate-900 flex flex-col">
      {/* Header Top Bar 3 Zona */}
      <header className="sticky top-0 z-30 bg-white border-b border-slate-200 px-4 lg:px-6 h-14 flex items-center justify-between gap-4 lg:gap-8">
        {/* Zona 1: Brand tunggal */}
        <div className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 truncate max-w-[180px] sm:max-w-none">
          {state.companyName}
        </div>

        {/* Zona 2: Navigasi 1 baris */}
        <nav className="flex items-center gap-4 lg:gap-6 overflow-x-auto no-scrollbar">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            const isGuidedTab = activeTutorialTargetTab === item.id && !active;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (isGuidedTab && tutorialStatus.activeStep?.targetFleetSubTab) {
                    setFleetSubTab(tutorialStatus.activeStep.targetFleetSubTab);
                  }
                  setActiveTab(item.id);
                }}
                className={`relative py-4 text-sm font-medium whitespace-nowrap shrink-0 transition-colors flex items-center gap-1.5 ${
                  active
                    ? 'text-[#0369A1]'
                    : isGuidedTab
                    ? 'text-[#0369A1] font-bold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <span>{item.label}</span>
                {isGuidedTab && tutorialStatus.activeStep && (
                  <span className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-[#0369A1] text-white text-[10px] font-mono font-bold animate-guide-ring">
                    {tutorialStatus.activeStep.number}
                  </span>
                )}
                {item.id === 'peta' && state.activeIncidents.length > 0 && (
                  <span className="font-mono text-[11px] font-semibold text-[#B45309]">
                    ({state.activeIncidents.length})
                  </span>
                )}
                {item.id === 'karyawan' && tiredDriverCount > 0 && (
                  <span className="font-mono text-[11px] font-semibold text-[#B45309]">
                    ({tiredDriverCount})
                  </span>
                )}
                {item.id === 'bengkel' && busInTerminalCount > 0 && (
                  <span className="font-mono text-[11px] font-semibold text-[#15803D]">
                    ({busInTerminalCount})
                  </span>
                )}
                {active && (
                  <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#0369A1]" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zona 3: Kontrol Waktu Simulasi */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setSpeed((s) => (s === 0 ? 1 : 0))}
            className="w-8 h-8 flex items-center justify-center rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-800 shrink-0"
            title={speed === 0 ? 'Lanjutkan simulasi' : 'Jeda simulasi'}
            aria-label={speed === 0 ? 'Lanjutkan simulasi' : 'Jeda simulasi'}
          >
            {speed === 0 ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
          </button>

          <div className="hidden sm:flex items-center gap-0.5 p-0.5 bg-slate-100 rounded-lg border border-slate-200">
            {([1, 2, 4] as const).map((mult) => (
              <button
                key={mult}
                type="button"
                onClick={() => setSpeed(mult)}
                className={`px-2 py-1 text-[11px] font-mono font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  speed === mult
                    ? 'bg-white text-[#0369A1] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {mult}x
              </button>
            ))}
          </div>
        </div>
      </header>

      {/* Bar Ringkasan Operasional Tipis */}
      <div className="bg-slate-50 border-b border-slate-200 px-4 lg:px-6 h-9 flex items-center justify-between gap-4 text-xs tabular-nums">
        <div className="flex items-center gap-3 overflow-x-auto whitespace-nowrap">
          <span className="font-mono font-semibold text-slate-900" title={`Hari ke-${state.day} · ${todayCal.eventName}`}>
            {todayCal.formattedDate} · {formatClock(state.minutesOfDay)}
          </span>
          {todayCal.season !== 'normal' && (
            <button
              type="button"
              onClick={() => setActiveTab('rute')}
              title={`${todayCal.eventName} — ${todayCal.description}`}
              className={`px-2 py-0.5 rounded border text-[10.5px] font-semibold leading-none ${todayCal.badgeClass}`}
            >
              {todayCal.badgeLabel}
              {todayCal.fareCapMultiplier > 1
                ? ` +${Math.round((todayCal.fareCapMultiplier - 1) * 100)}%`
                : ''}
            </button>
          )}
          <span aria-hidden="true" className="text-slate-300">
            ·
          </span>
          <span
            className={`font-semibold ${
              state.weather === 'cerah'
                ? 'text-slate-700'
                : state.weather === 'gelombang'
                ? 'text-[#B91C1C]'
                : 'text-[#0369A1]'
            }`}
          >
            {WEATHER_META[state.weather].label}
          </span>
          <span aria-hidden="true" className="text-slate-300 hidden lg:inline">
            ·
          </span>
          <span className="text-slate-600 hidden lg:inline">
            {getTimeDemandPeriod(state.day, state.minutesOfDay).label}
          </span>
          <span aria-hidden="true" className="text-slate-300">
            ·
          </span>
          <span
            className={`font-mono font-semibold ${
              state.cash < 0 ? 'text-[#B91C1C]' : 'text-slate-900'
            }`}
          >
            {formatRupiah(state.cash)}
          </span>
          <span aria-hidden="true" className="text-slate-300">
            ·
          </span>
          <button
            type="button"
            onClick={() => setActiveTab('keuangan')}
            title="Lihat ringkasan laba rugi hari ini"
            className={`font-mono font-semibold hover:underline ${
              todayOperatingProfit > 0
                ? 'text-[#15803D]'
                : todayOperatingProfit < 0
                ? 'text-[#B91C1C]'
                : 'text-slate-600'
            }`}
          >
            Hari ini: {todayOperatingProfit > 0 ? 'Laba ' : todayOperatingProfit < 0 ? 'Rugi ' : ''}
            {formatRupiah(todayOperatingProfit, true)}
          </button>
          <span aria-hidden="true" className="text-slate-300 hidden sm:inline">
            ·
          </span>
          <span className="text-slate-600 hidden sm:inline">
            Reputasi <strong className="font-mono text-slate-900">{Math.round(state.reputation)}</strong>/100
          </span>
          <span aria-hidden="true" className="text-slate-300 hidden md:inline">
            ·
          </span>
          <span className="text-slate-600 hidden md:inline">
            Solar{' '}
            <strong className="font-mono text-slate-900">
              {formatRupiah(state.dieselPricePerLiter)}
            </strong>
            /L
            {state.dieselPricePerLiter > state.previousDieselPrice && (
              <span className="text-[#B91C1C] ml-0.5">▲</span>
            )}
            {state.dieselPricePerLiter < state.previousDieselPrice && (
              <span className="text-[#15803D] ml-0.5">▼</span>
            )}
          </span>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={state.tutorialDismissed ? handleOpenTutorial : handleDismissTutorial}
            className={`flex items-center gap-1 font-medium whitespace-nowrap shrink-0 ${
              !state.tutorialDismissed
                ? 'text-[#0369A1] font-semibold'
                : 'text-slate-500 hover:text-slate-900'
            }`}
            title="Tampilkan atau sembunyikan panduan awal"
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Panduan</span>
          </button>
          <span aria-hidden="true" className="text-slate-300">
            ·
          </span>
          {state.buses.length > 0 && (
            <>
              <button
                type="button"
                onClick={() => setWatchingBusId(selectedBusId ?? state.buses[0].id)}
                className="flex items-center gap-1.5 text-[#0369A1] hover:text-[#075985] font-semibold whitespace-nowrap shrink-0"
                title="Buka tampilan animasi bus di jalan raya"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Lihat Bus</span>
              </button>
              <span aria-hidden="true" className="text-slate-300">
                ·
              </span>
            </>
          )}
          <button
            type="button"
            onClick={toggleSound}
            className="flex items-center gap-1 text-slate-500 hover:text-slate-900 whitespace-nowrap shrink-0"
            title={state.soundEnabled ? 'Bisukan suara' : 'Aktifkan suara'}
            aria-label={state.soundEnabled ? 'Bisukan suara' : 'Aktifkan suara'}
          >
            {state.soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">{state.soundEnabled ? 'Suara' : 'Bisu'}</span>
          </button>
        </div>
      </div>

      {/* Konten Utama */}
      <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 lg:px-6 py-4">
        {!state.tutorialDismissed && (
          <StarterTutorial
            state={state}
            activeTab={activeTab}
            fleetSubTab={fleetSubTab}
            onNavigate={handleTutorialNavigate}
            onDismiss={handleDismissTutorial}
            onQuickAction={tutorialQuickAction}
            quickActionLabel={tutorialQuickActionLabel}
          />
        )}

        {activeTab === 'peta' && (
          <NusantaraMap
            state={state}
            selectedBusId={selectedBusId}
            onSelectBus={setSelectedBusId}
            onWatchBus={(id) => {
              setSelectedBusId(id);
              setWatchingBusId(id);
            }}
            onResolveIncident={handleResolveIncident}
            onRefuelBusNow={handleRefuelBus}
            onServiceBusNow={handleServiceBus}
            onOpenWorkshop={(id) => {
              if (id) {
                setSelectedBusId(id);
                setActiveTab('bengkel');
              } else {
                setFleetSubTab('dealer');
                setActiveTab('armada');
              }
            }}
            onOpenRoutes={() => setActiveTab('rute')}
            onCreateCustomRoute={handleCreateCustomRoute}
            onAssignBusToRoute={handleAssignRoute}
            onOpenBranch={handleOpenBranch}
            tutorialStep={tutorialStep}
          />
        )}

        {activeTab === 'armada' && (
          <FleetWorkshopView
            state={state}
            selectedBusId={selectedBusId}
            onSelectBus={setSelectedBusId}
            onWatchBus={(id) => {
              setSelectedBusId(id);
              setWatchingBusId(id);
            }}
            onOpenWorkshop={(id) => {
              setSelectedBusId(id);
              setActiveTab('bengkel');
            }}
            onChangeDrivingStyle={handleChangeDrivingStyle}
            onRenameBus={handleRenameBus}
            onAssignRoute={handleAssignRoute}
            onAssignDriver={handleAssignDriver}
            onAssignBackupDriver={handleAssignBackupDriver}
            onSwapBusDrivers={handleSwapBusDrivers}
            onUpdateOperatingSchedule={handleUpdateBusOperatingSchedule}
            onBuyBus={handleBuyBus}
            subTab={fleetSubTab}
            onSubTabChange={setFleetSubTab}
            tutorialStep={tutorialStep}
          />
        )}

        {activeTab === 'bengkel' && (
          <WorkshopView
            state={state}
            selectedBusId={selectedBusId}
            onSelectBus={setSelectedBusId}
            onWatchBus={(id) => {
              setSelectedBusId(id);
              setWatchingBusId(id);
            }}
            onUpgradeBus={handleUpgradeBus}
            onServiceBus={handleServiceBus}
            onRefuelBus={handleRefuelBus}
            onWashBus={handleWashBus}
            onUpdateLivery={handleUpdateLivery}
            onUpdateRimColor={handleUpdateRimColor}
            onBuyAccessory={handleBuyAccessory}
            onRecallToTerminal={(id) => handleAssignRoute(id, null)}
            onUpdateAutoRepair={handleUpdateAutoRepair}
            onGoToDealer={() => {
              setFleetSubTab('dealer');
              setActiveTab('armada');
            }}
          />
        )}

        {activeTab === 'karyawan' && (
          <EmployeesView
            state={state}
            onHireDriver={handleHireDriver}
            onAssignDriver={handleAssignDriver}
            onAssignBackupDriver={handleAssignBackupDriver}
            onReleaseDriver={handleReleaseDriver}
            onGoToFleetWorkshop={() => {
              setFleetSubTab('garasi');
              setActiveTab('armada');
            }}
            tutorialStep={tutorialStep}
          />
        )}

        {activeTab === 'rute' && (
          <RoutesView
            state={state}
            onUnlockRoute={handleUnlockRoute}
            onCreateCustomRoute={handleCreateCustomRoute}
            onChangeFare={handleChangeFare}
            onAssignBusToRoute={handleAssignRoute}
            onToggleAutoLoop={handleToggleAutoLoop}
            onToggleSchedule={handleToggleSchedule}
            onUpdateDepartureTimes={handleUpdateDepartureTimes}
            onOpenBranch={handleOpenBranch}
            tutorialStep={tutorialStep}
          />
        )}

        {activeTab === 'keuangan' && (
          <FinanceView
            state={state}
            onTakeLoan={handleTakeLoan}
            onRepayLoan={handleRepayLoan}
            onOpenResetConfirm={() => setShowResetConfirm(true)}
          />
        )}
      </main>

      {/* Modal Kamera Perjalanan Bus Langsung */}
      {watchingBusId && (
        <LiveRoadView
          state={state}
          busId={watchingBusId}
          onSelectBus={(id) => {
            setSelectedBusId(id);
            setWatchingBusId(id);
          }}
          onClose={() => setWatchingBusId(null)}
          onResolveIncident={handleResolveIncident}
          onRefuelBusNow={handleRefuelBus}
          onServiceBusNow={handleServiceBus}
          onOpenWorkshop={(id) => {
            setSelectedBusId(id);
            setActiveTab('bengkel');
          }}
        />
      )}

      {/* Notifikasi Toast Ringan */}
      {toasts.length > 0 && (
        <div className="fixed bottom-4 left-4 z-40 flex flex-col gap-2 max-w-sm pointer-events-none">
          {toasts.map((t) => {
            const toneStyle =
              t.tone === 'arrival'
                ? 'bg-white border-emerald-300 ring-1 ring-emerald-100 text-slate-900'
                : t.tone === 'success'
                ? 'bg-white border-emerald-200 text-slate-900'
                : t.tone === 'warning'
                ? 'bg-white border-amber-300 text-amber-900'
                : 'bg-white border-slate-200 text-slate-800';
            return (
              <div
                key={t.id}
                className={`animate-toast-in px-3.5 py-2.5 rounded-lg border shadow-sm flex items-start gap-2.5 ${toneStyle}`}
              >
                {t.tone === 'arrival' ? (
                  <MapPin className="w-4 h-4 text-[#15803D] shrink-0 mt-0.5" />
                ) : t.tone === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0 mt-0.5" />
                ) : t.tone === 'warning' ? (
                  <AlertTriangle className="w-4 h-4 text-[#B45309] shrink-0 mt-0.5" />
                ) : (
                  <Info className="w-4 h-4 text-[#0369A1] shrink-0 mt-0.5" />
                )}
                <div className="min-w-0">
                  <div className="text-xs font-semibold leading-snug">{t.text}</div>
                  {t.detail && (
                    <div className="text-[11px] text-slate-600 mt-0.5 font-mono tabular-nums">
                      {t.detail}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal Pemulihan Kas Kritis */}
      {state.cash < -100_000_000 && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-sm w-full p-5 space-y-4">
            <div>
              <h3 className="text-base font-bold text-slate-900">Arus Kas Kritis</h3>
              <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                Saldo perusahaan turun melewati batas aman ({formatRupiah(state.cash)}). Ambil
                pinjaman darurat untuk melanjutkan operasi atau mulai perusahaan baru.
              </p>
            </div>
            <div className="flex flex-col gap-2">
              {!state.loanTaken && (
                <button
                  type="button"
                  onClick={handleTakeLoan}
                  className="w-full py-2.5 px-4 text-xs font-semibold bg-[#0369A1] text-white rounded-lg hover:bg-[#075985]"
                >
                  Ambil Pinjaman Darurat {formatRupiah(EMERGENCY_LOAN_AMOUNT, true)}
                </button>
              )}
              <button
                type="button"
                onClick={() => handleStartNew(state.companyName, state.homeCityId)}
                className="w-full py-2.5 px-4 text-xs font-semibold bg-white text-slate-800 border border-slate-200 rounded-lg hover:bg-slate-50"
              >
                Mulai Ulang Perusahaan
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Konfirmasi Reset PO */}
      {showResetConfirm && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-sm w-full p-5 space-y-4">
            <div>
              <h3 className="text-base font-bold text-slate-900">Mulai Perusahaan Baru?</h3>
              <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                Seluruh progres armada, rute, upgrade, dan riwayat keuangan saat ini akan direset
                kembali ke Hari 1.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowResetConfirm(false)}
                className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowResetConfirm(false);
                  handleStartNew(state.companyName, state.homeCityId);
                }}
                className="px-3.5 py-2 text-xs font-semibold text-white bg-[#B91C1C] rounded-lg hover:bg-[#991B1B]"
              >
                Reset &amp; Mulai Ulang
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
