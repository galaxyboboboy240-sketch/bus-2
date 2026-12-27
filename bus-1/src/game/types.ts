export type IslandName =
  | 'Sumatera'
  | 'Jawa'
  | 'Bali'
  | 'Nusa Tenggara'
  | 'Kalimantan'
  | 'Sulawesi'
  | 'Maluku & Papua';

export type RoadType = 'tol' | 'nasional' | 'pegunungan' | 'feri';

export type BusTier = 'ekonomi' | 'menengah' | 'eksekutif';

export type ChassisId =
  // Bawaan
  | 'ekonomi'
  | 'hdd'
  | 'shd'
  | 'double_decker'
  // +10 Ekonomi
  | 'eko_ak240_bumel'
  | 'eko_of917_medium'
  | 'eko_gb150_laksana'
  | 'eko_isuzu_lt134'
  | 'eko_canter_espacio'
  | 'eko_ak8_nucleus'
  | 'eko_oh1526_nonac'
  | 'eko_ak240_sr3'
  | 'eko_rk280_patas'
  | 'eko_rg_euro4'
  // +10 Menengah
  | 'men_of1623_patas'
  | 'men_rk280_jetbus_hd'
  | 'men_rn285_sr3'
  | 'men_rm280_abs'
  | 'men_oh1626_jetbus'
  | 'men_oh1626_avante'
  | 'men_oh1626_sr3'
  | 'men_golden_dragon'
  | 'men_rm280_shd'
  | 'men_oh1626_mhd'
  // +10 Eksekutif
  | 'eks_scania_k360_hd'
  | 'eks_oh1836_mhd'
  | 'eks_volvo_b8r_shd'
  | 'eks_scania_k360_suite'
  | 'eks_o500rs_1836_uhd'
  | 'eks_volvo_b11r_tronton'
  | 'eks_scania_k410_tronton'
  | 'eks_o500rsd_2445_uhd'
  | 'eks_scania_k410_sdd'
  | 'eks_o500rsd_2445_sdd';

export type BusStatus =
  | 'siap'
  | 'berjalan'
  | 'feri'
  | 'isi_bbm'
  | 'istirahat'
  | 'gangguan'
  | 'perbaikan';

export type ActiveTab = 'peta' | 'armada' | 'bengkel' | 'karyawan' | 'rute' | 'keuangan';

export type GamePhase = 'START' | 'PLAYING';

export type SimulationSpeed = 0 | 1 | 2 | 4;

export interface Point {
  x: number;
  y: number;
}

export interface City {
  id: string;
  name: string;
  island: IslandName;
  x: number;
  y: number;
  marketSize: number; // 1 - 5
  hasMajorWorkshop: boolean;
  labelOffset?: { dx: number; dy: number; anchor?: 'start' | 'middle' | 'end' };
}

export interface Route {
  id: string;
  fromCityId: string;
  toCityId: string;
  distanceKm: number;
  roadType: RoadType;
  tollFee: number; // rupiah per trip
  ferryFee: number; // rupiah per trip
  dailyDemand: number; // avg passengers per trip potential
  recommendedFare: number; // rupiah per passenger
  unlockCost: number;
  defaultUnlocked?: boolean;
  waypoints: Point[]; // full polyline from fromCity -> toCity
  ferrySegmentIndices?: [number, number]; // optional segment range rendered as ferry
}

export interface RouteRuntimeState {
  routeId: string;
  unlocked: boolean;
  fare: number;
  autoLoop: boolean;
  scheduleEnabled?: boolean;
  departureTimes?: string[]; // format "HH:mm" terurut, contoh: ["06:00", "12:00", "18:00"]
}

export interface ChassisSpec {
  id: ChassisId;
  tier: BusTier;
  isDoubleDeck?: boolean;
  name: string;
  shortLabel: string;
  description: string;
  imageUrl: string;
  seats: number;
  baseSpeedKmh: number;
  baseTankLiters: number;
  baseConsumptionLPerKm: number;
  baseComfort: number; // 0 - 100
  purchasePrice: number;
  dailyMaintenanceBase: number;
}

export interface BusUpgrades {
  engine: number; // 1 - 5
  fuelTank: number; // 1 - 5
  suspension: number; // 1 - 5
}

export type HornStyle = 'standar' | 'basuri';

export type WeatherType = 'cerah' | 'hujan' | 'kabut' | 'gelombang';

export type DrivingStyle = 'hemat' | 'normal' | 'cepat';

export type TrafficLevel = 'lancar' | 'padat' | 'macet';

export type ServicePart = 'all' | 'tires' | 'brakes' | 'oil';

export interface BusComponents {
  tires: number; // 0..100
  brakes: number; // 0..100
  oil: number; // 0..100
}

export interface Driver {
  id: string;
  name: string;
  rank: 'Pemula' | 'Reguler' | 'Senior';
  skill: number; // 1..100 (kecepatan & efisiensi BBM)
  safety: number; // 1..100 (menekan keausan & menaikkan reputasi)
  stamina: number; // 0..100 (kelelahan sopir)
  dailySalary: number;
  hireCost: number;
  assignedBusId: string | null;
  continuousDriveMinutes?: number; // jam setir beruntun sejak istirahat terakhir (batas sehat 240 mnt / 4 jam)
  dailyDriveMinutes?: number; // total jam setir hari ini (reset ganti hari)
}

export interface Bus {
  id: string;
  hullNumber: string; // e.g., NT-01
  name: string; // e.g., "Surya Selatan"
  chassisId: ChassisId;
  liveryColor: string;
  liveryStripe: string;
  rimColor: string;
  hasStrobo: boolean;
  hasWingSpoiler: boolean;
  hasUprightExhaust: boolean;
  hornStyle: HornStyle;
  cleanliness: number; // 0..100
  driverId: string | null;
  backupDriverId?: string | null;
  routeId: string | null;
  status: BusStatus;
  progress: number; // 0..1 along route
  direction: 'outbound' | 'inbound';
  fuelLiters: number;
  condition: number; // 0..100 (rata-rata kondisi komponen)
  components: BusComponents;
  drivingStyle: DrivingStyle;
  upgrades: BusUpgrades;
  passengersOnBoard: number;
  totalTrips: number;
  onTimeTrips: number;
  lateTrips: number;
  totalRevenue: number;
  totalExpenses: number;
  totalKm: number;
  legElapsedMinutes: number;
  legPlannedMinutes: number;
  delaySecondsRemaining: number; // pause from incident or refuel
  repairTimeRemaining: number;
  activeIncidentId: string | null;
  lastLegNote: string;
  operatingScheduleEnabled?: boolean;
  operatingStartHour?: number; // 0..23
  operatingEndHour?: number; // 0..23
}

export type IncidentCategory =
  | 'macet'
  | 'feri'
  | 'mekanik'
  | 'cuaca'
  | 'charter'
  | 'sopir'
  | 'razia'
  | 'restarea'
  | 'operan';

export interface IncidentOption {
  id: string;
  label: string;
  detail: string;
  cost: number; // positive = cost, negative = bonus revenue
  delayMinutes: number; // simulated delay added
  conditionDelta: number;
  reputationDelta: number;
  fuelDelta?: number;
  assignSpeedNote?: string;
}

export interface RoadIncident {
  id: string;
  busId: string;
  busHullNumber: string;
  routeId: string;
  routeLabel: string;
  category: IncidentCategory;
  title: string;
  description: string;
  remainingSeconds: number; // real-time seconds before auto-fallback
  defaultOptionId: string;
  options: IncidentOption[];
}

export interface DailyLedger {
  day: number;
  ticketRevenue: number;
  charterRevenue: number;
  fuelExpense: number;
  tollFerryExpense: number;
  maintenanceExpense: number;
  agentCommissionExpense: number;
  crewAllowanceExpense: number;
  loanInterestExpense: number;
  incidentExpense: number;
  upgradePurchaseExpense: number;
  tripsCompleted: number;
  passengersCarried: number;
}

export interface OperationLog {
  id: string;
  day: number;
  timeText: string;
  category: 'perjalanan' | 'insiden' | 'bengkel' | 'keuangan' | 'rute';
  message: string;
  amountDelta?: number;
}

export interface ComputedBusStats {
  maxSpeedKmh: number;
  tankCapacityLiters: number;
  fuelPerKm: number;
  comfort: number;
  wearResistance: number; // 0.35..1 (lower multiplier = less wear)
  maintenancePerDay: number;
  maxRangeKm: number;
  seats: number;
}

export type CompetitorStrategy = 'murah' | 'seimbang' | 'premium';

export interface CompetitorPO {
  id: string;
  name: string;
  color: string;
  homeIsland: IslandName;
  strategy: CompetitorStrategy;
  fareBias: number; // e.g. -0.07 (7% lebih murah), +0.06 (6% lebih mahal)
  reputation: number; // 1..100
  fleetCount: number;
  passengersServed: number;
}

export interface GameStateSnapshot {
  version: number;
  companyName: string;
  homeCityId: string;
  branchCityIds: string[];
  competitors: CompetitorPO[];
  cash: number;
  reputation: number; // 0..100
  day: number;
  minutesOfDay: number; // 0..1439
  totalPassengers: number;
  totalTrips: number;
  loanTaken: boolean;
  loanAmountOwed: number;
  soundEnabled: boolean;
  dieselPricePerLiter: number;
  previousDieselPrice: number;
  weather: WeatherType;
  weatherHoursRemaining: number;
  cities: City[];
  buses: Bus[];
  drivers: Driver[];
  availableDrivers: Driver[];
  routeStates: Record<string, RouteRuntimeState>;
  activeIncidents: RoadIncident[];
  ledgerHistory: DailyLedger[];
  currentLedger: DailyLedger;
  logs: OperationLog[];
  nextIncidentCooldown: number;
  nextBusSequence: number;
  tutorialDismissed?: boolean;
  customRoutes?: Route[];
  autoRepairEnabled?: boolean;
  autoRepairThreshold?: number; // persentase kondisi 20..90 (default 50)
}
