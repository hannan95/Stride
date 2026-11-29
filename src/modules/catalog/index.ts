/**
 * Module / catalog — public surface
 * ---------------------------------
 * Catalog is read-only in the MVP: there is no `actions.ts` because nothing in
 * the shopper-facing app writes a product. Admin CRUD lands later and will add
 * one, without changing this boundary.
 */
export {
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
