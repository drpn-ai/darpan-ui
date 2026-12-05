/**
 * DAR-BE-456: the Shopify Admin API version a new connection starts on: the newest dated version the backend supports
 * (shopify-darpan ShopifySourceCatalog.SUPPORTED_API_VERSIONS), the one migration SHOPIFY_API_2026_10 moves every
 * connection to. The admin app's Shopify API versions board (DAR-ADMIN-020) says when it retires; move this with it.
 */
export const DEFAULT_SHOPIFY_API_VERSION = '2026-10'
