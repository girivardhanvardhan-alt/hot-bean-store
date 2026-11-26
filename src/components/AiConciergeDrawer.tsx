import { FormEvent, useEffect, useRef, useState } from 'react';
import {
  Compass,
  ExternalLink,
  Globe,
  Loader2,
  MapPin,
  MessageSquare,
  Navigation,
  Send,
  Sparkles,
  X,
  Zap,
} from 'lucide-react';

interface ChatMessage {
  role: 'user' | 'model';
  text: string;
}

interface SearchCitation {
  uri: string;
  title: string;
}

interface MapsPlaceResult {
  title: string;
  uri: string;
  reviewLinks: { uri?: string; title?: string }[];
}

interface AiConciergeDrawerProps {
  isOpen: boolean;
  onClose: () => void;
}

type ConciergeTab = 'chat' | 'search' | 'maps';

const STARTER_CHAT_PROMPTS = [
  'Recommend a floral pour-over from your menu',
  'How should I brew Colombia Pink Bourbon on V60?',
  'Compare the Oat Flat White and Amber Cold Brew',
];

const STARTER_SEARCH_PROMPTS = [
  'What is the harvest season for Ethiopian Yirgacheffe?',
  'How does anaerobic honey fermentation affect flavor?',
  'Ideal water mineral TDS for specialty filter coffee',
];

const STARTER_MAPS_PROMPTS = [
  'Quiet parks and walk spots near 412 Valencia St, SF',
  'Transit options to Pier 1 Embarcadero San Francisco',
  'Local sourdough bakeries near Mission District Valencia',
];

export function AiConciergeDrawer({ isOpen, onClose }: AiConciergeDrawerProps) {
  const [activeTab, setActiveTab] = useState<ConciergeTab>('chat');

  const [speedMode, setSpeedMode] = useState<'balanced' | 'fast'>('balanced');
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: 'model',
      text: 'Welcome to Groundwork Coffee. Ask me for bean pairings, grind settings, milk suggestions, or extraction ratios from our Valencia Street bar.',
    },
  ]);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [chatError, setChatError] = useState('');
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [searchAnswer, setSearchAnswer] = useState('');
  const [searchCitations, setSearchCitations] = useState<SearchCitation[]>([]);

  const [mapsQuery, setMapsQuery] = useState('');
  const [useGeolocation, setUseGeolocation] = useState(false);
  const [mapsLoading, setMapsLoading] = useState(false);
  const [mapsError, setMapsError] = useState('');
  const [mapsAnswer, setMapsAnswer] = useState('');
  const [mapsPlaces, setMapsPlaces] = useState<MapsPlaceResult[]>([]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (isOpen && activeTab === 'chat') {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isOpen, activeTab]);

  if (!isOpen) return null;

  const sendChatMessage = async (textToSend: string) => {
    const trimmed = textToSend.trim();
    if (!trimmed || chatLoading) return;

    const nextMessages: ChatMessage[] = [...messages, { role: 'user', text: trimmed }];
    setMessages(nextMessages);
    setChatInput('');
    setChatError('');
    setChatLoading(true);

    try {
      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: nextMessages, speedMode }),
      });
      const data = (await res.json()) as { reply?: string; error?: string };
      if (!res.ok || !data.reply) {
        setChatError(data.error || 'Unable to reach the barista right now.');
        return;
      }
      setMessages((prev) => [...prev, { role: 'model', text: data.reply! }]);
    } catch {
      setChatError('Network error while connecting to the barista concierge.');
    } finally {
      setChatLoading(false);
    }
  };

  const handleChatSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendChatMessage(chatInput);
  };

  const runSearch = async (queryText: string) => {
    const trimmed = queryText.trim();
    if (!trimmed || searchLoading) return;

    setSearchLoading(true);
    setSearchError('');
    try {
      const res = await fetch('/api/ai/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: trimmed }),
      });
      const data = (await res.json()) as {
        answer?: string;
        citations?: SearchCitation[];
        error?: string;
      };
      if (!res.ok) {
        setSearchError(data.error || 'Unable to complete web research right now.');
        return;
      }
      setSearchAnswer(data.answer || '');
      setSearchCitations(Array.isArray(data.citations) ? data.citations : []);
    } catch {
      setSearchError('Network error while searching coffee sources.');
    } finally {
      setSearchLoading(false);
    }
  };

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    void runSearch(searchQuery);
  };

  const runMapsGuide = async (queryText: string) => {
    const trimmed = queryText.trim();
    if (!trimmed || mapsLoading) return;

    setMapsLoading(true);
    setMapsError('');

    let lat = 37.7662;
    let lng = -122.4219;

    if (useGeolocation && typeof navigator !== 'undefined' && navigator.geolocation) {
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
        // Default to Valencia Street Roastery coordinates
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
        setMapsError(data.error || 'Unable to query Google Maps guide right now.');
        return;
      }
      setMapsAnswer(data.answer || '');
      setMapsPlaces(Array.isArray(data.places) ? data.places : []);
    } catch {
      setMapsError('Network error while checking nearby places.');
    } finally {
      setMapsLoading(false);
    }
  };

  const handleMapsSubmit = (e: FormEvent) => {
    e.preventDefault();
    void runMapsGuide(mapsQuery);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#271310]/45 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Roaster & Barista Concierge"
      onClick={onClose}
    >
      <aside
        className="w-full max-w-lg h-full bg-[#FFFDF9] border-l border-[#F5E6D3] shadow-[-12px_0_40px_rgba(39,19,16,0.16)] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-[#F5E6D3] space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-full bg-[#FAF6EF] border border-[#DFD5C5] flex items-center justify-center text-[#6B3A1F]">
                <Sparkles className="w-4 h-4" />
              </div>
              <div>
                <h2 className="font-serif text-xl font-semibold text-[#1C1C1C]">
                  Barista &amp; Origin Concierge
                </h2>
                <p className="text-xs text-[#736357]">
                  Brew guidance, live origin research &amp; San Francisco places
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close concierge"
              className="min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center text-[#3E2723] hover:bg-[#F5E6D3]/60 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" strokeWidth={1.75} />
            </button>
          </div>

          <div
            className="grid grid-cols-3 gap-1 p-1 rounded-2xl bg-[#FAF6EF] border border-[#DFD5C5]"
            role="tablist"
            aria-label="Concierge Modes"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'chat'}
              onClick={() => setActiveTab('chat')}
              className={`py-2 px-2 rounded-xl text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                activeTab === 'chat'
                  ? 'bg-[#3E2723] text-[#FFFDF9]'
                  : 'text-[#52443D] hover:text-[#1C1C1C]'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>Barista Chat</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'search'}
              onClick={() => setActiveTab('search')}
              className={`py-2 px-2 rounded-xl text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                activeTab === 'search'
                  ? 'bg-[#3E2723] text-[#FFFDF9]'
                  : 'text-[#52443D] hover:text-[#1C1C1C]'
              }`}
            >
              <Globe className="w-3.5 h-3.5" />
              <span>Origin Search</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'maps'}
              onClick={() => setActiveTab('maps')}
              className={`py-2 px-2 rounded-xl text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                activeTab === 'maps'
                  ? 'bg-[#3E2723] text-[#FFFDF9]'
                  : 'text-[#52443D] hover:text-[#1C1C1C]'
              }`}
            >
              <Compass className="w-3.5 h-3.5" />
              <span>Maps Guide</span>
            </button>
          </div>
        </div>

        {activeTab === 'chat' && (
          <>
            <div className="px-6 py-2.5 bg-[#FAF6EF]/80 border-b border-[#F5E6D3] flex items-center justify-between gap-2 text-xs">
              <span className="text-[#736357]">Response pacing</span>
              <div className="inline-flex items-center p-0.5 rounded-full bg-[#FFFDF9] border border-[#DFD5C5]">
                <button
                  type="button"
                  onClick={() => setSpeedMode('balanced')}
                  className={`px-3 py-1 rounded-full text-[11px] font-medium transition-colors cursor-pointer ${
                    speedMode === 'balanced'
                      ? 'bg-[#3E2723] text-[#FFFDF9]'
                      : 'text-[#52443D] hover:text-[#1C1C1C]'
                  }`}
                >
                  Balanced
                </button>
                <button
                  type="button"
                  onClick={() => setSpeedMode('fast')}
                  className={`px-3 py-1 rounded-full text-[11px] font-medium inline-flex items-center gap-1 transition-colors cursor-pointer ${
                    speedMode === 'fast'
                      ? 'bg-[#3E2723] text-[#FFFDF9]'
                      : 'text-[#52443D] hover:text-[#1C1C1C]'
                  }`}
                >
                  <Zap className="w-3 h-3" />
                  <span>Fast</span>
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
              {messages.map((msg, idx) => (
                <div
                  key={`${msg.role}-${idx}`}
                  className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-line ${
                      msg.role === 'user'
                        ? 'bg-[#3E2723] text-[#FFFDF9]'
                        : 'bg-[#FAF6EF] border border-[#DFD5C5] text-[#1C1C1C]'
                    }`}
                  >
                    {msg.text}
                  </div>
                </div>
              ))}

              {chatLoading && (
                <div className="flex justify-start">
                  <div className="rounded-2xl px-4 py-3 bg-[#FAF6EF] border border-[#DFD5C5] text-xs text-[#52443D] inline-flex items-center gap-2">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#6B3A1F]" />
                    <span>Dialing in a recommendation...</span>
                  </div>
                </div>
              )}

              {messages.length <= 1 && (
                <div className="pt-2 space-y-2">
                  <p className="text-[11px] font-medium text-[#736357]">Quick questions</p>
                  <div className="flex flex-wrap gap-2">
                    {STARTER_CHAT_PROMPTS.map((prompt) => (
                      <button
                        key={prompt}
                        type="button"
                        onClick={() => void sendChatMessage(prompt)}
                        className="text-left px-3 py-1.5 rounded-full bg-[#FAF6EF] border border-[#DFD5C5] text-xs text-[#3E2723] hover:border-[#C8913A] transition-colors cursor-pointer"
                      >
                        {prompt}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {chatError && (
                <p className="text-xs font-medium text-[#BA1A1A] bg-[#FFDAD6]/60 px-3.5 py-2.5 rounded-xl">
                  {chatError}
                </p>
              )}

              <div ref={chatEndRef} />
            </div>

            <form
              onSubmit={handleChatSubmit}
              className="p-4 border-t border-[#F5E6D3] bg-[#FAF6EF]/80 flex items-center gap-2"
            >
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Ask about roasts, grind size, or pairings..."
                aria-label="Message the barista concierge"
                className="flex-1 px-4 py-2.5 rounded-full bg-[#FFFDF9] border border-[#3E2723]/15 text-sm text-[#1C1C1C] placeholder:text-[#736357] focus:border-[#C8913A]"
              />
              <button
                type="submit"
                disabled={chatLoading || !chatInput.trim()}
                aria-label="Send message"
                className="w-10 h-10 rounded-full bg-[#3E2723] text-[#FFFDF9] flex items-center justify-center hover:bg-[#4D2814] disabled:opacity-50 transition-colors shrink-0 cursor-pointer"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </>
        )}

        {activeTab === 'search' && (
          <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
            <div className="space-y-1">
              <h3 className="font-serif text-lg font-semibold text-[#1C1C1C]">
                Live Coffee &amp; Harvest Research
              </h3>
              <p className="text-xs text-[#52443D] leading-relaxed">
                Search current harvest reports, fermentation craft, and extraction science with web
                source citations.
              </p>
            </div>

            <form onSubmit={handleSearchSubmit} className="flex gap-2">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search origins, harvest windows, water chemistry..."
                aria-label="Origin web search query"
                className="flex-1 px-4 py-2.5 rounded-2xl bg-[#FAF6EF] border border-[#3E2723]/15 text-sm text-[#1C1C1C] placeholder:text-[#736357] focus:border-[#C8913A]"
              />
              <button
                type="submit"
                disabled={searchLoading || !searchQuery.trim()}
                className="px-5 py-2.5 rounded-full bg-[#3E2723] text-[#FFFDF9] text-xs font-semibold hover:bg-[#4D2814] disabled:opacity-55 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {searchLoading ? 'Searching...' : 'Search'}
              </button>
            </form>

            <div className="flex flex-wrap gap-2">
              {STARTER_SEARCH_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => {
                    setSearchQuery(prompt);
                    void runSearch(prompt);
                  }}
                  className="text-left px-3 py-1.5 rounded-full bg-[#FAF6EF] border border-[#DFD5C5] text-xs text-[#3E2723] hover:border-[#C8913A] transition-colors cursor-pointer"
                >
                  {prompt}
                </button>
              ))}
            </div>

            {searchError && (
              <p className="text-xs font-medium text-[#BA1A1A] bg-[#FFDAD6]/60 px-3.5 py-2.5 rounded-xl">
                {searchError}
              </p>
            )}

            {searchLoading && (
              <div className="rounded-2xl bg-[#FAF6EF] border border-[#DFD5C5] p-5 flex items-center gap-2.5 text-xs text-[#52443D]">
                <Loader2 className="w-4 h-4 animate-spin text-[#6B3A1F]" />
                <span>Gathering current specialty coffee sources...</span>
              </div>
            )}

            {searchAnswer && !searchLoading && (
              <div className="rounded-2xl bg-[#FAF6EF] border border-[#DFD5C5] p-5 space-y-4">
                <p className="text-sm text-[#1C1C1C] leading-relaxed whitespace-pre-line">
                  {searchAnswer}
                </p>

                {searchCitations.length > 0 && (
                  <div className="pt-3 border-t border-[#E8E2D3] space-y-2">
                    <span className="block text-xs font-semibold text-[#736357]">Sources</span>
                    <ul className="space-y-1.5">
                      {searchCitations.map((cit, idx) => (
                        <li key={`${cit.uri}-${idx}`}>
                          <a
                            href={cit.uri}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#6B3A1F] hover:text-[#3E2723] underline underline-offset-2"
                          >
                            <span className="truncate max-w-[340px]">{cit.title}</span>
                            <ExternalLink className="w-3 h-3 shrink-0" />
                          </a>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {activeTab === 'maps' && (
          <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <h3 className="font-serif text-lg font-semibold text-[#1C1C1C]">
                  San Francisco Neighborhood Guide
                </h3>
                <p className="text-xs text-[#52443D] leading-relaxed">
                  Explore parks, transit stops, and neighboring artisan shops grounded with Google
                  Maps.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setUseGeolocation((v) => !v)}
                className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-[11px] font-medium border shrink-0 cursor-pointer ${
                  useGeolocation
                    ? 'bg-[#3E2723] text-[#FFFDF9] border-[#3E2723]'
                    : 'bg-[#FAF6EF] text-[#52443D] border-[#DFD5C5] hover:border-[#C8913A]'
                }`}
              >
                <Navigation className="w-3 h-3" />
                <span>{useGeolocation ? 'Near Me' : 'Near Roastery'}</span>
              </button>
            </div>

            <form onSubmit={handleMapsSubmit} className="flex gap-2">
              <input
                type="text"
                value={mapsQuery}
                onChange={(e) => setMapsQuery(e.target.value)}
                placeholder="Ask about Mission District transit, walks, or nearby spots..."
                aria-label="Google Maps neighborhood query"
                className="flex-1 px-4 py-2.5 rounded-2xl bg-[#FAF6EF] border border-[#3E2723]/15 text-sm text-[#1C1C1C] placeholder:text-[#736357] focus:border-[#C8913A]"
              />
              <button
                type="submit"
                disabled={mapsLoading || !mapsQuery.trim()}
                className="px-5 py-2.5 rounded-full bg-[#3E2723] text-[#FFFDF9] text-xs font-semibold hover:bg-[#4D2814] disabled:opacity-55 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {mapsLoading ? 'Checking...' : 'Explore'}
              </button>
            </form>

            <div className="flex flex-wrap gap-2">
              {STARTER_MAPS_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => {
                    setMapsQuery(prompt);
                    void runMapsGuide(prompt);
                  }}
                  className="text-left px-3 py-1.5 rounded-full bg-[#FAF6EF] border border-[#DFD5C5] text-xs text-[#3E2723] hover:border-[#C8913A] transition-colors cursor-pointer"
                >
                  {prompt}
                </button>
              ))}
            </div>

            {mapsError && (
              <p className="text-xs font-medium text-[#BA1A1A] bg-[#FFDAD6]/60 px-3.5 py-2.5 rounded-xl">
                {mapsError}
              </p>
            )}

            {mapsLoading && (
              <div className="rounded-2xl bg-[#FAF6EF] border border-[#DFD5C5] p-5 flex items-center gap-2.5 text-xs text-[#52443D]">
                <Loader2 className="w-4 h-4 animate-spin text-[#6B3A1F]" />
                <span>Looking up nearby places on Google Maps...</span>
              </div>
            )}

            {(mapsAnswer || mapsPlaces.length > 0) && !mapsLoading && (
              <div className="rounded-2xl bg-[#FAF6EF] border border-[#DFD5C5] p-5 space-y-4">
                {mapsAnswer && (
                  <p className="text-sm text-[#1C1C1C] leading-relaxed whitespace-pre-line">
                    {mapsAnswer}
                  </p>
                )}
                {mapsPlaces.length > 0 && (
                  <div className="pt-3 border-t border-[#E8E2D3] space-y-2">
                    <span className="block text-xs font-semibold text-[#736357]">
                      Google Maps Places
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {mapsPlaces.map((place, idx) => (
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
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-[#FFFDF9] border border-[#DFD5C5] text-[11px] text-[#52443D] hover:border-[#C8913A]"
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
        )}
      </aside>
    </div>
  );
}
