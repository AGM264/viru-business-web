import { Pill, Store, Utensils, Wine } from "lucide-react";
import { CATEGORY_META, type PromoCategory } from "../types/promo";

export function CategoryIcon({
  category,
  className = "w-3.5 h-3.5",
}: {
  category: PromoCategory;
  className?: string;
}) {
  switch (category) {
    case "FARMACIA":
      return <Pill className={className} />;
    case "BAR_DISCOTECA":
      return <Wine className={className} />;
    case "COMIDA":
      return <Utensils className={className} />;
    case "TIENDA":
      return <Store className={className} />;
  }
}

export function CategoryBadge({ category }: { category: PromoCategory }) {
  const meta = CATEGORY_META[category];
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold ${meta.badgeBgClass} ${meta.badgeTextClass}`}
    >
      <CategoryIcon category={category} className="w-3.5 h-3.5" />
      <span>{meta.shortBadge}</span>
    </span>
  );
}
