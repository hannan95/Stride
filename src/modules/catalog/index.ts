/**
 * Module / catalog — public surface
 * ---------------------------------
 * Catalog reads live here. Writes only happen behind the admin panel, and live
 * in `./admin-actions.ts` — a "use server" file, so it is imported directly by
 * the admin pages rather than re-exported through this boundary (same rule as
 * the cart's actions).
 */
export {
  getProductById,
  getProductBySlug,
  getVariantsByIds,
  listAvailableSizes,
  listCategories,
  listFeaturedProducts,
  listProducts,
  type ProductCard,
  type ProductDetail,
  type ProductFilters,
} from "./queries";
export {
  categories,
  productImages,
  products,
  productVariants,
  type Category,
  type NewProduct,
  type NewProductVariant,
  type Product,
  type ProductImage,
  type ProductVariant,
} from "./schema";
