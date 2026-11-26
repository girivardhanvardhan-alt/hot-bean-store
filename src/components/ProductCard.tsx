import { Heart, Plus } from 'lucide-react';
import { CoffeeProduct } from '../data/coffeeData';
import { ResilientImage } from './ResilientImage';
import { RoastGauge } from './RoastGauge';

export interface CatalogProduct extends CoffeeProduct {
  stockCount?: number;
}

interface ProductCardProps {
  product: CatalogProduct;
  onSelect: (product: CatalogProduct) => void;
  onQuickAdd: (product: CatalogProduct) => void;
  isFavorite?: boolean;
  onToggleFavorite?: (product: CatalogProduct) => void;
}

export function ProductCard({
  product,
  onSelect,
  onQuickAdd,
  isFavorite = false,
  onToggleFavorite,
}: ProductCardProps) {
  const stockCount = product.stockCount ?? product.initialStock;
  const isOutOfStock = stockCount <= 0;

  return (
    <article className="card-sanctuary rounded-3xl p-3 flex flex-col h-full">
      <button
        type="button"
        onClick={() => onSelect(product)}
        className="group relative w-full aspect-[4/3] rounded-[18px] overflow-hidden bg-[#F5F0E6] text-left cursor-pointer"
      >
        <ResilientImage
          src={product.image}
          alt={product.name}
          className="w-full h-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
        />
      </button>

      <div className="px-2.5 pt-4 pb-2 flex flex-col flex-1">
        <div className="flex items-center justify-between gap-2 text-xs text-[#736357] mb-1.5">
          <span className="truncate">
            {product.origin} · {product.process}
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <span className="tabular-nums">{product.defaultUnit}</span>
            {onToggleFavorite && (
              <button
                type="button"
                onClick={() => onToggleFavorite(product)}
                aria-label={
                  isFavorite ? `Remove ${product.name} from favorites` : `Save ${product.name} to favorites`
                }
                aria-pressed={isFavorite}
                className="w-7 h-7 rounded-full flex items-center justify-center hover:bg-[#F5E6D3]/60 transition-colors cursor-pointer"
              >
                <Heart
                  className={`w-3.5 h-3.5 transition-colors ${
                    isFavorite ? 'fill-[#6B3A1F] text-[#6B3A1F]' : 'text-[#736357]'
                  }`}
                  strokeWidth={1.9}
                />
              </button>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={() => onSelect(product)}
          className="text-left cursor-pointer group"
        >
          <h3 className="font-serif text-xl font-medium text-[#1C1C1C] leading-snug group-hover:text-[#6B3A1F] transition-colors">
            {product.name}
          </h3>
        </button>

        <p className="mt-1.5 text-sm text-[#52443D] leading-relaxed">
          {product.tastingNotes.join(' · ')}
        </p>

        <div className="mt-4 pt-3 border-t border-[#F5E6D3] space-y-3 mt-auto">
          <RoastGauge level={product.roastLevel} label={product.roastLabel} compact />

          <div className="flex items-center justify-between gap-3 pt-1">
            <div>
              <span className="text-base font-semibold text-[#1C1C1C] tabular-nums block">
                ${product.basePrice.toFixed(2)}
              </span>
              {product.kind === 'bean' && (
                <span className="text-[11px] text-[#736357] tabular-nums">
                  {isOutOfStock ? 'Roasting next batch' : `${stockCount} bags roasted`}
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onSelect(product)}
                className="min-h-[40px] px-3.5 py-2 rounded-full border border-[#C8913A]/60 bg-[#FFFDF9] text-xs font-medium text-[#3E2723] hover:bg-[#F5E6D3]/50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Customize
              </button>
              <button
                type="button"
                disabled={isOutOfStock}
                onClick={() => onQuickAdd(product)}
                aria-label={`Quick add ${product.name} to bag`}
                className="min-w-[44px] min-h-[40px] px-3.5 py-2 rounded-full bg-[#3E2723] text-[#FFFDF9] text-xs font-medium inline-flex items-center gap-1 hover:bg-[#4D2814] disabled:opacity-45 disabled:cursor-not-allowed transition-all active:scale-[0.97] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" strokeWidth={2} />
                <span>{isOutOfStock ? 'Sold Out' : 'Add'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}
