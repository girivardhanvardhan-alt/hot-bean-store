import { FormEvent, useState } from 'react';
import {
  APIProvider,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useAdvancedMarkerRef,
} from '@vis.gl/react-google-maps';
import {
  Clock,
  Compass,
  ExternalLink,
  Loader2,
  MapPin,
  Navigation,
  Sparkles,
} from 'lucide-react';
import { CAFE_LOCATIONS, type CafeLocation } from '../data/coffeeData';

interface MapsPlaceResult {
  title: string;
  uri: string;
  reviewLinks: { uri?: string; title?: string }[];
}

interface CoffeeMapSectionProps {
  onSelectLocationPickup: (locationId: string) => void;
}

function CafeMarkerWithInfo({
  location,
  isOpen,
  onOpen,
  onClose,
  onSelectPickup,
}: {
  location: CafeLocation;
  isOpen: boolean;
  onOpen: () => void;
  onClose: () => void;
  onSelectPickup: (locationId: string) => void;
}) {
  const [markerRef, marker] = useAdvancedMarkerRef();

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={{ lat: location.lat, lng: location.lng }}
        title={location.name}
        onClick={onOpen}
      >
        <Pin background="#3E2723" borderColor="#C8913A" glyphColor="#FAF6EF" scale={1.15} />
      </AdvancedMarker>
      {isOpen && marker && (
        <InfoWindow anchor={marker} maxWidth={280} onCloseClick={onClose}>
          <div className="p-1 space-y-2 text-[#1C1C1C]">
            <div>
              <p className="text-[11px] font-medium text-[#815600]">{location.neighborhood}</p>
              <h3 className="font-serif text-base font-semibold text-[#1C1C1C] leading-snug">
                {location.name}
              </h3>
            </div>
            <p className="text-xs text-[#52443D]">{location.address}</p>
            <p className="text-[11px] text-[#736357]">{location.hoursWeekday}</p>
            <button
              type="button"
              onClick={() => onSelectPickup(location.id)}
              className="w-full mt-1 px-3 py-1.5 rounded-full bg-[#3E2723] text-[#FFFDF9] text-xs font-medium hover:bg-[#4D2814] transition-colors cursor-pointer"
            >
              Order Pickup Here
            </button>
          </div>
        </InfoWindow>
      )}
    </>
  );
}

const QUICK_MAPS_PROMPTS = [
  'Transit & parking near Valencia Street Roastery',
  'Morning walk spots near Pier 1 Embarcadero',
  'Bookshops or bakeries near 412 Valencia St',
];

export function CoffeeMapSection({ onSelectLocationPickup }: CoffeeMapSectionProps) {
  const apiKey = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined)?.trim() || '';
  const [selectedLocId, setSelectedLocId] = useState<string>(CAFE_LOCATIONS[0].id);
  const [openMarkerId, setOpenMarkerId] = useState<string | null>(CAFE_LOCATIONS[0].id);

  const [guideQuery, setGuideQuery] = useState('');
  const [useMyLocation, setUseMyLocation] = useState(false);
  const [guideLoading, setGuideLoading] = useState(false);
  const [guideError, setGuideError] = useState('');
  const [guideAnswer, setGuideAnswer] = useState('');
  const [guidePlaces, setGuidePlaces] = useState<MapsPlaceResult[]>([]);

  const selectedLocation =
    CAFE_LOCATIONS.find((loc) => loc.id === selectedLocId) ?? CAFE_LOCATIONS[0];

  const runMapsGrounding = async (queryText: string) => {
    const trimmed = queryText.trim();
    if (!trimmed) return;
    setGuideLoading(true);
    setGuideError('');

    let lat = selectedLocation.lat;
    let lng = selectedLocation.lng;

    if (useMyLocation && typeof navigator !== 'undefined' && navigator.geolocation) {
      try {
        const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
          navigator.geolocation.getCurrentPosition(resolve, reject, {
            timeout: 4500,
            maximumAge: 60000,
          });
        });
        lat = pos.coords.latitude;
        lng = pos.coords.longitude;
      } catch {
        // Fall back to the selected San Francisco cafe coordinates
      }
    }

    try {
      const res = await fetch('/api/ai/maps-grounding', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: trimmed, lat, lng }),
      });
      const data = (await res.json()) as {
        answer?: string;
        places?: MapsPlaceResult[];
        error?: string;
      };
      if (!res.ok) {
        setGuideError(data.error || 'Unable to query neighborhood guide right now.');
        return;
      }
      setGuideAnswer(data.answer || '');
      setGuidePlaces(Array.isArray(data.places) ? data.places : []);
    } catch {
      setGuideError('Network error while contacting the neighborhood guide.');
    } finally {
      setGuideLoading(false);
    }
  };

  const handleSubmitGuide = (e: FormEvent) => {
    e.preventDefault();
    void runMapsGrounding(guideQuery);
  };

  return (
    <section aria-labelledby="cafe-map-heading" className="card-sanctuary rounded-3xl p-6 md:p-8 space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#815600] mb-1">Interactive San Francisco Map</p>
          <h2 id="cafe-map-heading" className="font-serif text-2xl md:text-3xl font-semibold text-[#1C1C1C]">
            Find Our Roastery &amp; Waterfront Bar
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {CAFE_LOCATIONS.map((loc) => {
            const active = loc.id === selectedLocId;
            return (
              <button
                key={loc.id}
                type="button"
                onClick={() => {
                  setSelectedLocId(loc.id);
                  setOpenMarkerId(loc.id);
                }}
                className={`px-4 py-2 rounded-full text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[#3E2723] text-[#FFFDF9]'
                    : 'bg-[#FAF6EF] border border-[#DFD5C5] text-[#3E2723] hover:border-[#C8913A]'
                }`}
              >
                {loc.id === 'valencia' ? 'Valencia Roastery' : 'Ferry Terminal'}
              </button>
            );
          })}
        </div>
      </div>

      <div className="h-[360px] md:h-[420px] w-full rounded-2xl overflow-hidden border border-[#DFD5C5] bg-[#F5F0E6]">
        {apiKey ? (
          <APIProvider apiKey={apiKey} libraries={['marker']} language="en" region="US">
            <GoogleMap
              mapId="DEMO_MAP_ID"
              defaultCenter={{ lat: 37.781, lng: -122.408 }}
              defaultZoom={13}
              gestureHandling="cooperative"
              internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
              style={{ width: '100%', height: '100%' }}
            >
              {CAFE_LOCATIONS.map((loc) => (
                <CafeMarkerWithInfo
                  key={loc.id}
                  location={loc}
                  isOpen={openMarkerId === loc.id}
                  onOpen={() => {
                    setSelectedLocId(loc.id);
                    setOpenMarkerId(loc.id);
                  }}
                  onClose={() => setOpenMarkerId(null)}
                  onSelectPickup={onSelectLocationPickup}
                />
              ))}
            </GoogleMap>
          </APIProvider>
        ) : (
          <div className="h-full w-full p-6 md:p-8 flex flex-col justify-between bg-[#FAF6EF]">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-2 text-xs font-medium text-[#6B3A1F]">
                <Compass className="w-4 h-4" />
                <span>San Francisco Cafe Coordinates</span>
              </div>
              <h3 className="font-serif text-xl font-semibold text-[#1C1C1C]">
                {selectedLocation.name}
              </h3>
              <p className="text-sm text-[#52443D] flex items-center gap-2">
                <MapPin className="w-4 h-4 text-[#6B3A1F]" />
                <span>{selectedLocation.address}</span>
              </p>
              <p className="text-xs text-[#736357] flex items-center gap-2">
                <Clock className="w-4 h-4 text-[#6B3A1F]" />
                <span>
                  {selectedLocation.hoursWeekday} · {selectedLocation.hoursWeekend}
                </span>
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 pt-4 border-t border-[#E8E2D3]">
              <a
                href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                  selectedLocation.address
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[#3E2723] text-[#FFFDF9] text-xs font-semibold hover:bg-[#4D2814] transition-colors"
              >
                <span>Open Directions in Google Maps</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
              <button
                type="button"
                onClick={() => onSelectLocationPickup(selectedLocation.id)}
                className="px-5 py-2.5 rounded-full border border-[#C8913A] bg-[#FFFDF9] text-xs font-medium text-[#3E2723] hover:bg-[#F5E6D3]/50 transition-colors cursor-pointer"
              >
                Order Pickup Here
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="rounded-2xl bg-[#FAF6EF] border border-[#DFD5C5] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#815600]" />
            <h3 className="font-serif text-lg font-semibold text-[#1C1C1C]">
              Ask Neighborhood &amp; Maps Guide
            </h3>
          </div>

          <button
            type="button"
            onClick={() => setUseMyLocation((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
              useMyLocation
                ? 'bg-[#3E2723] text-[#FFFDF9] border-[#3E2723]'
                : 'bg-[#FFFDF9] text-[#52443D] border-[#DFD5C5] hover:border-[#C8913A]'
            }`}
          >
            <Navigation className="w-3.5 h-3.5" />
            <span>{useMyLocation ? 'Using Your Location' : 'Center on Selected Cafe'}</span>
          </button>
        </div>

        <form onSubmit={handleSubmitGuide} className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            value={guideQuery}
            onChange={(e) => setGuideQuery(e.target.value)}
            placeholder="Ask about transit, parking, or nearby spots around Valencia St or Pier 1..."
            aria-label="Ask neighborhood and maps guide"
            className="flex-1 px-4 py-2.5 rounded-2xl bg-[#FFFDF9] border border-[#3E2723]/15 text-sm text-[#1C1C1C] placeholder:text-[#736357] focus:border-[#C8913A]"
          />
          <button
            type="submit"
            disabled={guideLoading || !guideQuery.trim()}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-[#3E2723] text-[#FFFDF9] text-xs font-semibold hover:bg-[#4D2814] disabled:opacity-55 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {guideLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>{guideLoading ? 'Searching Maps...' : 'Explore Area'}</span>
          </button>
        </form>

        <div className="flex flex-wrap gap-2">
          {QUICK_MAPS_PROMPTS.map((prompt) => (
            <button
              key={prompt}
              type="button"
              onClick={() => {
                setGuideQuery(prompt);
                void runMapsGrounding(prompt);
              }}
              className="px-3 py-1.5 rounded-full bg-[#FFFDF9] border border-[#DFD5C5] text-xs text-[#52443D] hover:border-[#C8913A] hover:text-[#1C1C1C] transition-colors cursor-pointer"
            >
              {prompt}
            </button>
          ))}
        </div>

        {guideError && (
          <p className="text-xs font-medium text-[#BA1A1A] bg-[#FFDAD6]/60 px-3.5 py-2.5 rounded-xl">
            {guideError}
          </p>
        )}

        {(guideAnswer || guidePlaces.length > 0) && (
          <div className="pt-3 border-t border-[#E8E2D3] space-y-3">
            {guideAnswer && (
              <p className="text-sm text-[#1C1C1C] leading-relaxed whitespace-pre-line">
                {guideAnswer}
              </p>
            )}
            {guidePlaces.length > 0 && (
              <div className="space-y-2">
                <span className="block text-xs font-semibold text-[#736357]">
                  Places Grounded via Google Maps
                </span>
                <div className="flex flex-wrap gap-2">
                  {guidePlaces.map((place, idx) => (
                    <div key={`${place.uri}-${idx}`} className="flex flex-wrap items-center gap-1.5">
                      <a
                        href={place.uri}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#FFFDF9] border border-[#C8913A]/50 text-xs font-medium text-[#3E2723] hover:bg-[#F5E6D3]/60 transition-colors"
                      >
                        <MapPin className="w-3 h-3 text-[#6B3A1F]" />
                        <span>{place.title}</span>
                        <ExternalLink className="w-3 h-3 text-[#736357]" />
                      </a>
                      {place.reviewLinks?.slice(0, 1).map((rev, rIdx) =>
                        rev.uri ? (
                          <a
                            key={`${rev.uri}-${rIdx}`}
                            href={rev.uri}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-[#FAF6EF] border border-[#DFD5C5] text-[11px] text-[#52443D] hover:border-[#C8913A]"
                          >
                            <span>Reviews</span>
                            <ExternalLink className="w-2.5 h-2.5" />
                          </a>
                        ) : null
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
