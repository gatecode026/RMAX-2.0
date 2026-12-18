import Image from "next/image";
import {
  Building2,
  Cog,
  Flame,
  Hospital,
  Landmark,
  Leaf,
  School,
  Settings,
  ShieldCheck,
  Truck,
  Wrench,
  Hotel,
  Users,
  Briefcase,
  GraduationCap,
  type LucideIcon,
} from "lucide-react";
import { ButtonLink } from "@/components/ui/Button";
import { Stars } from "@/components/home/Stars";
import { FeaturedTestimonial } from "@/components/home/Testimonials";
import type { DetailIcon, IDetailPoint } from "@/models/Product";
import type { TestimonialDTO, TrustPoint } from "@/lib/data/content";
import { initials } from "@/lib/home";
import { cn } from "@/lib/cn";

const ICONS: Record<string, LucideIcon> = {
  shield: ShieldCheck,
  truck: Truck,
  cog: Cog,
  flame: Flame,
  settings: Settings,
  leaf: Leaf,
  wrench: Wrench,
  school: School,
  hospital: Hospital,
  office: Building2,
  institution: Landmark,
  hotel: Hotel,
  users: Users,
  briefcase: Briefcase,
  graduation: GraduationCap,
};

function resolveApplicationIcon(icon?: string, title?: string): LucideIcon {
  const t = (title || "").toLowerCase();
  if (t.includes("school") || t.includes("college") || t.includes("campus") || t.includes("education") || t.includes("institute") || t.includes("universit")) return School;
  if (t.includes("office") || t.includes("workplace") || t.includes("corporate") || t.includes("workspace") || t.includes("business")) return Building2;
  if (t.includes("hospital") || t.includes("clinic") || t.includes("health") || t.includes("medical") || t.includes("nursing")) return Hospital;
  if (t.includes("hotel") || t.includes("hospitality") || t.includes("resort") || t.includes("hostel") || t.includes("guest")) return Hotel;
  if (t.includes("washroom") || t.includes("restroom") || t.includes("toilet") || t.includes("community")) return Users;
  if (t.includes("transit") || t.includes("station") || t.includes("airport") || t.includes("hub") || t.includes("commercial") || t.includes("public")) return Landmark;
  if (t.includes("factory") || t.includes("industry") || t.includes("plant") || t.includes("warehouse")) return Cog;
  if (t.includes("eco") || t.includes("green") || t.includes("waste")) return Leaf;
  if (icon && ICONS[icon]) return ICONS[icon];
  return Landmark;
}

const TRUST_ICONS: Record<TrustPoint["icon"], LucideIcon> = { shield: ShieldCheck, truck: Truck, cog: Cog };

const card = "rounded-[28px] border border-[#ECF1F8] bg-card shadow-[0_6px_24px_rgb(35_42_50/0.04)]";
const h2 = "font-heading text-title font-extrabold tracking-[-0.6px] text-charcoal";

export function RatingRow({ rating, label, stars }: { rating: string; label: string; stars: number }) {
  return (
    <p className="flex items-center gap-2 text-body-sm">
      <span className="font-bold text-charcoal">{rating}</span>
      <Stars value={stars} size={16} />
      <span className="text-[11px] text-muted">{label}</span>
    </p>
  );
}

/** Always a 2×2 bento grid — never widens to a single row, regardless of container width. */
export function SpecTiles({ tiles }: { tiles: { value: string; label: string }[] }) {
  return (
    <ul className="mt-5 grid grid-cols-2 gap-2.5 sm:gap-3">
      {tiles.map((t) => (
        <li key={t.label} className="min-w-0 rounded-[16px] bg-soft px-3.5 py-3 sm:px-5 sm:py-4">
          <p className="break-words font-sans text-[14px]/5 font-bold text-charcoal sm:text-[18px]/6">{t.value}</p>
          <p className="mt-0.5 break-words text-[12px]/4 text-muted sm:text-[13px]/4">{t.label}</p>
        </li>
      ))}
    </ul>
  );
}

export function TrustRow({ points }: { points: TrustPoint[] }) {
  return (
    <ul className="mt-8 grid gap-5 sm:grid-cols-3">
      {points.map((p) => {
        const Icon = TRUST_ICONS[p.icon] ?? ShieldCheck;
        return (
          <li key={p.title} className="flex items-start gap-3">
            <Icon aria-hidden className="mt-0.5 size-5 shrink-0 text-navy" />
            <div>
              <p className="text-body-sm font-semibold text-charcoal">{p.title}</p>
              <p className="text-[11px]/4 text-muted">{p.body}</p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export function OverviewSection({ text, image }: { text: string; image?: { src: string; alt: string; width: number; height: number } }) {
  const hasImage = Boolean(image?.src);
  return (
    <section
      id="overview"
      aria-labelledby="overview-h"
      className={cn(
        "scroll-mt-20 grid gap-6",
        hasImage ? "lg:grid-cols-[1fr_540px] xl:grid-cols-[1fr_641px]" : "grid-cols-1"
      )}
    >
      <div className={cn(card, "p-7 md:p-8")}>
        <h2 id="overview-h" className={h2}>
          Product overview.
        </h2>
        <p className="mt-4 text-body leading-[26px] text-muted">{text}</p>
      </div>
      {hasImage && image && (
        <div className="relative flex h-[220px] w-full items-center justify-center overflow-hidden rounded-[24px] border border-[#ECF1F8] bg-white p-3 shadow-[0_6px_24px_rgb(35_42_50/0.04)] sm:h-[276px]">
          <Image
            src={image.src}
            alt={image.alt}
            width={image.width}
            height={image.height}
            className="max-h-full w-auto object-contain"
          />
        </div>
      )}
    </section>
  );
}

function IconTile({ icon, title }: { icon: DetailIcon; title?: string }) {
  const Icon = resolveApplicationIcon(icon, title) || ICONS[icon] || Settings;
  return (
    <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-[14px] bg-soft text-navy">
      <Icon className="size-5" strokeWidth={1.6} />
    </span>
  );
}

export function FeaturesCard({ items }: { items: IDetailPoint[] }) {
  return (
    <section id="features" aria-labelledby="features-h" className={cn(card, "flex scroll-mt-20 flex-col p-7 md:p-8")}>
      <h2 id="features-h" className={h2}>
        Key features.
      </h2>
      <ul className="mt-6 grid gap-x-6 gap-y-5 sm:grid-cols-2">
        {items.map((f, i) => (
          <li key={f.title} className={cn("flex items-start gap-4 py-5", i >= 1 && "border-t border-line sm:border-t-0", i >= 2 && "sm:border-t sm:border-line")}>
            <IconTile icon={f.icon} title={f.title} />
            <div>
              <h3 className="text-body-sm font-bold text-charcoal">{f.title}</h3>
              <p className="mt-1 text-body-sm text-muted">{f.body}</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function ApplicationsCard({ items }: { items: IDetailPoint[] }) {
  return (
    <section id="applications" aria-labelledby="applications-h" className={cn(card, "flex scroll-mt-20 flex-col p-7 md:p-8")}>
      <h2 id="applications-h" className={h2}>
        Applications.
      </h2>
      <ul className="mt-6 grid gap-x-6 gap-y-5 sm:grid-cols-2">
        {items.map((a, i) => (
          <li
            key={a.title}
            className={cn(
              "flex items-start gap-4 py-5",
              i >= 1 && "border-t border-line sm:border-t-0",
              i >= 2 && "sm:border-t sm:border-line"
            )}
          >
            <IconTile icon={a.icon} title={a.title} />
            <div>
              <h3 className="text-body-sm font-bold text-charcoal">{a.title}</h3>
              <p className="mt-1 text-body-sm text-muted">{a.body}</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function TechSpecsCard({ rows }: { rows: { label: string; value: string }[] }) {
  return (
    <section id="specifications" aria-labelledby="specs-h" className={cn(card, "scroll-mt-20 p-7 md:p-8")}>
      <h2 id="specs-h" className={h2}>
        Technical specifications.
      </h2>
      <dl className="mt-6">
        {rows.map((r, i) => (
          <div key={r.label} className={cn("grid grid-cols-[1fr_1fr] gap-4 py-[14px] text-body-sm leading-5", i > 0 && "border-t border-line")}>
            <dt className="text-muted">{r.label}</dt>
            <dd className="text-charcoal">{r.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/** Navy testimonial banner at the foot of the detail page (same to same with homepage). */
export function ProductTestimonial({ t }: { t: TestimonialDTO }) {
  return <FeaturedTestimonial t={t} />;
}
