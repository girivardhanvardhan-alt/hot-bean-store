import { useEffect, useState } from 'react';
import { Check, Minus, Plus, X } from 'lucide-react';
import { CoffeeProduct } from '../data/coffeeData';
import { ResilientImage } from './ResilientImage';
import { RoastGauge } from './RoastGauge';

export interface CartCustomizationPayload {
  product: CoffeeProduct;
  sizeId: string;
  sizeLabel: string;
  prepId: string;
  prepLabel: string;
  addOnIds: string[];
  addOnLabels: string[];
  unitPrice: number;
  quantity: number;
}

interface ProductModalProps {
  product: CoffeeProduct | null;
  onClose: () => void;
  onAddToBag: (payload: CartCustomizationPayload) => void;
}

export function ProductModal({ product, onClose, onAddToBag }: ProductModalProps) {
  const [sizeId, setSizeId] = useState<string>('');
  const [prepId, setPrepId] = useState<string>('');
  const [selectedAddOns, setSelectedAddOns] = useState<string[]>([]);
  const [quantity, setQuantity] = useState<number>(1);

  useEffect(() => {
    if (product) {
      setSizeId(product.sizeOptions[0]?.id ?? '');
      setPrepId(product.prepOptions[0]?.id ?? '');
      setSelectedAddOns([]);
      setQuantity(1);
    }
  }, [product]);

  useEffect(() => {
    if (!product) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [product, onClose]);

  if (!product) return null;

  const activeSize = product.sizeOptions.find((s) => s.id === sizeId) ?? product.sizeOptions[0];
  const activePrep = product.prepOptions.find((p) => p.id === prepId) ?? product.prepOptions[0];
  const activeAddOns = product.addOns.filter((a) => selectedAddOns.includes(a.id));

  const addOnTotal = activeAddOns.reduce((sum, item) => sum + item.price, 0);
  const unitPrice = product.basePrice + (activeSize?.priceDelta ?? 0) + addOnTotal;
  const lineTotal = unitPrice * quantity;

  const toggleAddOn = (id: string) => {
    setSelectedAddOns((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleConfirm = () => {
    onAddToBag({
      product,
      sizeId: activeSize.id,
      sizeLabel: activeSize.label,
      prepId: activePrep.id,
      prepLabel: activePrep.label,
      addOnIds: activeAddOns.map((a) => a.id),
      addOnLabels: activeAddOns.map((a) => a.label),
      unitPrice,
      quantity,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-[#271310]/45 backdrop-blur-sm p-0 md:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-product-title"
      onClick={onClose}
    >
      <div
        className="w-full md:max-w-4xl max-h-[92vh] overflow-y-auto bg-[#FFFDF9] rounded-t-3xl md:rounded-3xl border border-[#C8913A]/25 shadow-[0_24px_60px_-12px_rgba(39,19,16,0.28)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between px-6 py-4 bg-[#FFFDF9]/95 backdrop-blur-md border-b border-[#F5E6D3]">
          <span className="text-xs font-medium text-[#736357]">
            {product.category} · {product.origin}
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close product details"
            className="min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center text-[#3E2723] hover:bg-[#F5E6D3]/60 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" strokeWidth={1.75} />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 md:gap-8 p-5 md:p-8">
          <div className="md:col-span-5 space-y-5">
            <div className="aspect-[4/3] rounded-2xl overflow-hidden bg-[#F5F0E6]">
              <ResilientImage
                src={product.image}
                alt={product.name}
                className="w-full h-full object-cover"
              />
            </div>

            <div className="rounded-2xl bg-[#FAF6EF] p-4 space-y-3 border border-[#DFD5C5]/70">
              <div className="flex items-center justify-between text-xs text-[#736357]">
                <span>Extraction Profile</span>
                <span>{product.region}</span>
              </div>
              <RoastGauge level={product.roastLevel} label={product.roastLabel} />
              <div className="grid grid-cols-2 gap-3 pt-2 border-t border-[#E8E2D3] text-xs">
                <div>
                  <span className="block text-[#736357]">Dose / Water</span>
                  <span className="font-medium text-[#1C1C1C] tabular-nums">
                    {product.brewSpec.dose} : {product.brewSpec.water}
                  </span>
                </div>
                <div>
                  <span className="block text-[#736357]">Temp / Time</span>
                  <span className="font-medium text-[#1C1C1C] tabular-nums">
                    {product.brewSpec.temp} · {product.brewSpec.time}
                  </span>
                </div>
                <div>
                  <span className="block text-[#736357]">Varietal</span>
                  <span className="font-medium text-[#1C1C1C]">{product.varietal}</span>
                </div>
                <div>
                  <span className="block text-[#736357]">Elevation</span>
                  <span className="font-medium text-[#1C1C1C] tabular-nums">{product.elevation}</span>
                </div>
              </div>
            </div>
          </div>

          <div className="md:col-span-7 flex flex-col">
            <p className="text-xs font-medium text-[#6B3A1F] mb-1">
              {product.tastingNotes.join(' · ')}
            </p>
            <h2
              id="modal-product-title"
              className="font-serif text-2xl md:text-3xl font-semibold text-[#1C1C1C] leading-tight"
            >
              {product.name}
            </h2>
            <p className="mt-3 text-sm md:text-base text-[#52443D] leading-relaxed">
              {product.description}
            </p>

            <div className="mt-6 space-y-6">
              <div>
                <h3 className="font-sans text-sm font-semibold text-[#1C1C1C] mb-3">
                  Select Size
                </h3>
                <div className="space-y-2.5">
                  {product.sizeOptions.map((option) => {
                    const checked = option.id === sizeId;
                    const optionPrice = product.basePrice + option.priceDelta;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        onClick={() => setSizeId(option.id)}
                        className={`w-full flex items-center justify-between gap-4 px-4 py-3 rounded-2xl border text-left transition-colors cursor-pointer ${
                          checked
                            ? 'border-[#C8913A] bg-[#FAF6EF]'
                            : 'border-[#DFD5C5] bg-[#FFFDF9] hover:border-[#C8913A]/50'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <span
                            className={`w-5 h-5 rounded-full flex items-center justify-center border-2 shrink-0 ${
                              checked ? 'border-[#C8913A]' : 'border-[#827472]/50'
                            }`}
                          >
                            {checked && <span className="w-2.5 h-2.5 rounded-full bg-[#3E2723]" />}
                          </span>
                          <div>
                            <span className="block text-sm font-medium text-[#1C1C1C]">
                              {option.label}
                            </span>
                            <span className="block text-xs text-[#736357]">{option.sublabel}</span>
                          </div>
                        </div>
                        <span className="text-sm font-semibold text-[#1C1C1C] tabular-nums">
                          ${optionPrice.toFixed(2)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <h3 className="font-sans text-sm font-semibold text-[#1C1C1C] mb-3">
                  {product.prepLabel}
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {product.prepOptions.map((prep) => {
                    const selected = prep.id === prepId;
                    return (
                      <button
                        key={prep.id}
                        type="button"
                        onClick={() => setPrepId(prep.id)}
                        className={`flex items-center gap-3 px-4 py-3 rounded-2xl border text-left text-sm transition-colors cursor-pointer ${
                          selected
                            ? 'border-[#C8913A] bg-[#FAF6EF] font-medium text-[#3E2723]'
                            : 'border-[#DFD5C5] bg-[#FFFDF9] text-[#52443D] hover:border-[#C8913A]/50'
                        }`}
                      >
                        <span
                          className={`w-5 h-5 rounded-full flex items-center justify-center border-2 shrink-0 ${
                            selected ? 'border-[#C8913A]' : 'border-[#827472]/50'
                          }`}
                        >
                          {selected && <span className="w-2.5 h-2.5 rounded-full bg-[#3E2723]" />}
                        </span>
                        <span className="truncate">{prep.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {product.addOns.length > 0 && (
                <div>
                  <h3 className="font-sans text-sm font-semibold text-[#1C1C1C] mb-3">
                    Optional Accompaniments
                  </h3>
                  <div className="space-y-2">
                    {product.addOns.map((addon) => {
                      const isSelected = selectedAddOns.includes(addon.id);
                      return (
                        <button
                          key={addon.id}
                          type="button"
                          onClick={() => toggleAddOn(addon.id)}
                          className={`w-full flex items-center justify-between gap-3 px-4 py-3 rounded-2xl border text-left transition-colors cursor-pointer ${
                            isSelected
                              ? 'border-[#C8913A] bg-[#FAF6EF]'
                              : 'border-[#DFD5C5] bg-[#FFFDF9] hover:border-[#C8913A]/50'
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            <span
                              className={`w-5 h-5 rounded-[6px] flex items-center justify-center border transition-colors shrink-0 ${
                                isSelected
                                  ? 'bg-[#3E2723] border-[#3E2723] text-[#FFFDF9]'
                                  : 'bg-[#FFFDF9] border-[#827472]/60'
                              }`}
                            >
                              {isSelected && <Check className="w-3.5 h-3.5" strokeWidth={2.5} />}
                            </span>
                            <span className="text-sm text-[#1C1C1C]">{addon.label}</span>
                          </div>
                          <span className="text-xs font-medium text-[#52443D] tabular-nums">
                            {addon.price > 0 ? `+$${addon.price.toFixed(2)}` : 'Complimentary'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <div className="mt-8 pt-5 border-t border-[#F5E6D3] flex flex-wrap items-center justify-between gap-4">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#DFD5C5] bg-[#FAF6EF] px-2 py-1">
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  aria-label="Decrease quantity"
                  className="w-9 h-9 rounded-full flex items-center justify-center text-[#3E2723] hover:bg-[#F5E6D3] transition-colors cursor-pointer"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span className="w-7 text-center text-sm font-semibold tabular-nums text-[#1C1C1C]">
                  {quantity}
                </span>
                <button
                  type="button"
                  onClick={() => setQuantity((q) => q + 1)}
                  aria-label="Increase quantity"
                  className="w-9 h-9 rounded-full flex items-center justify-center text-[#3E2723] hover:bg-[#F5E6D3] transition-colors cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>

              <button
                type="button"
                onClick={handleConfirm}
                className="flex-1 min-w-[200px] px-6 py-3.5 rounded-full bg-[#3E2723] text-[#FFFDF9] text-sm font-semibold hover:bg-[#4D2814] hover:shadow-[0_6px_18px_rgba(62,39,35,0.22)] transition-all active:scale-[0.98] cursor-pointer tabular-nums"
              >
                Add to Bag · ${lineTotal.toFixed(2)}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
