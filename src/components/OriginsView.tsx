import { useState } from 'react';
import { ArrowRight, BookmarkCheck, BookmarkPlus, Minus, Plus, Trash2 } from 'lucide-react';
import {
  BREW_METHODS,
  COFFEE_CATALOG,
  CoffeeProduct,
  ORIGIN_STORIES,
  ROASTERY_IMAGE,
} from '../data/coffeeData';
import { ResilientImage } from './ResilientImage';
import { CoffeeStudio3D } from './CoffeeStudio3D';
import { useAuth, type SavedBrewRecipe } from './AuthContext';

interface OriginsViewProps {
  onSelectProduct: (product: CoffeeProduct) => void;
}

export function OriginsView({ onSelectProduct }: OriginsViewProps) {
  const { user, signInWithGoogle, savedRecipes, saveBrewRecipe, deleteBrewRecipe } = useAuth();
  const [selectedMethodId, setSelectedMethodId] = useState(BREW_METHODS[0].id);
  const activeMethod =
    BREW_METHODS.find((m) => m.id === selectedMethodId) ?? BREW_METHODS[0];
  const [doseGrams, setDoseGrams] = useState<number>(activeMethod.defaultDose);
  const [recipeNotes, setRecipeNotes] = useState('');
  const [recipeSaving, setRecipeSaving] = useState(false);
  const [recipeSavedMsg, setRecipeSavedMsg] = useState('');

  const handleMethodChange = (methodId: string) => {
    const next = BREW_METHODS.find((m) => m.id === methodId) ?? BREW_METHODS[0];
    setSelectedMethodId(methodId);
    setDoseGrams(next.defaultDose);
    setRecipeSavedMsg('');
  };

  const totalWater = Math.round(doseGrams * activeMethod.ratio);
  const bloomWater =
    activeMethod.bloomRatio > 0 ? Math.round(doseGrams * activeMethod.bloomRatio) : 0;

  const handleSaveRecipe = async () => {
    if (!user) {
      await signInWithGoogle();
      return;
    }
    setRecipeSaving(true);
    setRecipeSavedMsg('');
    try {
      const recipeId = `${activeMethod.id}-${doseGrams}g-${Date.now()}`;
      const ok = await saveBrewRecipe({
        recipeId,
        methodId: activeMethod.id as SavedBrewRecipe['methodId'],
        methodName: activeMethod.name,
        doseGrams,
        waterMl: totalWater,
        tempCelsius: activeMethod.tempCelsius,
        notes: recipeNotes.trim() || activeMethod.notes,
      });
      if (ok) {
        setRecipeNotes('');
        setRecipeSavedMsg('Saved to your personal brew journal.');
      }
    } finally {
      setRecipeSaving(false);
    }
  };

  const handleLoadRecipe = (recipe: SavedBrewRecipe) => {
    setSelectedMethodId(recipe.methodId);
    setDoseGrams(recipe.doseGrams);
    setRecipeNotes(recipe.notes);
  };

  return (
    <div className="space-y-16 md:space-y-24">
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
        <div className="lg:col-span-6 flex flex-col justify-center">
          <p className="text-xs font-medium text-[#6B3A1F] tracking-wide mb-3">
            Direct Farm Relationships · Small-Batch Drum Roasting
          </p>
          <h1 className="font-serif text-4xl md:text-5xl font-semibold text-[#1C1C1C] leading-[1.14]">
            Origin Stories &amp; Daily Extraction Craft
          </h1>
          <p className="mt-4 text-base text-[#52443D] leading-relaxed max-w-xl">
            Every lot we roast is traceable to high-elevation washing stations and family estates.
            We profile each harvest on cast-iron drums to preserve terroir clarity without
            over-roasting natural sugars.
          </p>
        </div>

        <div className="lg:col-span-6">
          <div className="h-full min-h-[280px] max-h-[420px] rounded-3xl overflow-hidden border border-[#C8913A]/20 bg-[#F5F0E6]">
            <ResilientImage
              src={ROASTERY_IMAGE}
              alt="Freshly roasted coffee beans cooling in our cast-iron drum roaster"
              className="w-full h-full object-cover"
            />
          </div>
        </div>
      </section>

      <CoffeeStudio3D />

      <section aria-labelledby="origins-harvest-heading">
        <div className="mb-8">
          <p className="text-xs font-medium text-[#815600] mb-1">Seasonal Micro-Lots</p>
          <h2 id="origins-harvest-heading" className="font-serif text-3xl font-semibold text-[#1C1C1C]">
            Current Harvest Partners
          </h2>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 md:gap-8">
          {ORIGIN_STORIES.map((story) => {
            const linkedProduct = COFFEE_CATALOG.find((p) => p.id === story.linkedProductId);
            return (
              <article
                key={story.id}
                className="card-sanctuary rounded-3xl p-5 md:p-6 flex flex-col justify-between gap-6"
              >
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-5 items-start">
                  <div className="sm:col-span-5 aspect-[4/3] rounded-2xl overflow-hidden bg-[#F5F0E6]">
                    <ResilientImage
                      src={story.image}
                      alt={story.farmName}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="sm:col-span-7 space-y-2.5">
                    <p className="text-xs text-[#736357]">
                      {story.country} · {story.region}
                    </p>
                    <h3 className="font-serif text-2xl font-medium text-[#1C1C1C]">
                      {story.farmName}
                    </h3>
                    <p className="text-sm text-[#52443D] leading-relaxed">
                      {story.producerNote}
                    </p>
                  </div>
                </div>

                <div className="pt-4 border-t border-[#F5E6D3] space-y-4">
                  <div className="grid grid-cols-3 gap-3 text-xs">
                    <div>
                      <span className="block text-[#736357]">Elevation</span>
                      <span className="font-medium text-[#1C1C1C] tabular-nums">
                        {story.elevation}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[#736357]">Varietal</span>
                      <span className="font-medium text-[#1C1C1C]">{story.varietal}</span>
                    </div>
                    <div>
                      <span className="block text-[#736357]">Harvest</span>
                      <span className="font-medium text-[#1C1C1C]">{story.harvestWindow}</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
                    <span className="text-xs font-medium text-[#6B3A1F]">
                      {story.cuppingProfile}
                    </span>
                    {linkedProduct && (
                      <button
                        type="button"
                        onClick={() => onSelectProduct(linkedProduct)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-[#C8913A] bg-[#FFFDF9] text-xs font-semibold text-[#3E2723] hover:bg-[#F5E6D3]/50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <span>Order This Lot</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      <section
        aria-labelledby="brew-ratio-heading"
        className="card-sanctuary rounded-3xl p-6 md:p-10"
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
          <div className="lg:col-span-5 space-y-4">
            <p className="text-xs font-medium text-[#815600]">Roaster Bench Guide</p>
            <h2 id="brew-ratio-heading" className="font-serif text-3xl font-semibold text-[#1C1C1C]">
              Interactive Brew Ratio Calculator
            </h2>
            <p className="text-sm text-[#52443D] leading-relaxed">
              Dial in your morning extraction at home. Choose your brewer and adjust your dry coffee
              dose to calculate exact water volume, bloom weight, and target temperature.
            </p>

            <div className="pt-2 flex flex-wrap gap-2">
              {BREW_METHODS.map((method) => {
                const active = method.id === selectedMethodId;
                return (
                  <button
                    key={method.id}
                    type="button"
                    onClick={() => handleMethodChange(method.id)}
                    className={`px-4 py-2 rounded-full text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'bg-[#3E2723] text-[#FFFDF9]'
                        : 'bg-[#FAF6EF] border border-[#DFD5C5] text-[#1C1C1C] hover:border-[#C8913A]'
                    }`}
                  >
                    {method.name}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-7 rounded-2xl bg-[#FAF6EF] border border-[#DFD5C5] p-6 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <span className="text-xs text-[#736357]">Coffee Dose</span>
                <div className="font-serif text-3xl font-semibold text-[#1C1C1C] tabular-nums">
                  {doseGrams}g
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setDoseGrams((g) => Math.max(activeMethod.minDose, g - 1))}
                  aria-label="Decrease coffee dose"
                  className="w-10 h-10 rounded-full border border-[#DFD5C5] bg-[#FFFDF9] flex items-center justify-center text-[#3E2723] hover:border-[#C8913A] transition-colors cursor-pointer"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <input
                  type="range"
                  aria-label="Adjust coffee dose in grams"
                  min={activeMethod.minDose}
                  max={activeMethod.maxDose}
                  value={doseGrams}
                  onChange={(e) => setDoseGrams(Number(e.target.value))}
                  className="w-32 sm:w-44 accent-[#6B3A1F] cursor-pointer"
                />
                <button
                  type="button"
                  onClick={() => setDoseGrams((g) => Math.min(activeMethod.maxDose, g + 1))}
                  aria-label="Increase coffee dose"
                  className="w-10 h-10 rounded-full border border-[#DFD5C5] bg-[#FFFDF9] flex items-center justify-center text-[#3E2723] hover:border-[#C8913A] transition-colors cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-4 border-t border-[#E8E2D3]">
              <div>
                <span className="block text-xs text-[#736357]">Total Water</span>
                <span className="font-serif text-2xl font-semibold text-[#3E2723] tabular-nums">
                  {totalWater}ml
                </span>
              </div>
              <div>
                <span className="block text-xs text-[#736357]">
                  {bloomWater > 0 ? '45s Bloom' : 'Yield Ratio'}
                </span>
                <span className="font-serif text-2xl font-semibold text-[#3E2723] tabular-nums">
                  {bloomWater > 0 ? `${bloomWater}ml` : `1:${activeMethod.ratio}`}
                </span>
              </div>
              <div>
                <span className="block text-xs text-[#736357]">Water Temp</span>
                <span className="font-serif text-2xl font-semibold text-[#3E2723] tabular-nums">
                  {activeMethod.tempCelsius}°C
                </span>
              </div>
              <div>
                <span className="block text-xs text-[#736357]">Target Time</span>
                <span className="font-serif text-lg font-semibold text-[#3E2723] tabular-nums">
                  {activeMethod.targetTime}
                </span>
              </div>
            </div>

            <div className="pt-4 border-t border-[#E8E2D3] text-sm text-[#52443D] space-y-1">
              <p>
                <span className="font-semibold text-[#1C1C1C]">Grind:</span>{' '}
                {activeMethod.grindSetting}
              </p>
              <p>{activeMethod.notes}</p>
            </div>

            <div className="pt-4 border-t border-[#E8E2D3] space-y-3">
              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="text"
                  value={recipeNotes}
                  onChange={(e) => setRecipeNotes(e.target.value)}
                  placeholder="Optional tasting note or bean pairing (e.g. Gedeb at 93°C)"
                  aria-label="Custom recipe notes"
                  className="flex-1 px-4 py-2 rounded-full bg-[#FFFDF9] border border-[#3E2723]/15 text-xs text-[#1C1C1C] placeholder:text-[#736357]"
                />
                <button
                  type="button"
                  disabled={recipeSaving}
                  onClick={() => void handleSaveRecipe()}
                  className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-full bg-[#3E2723] text-[#FFFDF9] text-xs font-semibold hover:bg-[#4D2814] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {recipeSavedMsg ? (
                    <BookmarkCheck className="w-3.5 h-3.5 text-[#F5E6D3]" />
                  ) : (
                    <BookmarkPlus className="w-3.5 h-3.5 text-[#F5E6D3]" />
                  )}
                  <span>
                    {user
                      ? recipeSaving
                        ? 'Saving...'
                        : 'Save Recipe to Account'
                      : 'Sign in with Google to Save'}
                  </span>
                </button>
              </div>
              {recipeSavedMsg && (
                <p className="text-xs font-medium text-[#6B3A1F]">{recipeSavedMsg}</p>
              )}
            </div>
          </div>
        </div>

        {user && savedRecipes.length > 0 && (
          <div className="mt-8 pt-6 border-t border-[#F5E6D3] space-y-4">
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-serif text-xl font-semibold text-[#1C1C1C]">
                Your Saved Brew Journal
              </h3>
              <span className="text-xs text-[#736357] tabular-nums">
                {savedRecipes.length} {savedRecipes.length === 1 ? 'recipe' : 'recipes'}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {savedRecipes.map((rec) => (
                <div
                  key={rec.recipeId}
                  className="rounded-2xl bg-[#FAF6EF] border border-[#DFD5C5] p-4 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-serif text-base font-semibold text-[#1C1C1C]">
                        {rec.methodName}
                      </span>
                      <button
                        type="button"
                        onClick={() => void deleteBrewRecipe(rec.recipeId)}
                        aria-label={`Delete ${rec.methodName} recipe`}
                        className="text-[#736357] hover:text-[#BA1A1A] transition-colors cursor-pointer p-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <p className="text-xs font-medium text-[#6B3A1F] tabular-nums">
                      {rec.doseGrams}g coffee · {rec.waterMl}ml water · {rec.tempCelsius}°C
                    </p>
                    {rec.notes && (
                      <p className="text-xs text-[#52443D] line-clamp-2">{rec.notes}</p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleLoadRecipe(rec)}
                    className="w-fit px-3.5 py-1.5 rounded-full border border-[#C8913A]/60 bg-[#FFFDF9] text-[11px] font-medium text-[#3E2723] hover:bg-[#F5E6D3]/50 transition-colors cursor-pointer"
                  >
                    Load Ratios
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
