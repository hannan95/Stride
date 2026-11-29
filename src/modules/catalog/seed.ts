import { eq } from "drizzle-orm";
import { db } from "@/shared/db";
import { LogEvents, logger } from "@/shared/logging";
import { categories, productImages, products, productVariants } from "./schema";

/**
 * Module / catalog — seed
 * -----------------------
 * Idempotent demo data: run it as many times as you like.
 *
 *   bun run db:seed
 *
 * Products are upserted by slug; images and variants are replaced, which also
 * resets stock to the seed values (handy after clicking through a checkout and
 * decrementing it).
 */

const SEED_CATEGORIES = [
  { slug: "running", name: "Running", sortOrder: 1 },
  { slug: "trail", name: "Trail", sortOrder: 2 },
  { slug: "training", name: "Training", sortOrder: 3 },
  { slug: "lifestyle", name: "Lifestyle", sortOrder: 4 },
] as const;

const SIZES = [7, 7.5, 8, 8.5, 9, 9.5, 10, 10.5, 11, 12];

interface SeedProduct {
  slug: string;
  name: string;
  category: (typeof SEED_CATEGORIES)[number]["slug"];
  priceCents: number;
  compareAtCents?: number;
  colorway: string;
  description: string;
  image: string;
  featured?: boolean;
  /** Sizes to omit from the run (e.g. limited sizes). */
  omitSizes?: number[];
  /** Sizes seeded with zero stock, so the PDP shows a sold-out state. */
  soldOutSizes?: number[];
}

const SEED_PRODUCTS: SeedProduct[] = [
  {
    slug: "aero-runner-1",
    name: "Aero Runner 1",
    category: "running",
    priceCents: 12000,
    compareAtCents: 14000,
    colorway: "Volt / Black",
    description:
      "The everyday trainer: a nitrile-blend foam midsole that stays responsive past the ten-mile mark, wrapped in an engineered mesh that breathes before you notice you are hot.",
    image: "products/aero-runner-1.jpg",
    featured: true,
  },
  {
    slug: "terra-trail-gt",
    name: "Terra Trail GT",
    category: "trail",
    priceCents: 14500,
    colorway: "Moss / Clay",
    description:
      "Built for wet roots and loose descents. A 4mm lug pattern bites into mud, the rock plate keeps sharp stones out of your arches, and the gusseted tongue holds the fit when the ground stops cooperating.",
    image: "products/terra-trail-gt.jpg",
  },
  {
    slug: "court-classic-77",
    name: "Court Classic 77",
    category: "lifestyle",
    priceCents: 9000,
    colorway: "Sail / Gum",
    description:
      "A clean low-top in full-grain leather with a gum rubber outsole. It has looked the same for forty years because it works — with jeans, with cords, with whatever you wore yesterday.",
    image: "products/court-classic-77.jpg",
    featured: true,
    omitSizes: [7],
  },
  {
    slug: "apex-trainer",
    name: "Apex Trainer",
    category: "training",
    priceCents: 11000,
    colorway: "Bone / Ember",
    description:
      "Wide, flat and stable enough for squats, with a forefoot that flexes for sprints. If you only own one shoe for the gym floor, this is the one that does not complain.",
    image: "products/apex-trainer.jpg",
  },
  {
    slug: "drift-slip-on",
    name: "Drift Slip-On",
    category: "lifestyle",
    priceCents: 7500,
    colorway: "Sandstone",
    description:
      "A collapsible slip-on with a memory-foam footbed, made for the ten minutes between the airport gate and the taxi rank.",
    image: "products/drift-slip-on.jpg",
    soldOutSizes: [12],
  },
  {
    slug: "velocity-race-3",
    name: "Velocity Race 3",
    category: "running",
    priceCents: 18000,
    compareAtCents: 20000,
    colorway: "Crimson / White",
    description:
      "Carbon plate, supercritical foam, 38mm of stack under the heel. A race shoe that rewards a fast cadence and punishes laziness — exactly as intended.",
    image: "products/velocity-race-3.jpg",
    featured: true,
    omitSizes: [7, 12],
    soldOutSizes: [8],
  },
  {
    slug: "urban-hike-mid",
    name: "Urban Hike Mid",
    category: "trail",
    priceCents: 16000,
    colorway: "Graphite / Olive",
    description:
      "A mid-cut hiker with a waterproof membrane and a Vibram-style sole, sized for pavement but perfectly happy when the pavement ends.",
    image: "products/urban-hike-mid.jpg",
  },
  {
    slug: "cloudstep-everyday",
    name: "Cloudstep Everyday",
    category: "lifestyle",
    priceCents: 9500,
    colorway: "Cream / Slate",
    description:
      "Maximum-cushion walking shoe with a knit upper that gives your toes somewhere to go. The one you reach for when you are on your feet for nine hours.",
    image: "products/cloudstep-everyday.jpg",
  },
];

/** Deterministic stock so a reseed produces the same numbers every time. */
function stockFor(productIndex: number, size: number): number {
  const hash = (productIndex + 1) * 31 + Math.round(size * 10) * 7;
  return 4 + (hash % 14);
}

async function main() {
  logger.info(LogEvents.seedRun, { status: "started" });

  const categoryIds = new Map<string, string>();

  await db.transaction(async (tx) => {
    for (const category of SEED_CATEGORIES) {
      const [row] = await tx
        .insert(categories)
        .values(category)
        .onConflictDoUpdate({
          target: categories.slug,
          set: { name: category.name, sortOrder: category.sortOrder },
        })
        .returning({ id: categories.id });

      if (!row) throw new Error(`Failed to upsert category ${category.slug}`);
      categoryIds.set(category.slug, row.id);
    }
  });

  let productCount = 0;
  let variantCount = 0;

  for (const [index, seed] of SEED_PRODUCTS.entries()) {
    const categoryId = categoryIds.get(seed.category);
    if (!categoryId) throw new Error(`Unknown category ${seed.category}`);

    await db.transaction(async (tx) => {
      const [product] = await tx
        .insert(products)
        .values({
          slug: seed.slug,
          name: seed.name,
          description: seed.description,
          imageKey: seed.image,
          colorway: seed.colorway,
          priceCents: seed.priceCents,
          compareAtCents: seed.compareAtCents ?? null,
          categoryId,
          isFeatured: seed.featured ?? false,
        })
        .onConflictDoUpdate({
          target: products.slug,
          set: {
            name: seed.name,
            description: seed.description,
            imageKey: seed.image,
            colorway: seed.colorway,
            priceCents: seed.priceCents,
            compareAtCents: seed.compareAtCents ?? null,
            categoryId,
            isFeatured: seed.featured ?? false,
            updatedAt: new Date(),
          },
        })
        .returning({ id: products.id });

      if (!product) throw new Error(`Failed to upsert product ${seed.slug}`);

      // Replace children so a reseed restores images and stock exactly.
      await tx.delete(productImages).where(eq(productImages.productId, product.id));
      await tx.delete(productVariants).where(eq(productVariants.productId, product.id));

      await tx.insert(productImages).values([
        {
          productId: product.id,
          imageKey: seed.image,
          alt: `${seed.name} in ${seed.colorway}`,
          sortOrder: 0,
        },
      ]);

      const sizes = SIZES.filter((size) => !seed.omitSizes?.includes(size));

      const variantRows = sizes.map((size, sizeIndex) => ({
        productId: product.id,
        size,
        sku: `STR-${seed.slug.toUpperCase().replace(/-/g, "")}-${String(size).replace(".", "")}`,
        stock: seed.soldOutSizes?.includes(size) ? 0 : stockFor(index + sizeIndex, size),
      }));

      await tx.insert(productVariants).values(variantRows);
      variantCount += variantRows.length;
    });

    productCount += 1;
    logger.debug(LogEvents.seedRun, { product: seed.slug, sizes: SIZES.length });
  }

  logger.info(LogEvents.seedRun, {
    status: "finished",
    products: productCount,
    variants: variantCount,
    categories: categoryIds.size,
  });
}

main()
  .then(async () => {
    const { sql } = await import("@/shared/db");
    await sql.end({ timeout: 5 });
    process.exit(0);
  })
  .catch(async (error: unknown) => {
    logger.error(LogEvents.seedRun, {
      status: "failed",
      errorName: error instanceof Error ? error.name : "UnknownError",
      errorMessage: error instanceof Error ? error.message : String(error),
    });
    process.exit(1);
  });
