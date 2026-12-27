import { useState } from 'react';
import { MapPin } from 'lucide-react';
import { CITIES, ISLAND_PATHS } from '../game/constants';
import { BRANCH_HUB_IDS } from '../game/competitors';

interface StartScreenProps {
  hasSavedGame: boolean;
  savedCompanyName?: string;
  onStartNew: (companyName: string, homeCityId: string) => void;
  onContinue: () => void;
}

const HUB_CITIES = BRANCH_HUB_IDS.map((id) => CITIES.find((c) => c.id === id)!).filter(Boolean);

export function StartScreen({
  hasSavedGame,
  savedCompanyName,
  onStartNew,
  onContinue,
}: StartScreenProps) {
  const [name, setName] = useState(savedCompanyName || 'PO Nusantara Jaya');
  const [homeCityId, setHomeCityId] = useState<string>('jakarta');

  const selectedCity = HUB_CITIES.find((c) => c.id === homeCityId) ?? HUB_CITIES[0];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onStartNew(name.trim() || 'PO Nusantara Jaya', selectedCity.id);
  };

  return (
    <div className="min-h-screen bg-[#F4F6F9] flex flex-col justify-between px-6 py-8 lg:px-14 lg:py-10">
      {/* Header minimalis 1 baris */}
      <div className="flex items-center justify-between max-w-6xl w-full mx-auto">
        <div className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap">
          Nusantara Transit
        </div>
        <div className="text-xs text-slate-500">Simulasi Operasional AKAP</div>
      </div>

      {/* Konten Utama 2 Kolom Seimbang */}
      <main className="max-w-6xl w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center my-8">
        <div className="lg:col-span-5 space-y-5">
          <div className="space-y-2.5">
            <h1
              className="text-3xl sm:text-4xl lg:text-[40px] font-bold tracking-tight text-slate-900 leading-[1.12]"
              style={{ textWrap: 'balance' }}
            >
              Kelola armada bus antar kota lintas Nusantara.
            </h1>
            <p className="text-[14.5px] text-slate-600 leading-relaxed max-w-md">
              Pilih kota pool cabang pertama Anda, rancang rute langsung di peta, bersaing melawan
              5 PO rival, dan hadapi siklus Lebaran, Nataru, serta libur sekolah.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4 max-w-md">
            <div>
              <label
                htmlFor="company-name"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Nama perusahaan otobus (PO)
              </label>
              <input
                id="company-name"
                type="text"
                maxLength={32}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Contoh: PO Nusantara Jaya"
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:border-[#0369A1]"
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-medium text-slate-700 flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-[#0369A1]" />
                  <span>Pilih Kota Pool Cabang Awal</span>
                </label>
                <span className="text-[11px] font-semibold text-[#0369A1]">
                  {selectedCity.name} ({selectedCity.island})
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {HUB_CITIES.map((city) => {
                  const active = city.id === selectedCity.id;
                  return (
                    <button
                      key={city.id}
                      type="button"
                      onClick={() => setHomeCityId(city.id)}
                      className={`px-2.5 py-1 text-[11px] font-medium rounded-md border transition-colors ${
                        active
                          ? 'bg-[#0369A1] text-white border-[#0369A1]'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {city.name}
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] text-slate-500 leading-relaxed">
                Semua bus baru akan mulai di pool <strong>{selectedCity.name}</strong>. Anda juga
                bisa membuka cabang baru di kota lain saat bermain.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
              <button
                type="submit"
                className="px-5 py-2.5 text-sm font-semibold bg-[#0369A1] text-white rounded-lg hover:bg-[#075985] transition-colors whitespace-nowrap"
              >
                {hasSavedGame ? `Mulai Baru di ${selectedCity.name}` : `Mulai di ${selectedCity.name}`}
              </button>
              {hasSavedGame && (
                <button
                  type="button"
                  onClick={onContinue}
                  className="px-5 py-2.5 text-sm font-semibold bg-white text-slate-900 border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
                >
                  Lanjutkan {savedCompanyName ? `(${savedCompanyName})` : ''}
                </button>
              )}
            </div>
          </form>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 pt-2 border-t border-slate-200 max-w-md tabular-nums">
            <span>66 kota Indonesia</span>
            <span aria-hidden="true">·</span>
            <span>88 rute + buat bebas di peta</span>
            <span aria-hidden="true">·</span>
            <span>5 PO pesaing aktif</span>
          </div>
        </div>

        {/* Visual Peta Nusantara Interaktif (Klik titik untuk memilih cabang awal) */}
        <div className="lg:col-span-7 flex flex-col gap-3">
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden grid grid-cols-1 sm:grid-cols-2">
            <img
              src="/src/assets/images/bus_executive_hdd_studio_1798318900920.jpg"
              alt="Bus Eksekutif High Deck Nusantara Transit"
              referrerPolicy="no-referrer"
              className="w-full h-40 sm:h-44 object-cover block border-b sm:border-b-0 sm:border-r border-slate-200"
            />
            <img
              src="/src/assets/images/bus_double_decker_studio_1798318902173.jpg"
              alt="Bus Double Decker Nusantara Transit"
              referrerPolicy="no-referrer"
              className="w-full h-40 sm:h-44 object-cover block"
            />
          </div>

          <div className="bg-[#E6EEF5] border border-slate-200 rounded-xl p-4 sm:p-5 space-y-2">
            <div className="flex items-center justify-between text-[11px] text-slate-600">
              <span className="font-medium">Klik salah satu kota hub di peta untuk memilih pool awal</span>
              <span className="font-semibold text-[#0369A1]">{selectedCity.name} terpilih</span>
            </div>
            <svg
              viewBox="60 40 820 365"
              className="w-full h-auto block"
              aria-label="Pilih lokasi cabang awal Nusantara"
            >
              <path d={ISLAND_PATHS.malukuPapuaContext} fill="#F1F5F9" stroke="#CBD5E1" strokeWidth="1" />
              <path d={ISLAND_PATHS.lombokNtt} fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="1" />
              <path d={ISLAND_PATHS.sumatera} fill="#FFFFFF" stroke="#B8C7D9" strokeWidth="1.2" />
              <path d={ISLAND_PATHS.jawa} fill="#FFFFFF" stroke="#B8C7D9" strokeWidth="1.2" />
              <path d={ISLAND_PATHS.bali} fill="#FFFFFF" stroke="#B8C7D9" strokeWidth="1.2" />
              <path d={ISLAND_PATHS.kalimantan} fill="#FFFFFF" stroke="#B8C7D9" strokeWidth="1.2" />
              <path d={ISLAND_PATHS.sulawesi} fill="#FFFFFF" stroke="#B8C7D9" strokeWidth="1.2" />

              {/* Jalur koridor preview */}
              <path
                d="M 146 104 L 184 204 L 266 244 L 292 294 L 332 318 L 422 332 L 496 338 L 544 352 L 582 358"
                fill="none"
                stroke="#0369A1"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                opacity="0.45"
              />
              <path
                d="M 332 318 L 374 176 L 538 196 L 612 274 L 626 178 L 726 112"
                fill="none"
                stroke="#0369A1"
                strokeWidth="1.4"
                strokeDasharray="4 4"
                opacity="0.4"
              />

              {HUB_CITIES.map((city) => {
                const isSelected = city.id === selectedCity.id;
                const dy = city.id === 'bandung' || city.id === 'banjarmasin' || city.id === 'makassar' ? 14 : -10;
                return (
                  <g
                    key={city.id}
                    className="cursor-pointer"
                    onClick={() => setHomeCityId(city.id)}
                  >
                    <circle cx={city.x} cy={city.y} r="13" fill="transparent" />
                    {isSelected && (
                      <circle
                        cx={city.x}
                        cy={city.y}
                        r="11"
                        fill="#0369A1"
                        opacity="0.22"
                        className="animate-gps-pulse pointer-events-none"
                      />
                    )}
                    <circle
                      cx={city.x}
                      cy={city.y}
                      r={isSelected ? 6 : 4.2}
                      fill={isSelected ? '#0369A1' : '#FFFFFF'}
                      stroke={isSelected ? '#FFFFFF' : '#0369A1'}
                      strokeWidth={isSelected ? 2 : 1.8}
                    />
                    <text
                      x={city.x}
                      y={city.y + dy}
                      textAnchor="middle"
                      fontSize={isSelected ? '10.5' : '9'}
                      fontWeight={isSelected ? '700' : '600'}
                      fill={isSelected ? '#0369A1' : '#0F172A'}
                      style={{ paintOrder: 'stroke', stroke: '#FFFFFF', strokeWidth: 2.6 }}
                      className="pointer-events-none"
                    >
                      {city.name}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </div>
      </main>

      {/* Footer sederhana */}
      <div className="max-w-6xl w-full mx-auto flex items-center justify-between text-xs text-slate-500 border-t border-slate-200 pt-4">
        <span>Progres tersimpan otomatis di peramban Anda.</span>
        <span className="tabular-nums">Modal awal Rp 4.000.000.000 · Harga bus realistis OTR</span>
      </div>
    </div>
  );
}
