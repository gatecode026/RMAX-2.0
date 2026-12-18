import fs from "node:fs";
import path from "node:path";
import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/constants";
import { getAllProducts, getFamilies } from "@/lib/data/content";

const FALLBACK_PUBLIC_ROUTES = [
  "/",
  "/our-product",
  "/compare-models",
  "/institutional-quote",
  "/request-quotation",
  "/help",
  "/about-us",
  "/contact-us",
  "/shipping-exchanges-warranty",
  "/privacy-policy",
  "/terms-and-conditions",
];

const EXCLUDED_SEGMENTS = new Set([
  "admin",
  "manager",
  "api",
  "403",
  "account",
  "cart",
  "checkout",
  "login",
  "create-account",
  "forgot-password",
  "order-confirmation",
]);

/**
 * Walk `src/app` to automatically pick up any new public static `page.tsx` routes
 * added in the future (skipping route groups like `(site)`, dynamic `[...]` segments,
 * and private/transactional sections). Falls back to `FALLBACK_PUBLIC_ROUTES` if
 * `src/app` is not present in the runtime bundle.
 */
function discoverPublicRoutes(): string[] {
  const appDir = path.join(process.cwd(), "src", "app");
  if (!fs.existsSync(appDir)) return FALLBACK_PUBLIC_ROUTES;

  const routes = new Set<string>();

  function walk(dir: string, urlSegments: string[]) {
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }

    for (const entry of entries) {
      if (entry.isFile() && /^page\.(tsx|ts|jsx|js)$/.test(entry.name)) {
        const route = "/" + urlSegments.join("/");
        routes.add(route === "/" ? "/" : route.replace(/\/+$/, ""));
      } else if (entry.isDirectory()) {
        const name = entry.name;
        if (name.startsWith("_") || name.startsWith(".")) continue;
        // Dynamic segments (e.g. [slug]) are populated from database queries below.
        if (name.startsWith("[")) continue;

        const isRouteGroup = name.startsWith("(") && name.endsWith(")");
        if (!isRouteGroup && EXCLUDED_SEGMENTS.has(name)) continue;

        walk(path.join(dir, name), isRouteGroup ? urlSegments : [...urlSegments, name]);
      }
    }
  }

  walk(appDir, []);
  return routes.size > 0 ? Array.from(routes) : FALLBACK_PUBLIC_ROUTES;
}

function priorityFor(route: string): number {
  if (route === "/") return 1.0;
  if (route === "/our-product" || route === "/compare-models") return 0.9;
  if (route === "/institutional-quote" || route === "/request-quotation") return 0.8;
  return 0.7;
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [staticRoutes, products, families] = await Promise.all([
    Promise.resolve(discoverPublicRoutes()),
    getAllProducts(),
    getFamilies(),
  ]);

  const entries = new Map<string, MetadataRoute.Sitemap[number]>();

  for (const route of staticRoutes) {
    const url = `${SITE_URL}${route === "/" ? "" : route}`;
    entries.set(url, {
      url,
      changeFrequency: route === "/" || route === "/our-product" ? "weekly" : "monthly",
      priority: priorityFor(route),
    });
  }

  // Published products from MongoDB (automatically includes newly added/published products)
  for (const product of products) {
    if (!product.slug) continue;
    const url = `${SITE_URL}/products/${product.slug}`;
    entries.set(url, {
      url,
      lastModified: product.updatedAt ? new Date(product.updatedAt) : undefined,
      changeFrequency: "weekly",
      priority: 0.9,
    });
  }

  // Product family landing URLs (e.g. /products/incinerator)
  for (const family of families) {
    if (!family.slug) continue;
    const url = `${SITE_URL}/products/${family.slug}`;
    if (!entries.has(url)) {
      entries.set(url, {
        url,
        changeFrequency: "weekly",
        priority: 0.8,
      });
    }
  }

  return Array.from(entries.values());
}
