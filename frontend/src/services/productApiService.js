/**
 * Product API service connected to Django REST Framework.
 *
 * Endpoint:
 * - GET /api/products/?page=<n>  (ProductListAPIView — PageNumberPagination, active products only)
 */
import { apiClient, parseApiError } from './apiClient.js';

export function normalizeProduct(item) {
  if (!item) return null;
  return {
    id: String(item.id),
    name: item.name || '',
    description: item.description || '',
    sku: item.sku || '',
    memberPrice: Number(item.member_price ?? 0),
    retailPrice: Number(item.retail_price ?? 0),
    bv: Number(item.bv ?? 0),
  };
}

export const productApiService = {
  async listProducts({ page = 1 } = {}) {
    try {
      const response = await apiClient.get('/products/', {
        params: { page },
      });
      const data = response.data || {};
      const results = Array.isArray(data.results)
        ? data.results
        : Array.isArray(data)
          ? data
          : [];

      return {
        ok: true,
        count: typeof data.count === 'number' ? data.count : results.length,
        next: data.next || null,
        previous: data.previous || null,
        results: results.map(normalizeProduct),
      };
    } catch (error) {
      const parsed = parseApiError(error, {}, 'خطا در دریافت فهرست محصولات.');
      return {
        ok: false,
        status: parsed.status,
        message: parsed.message,
      };
    }
  },

  async listAllProducts(maxPages = 20) {
    const allProducts = [];
    let page = 1;

    while (page <= maxPages) {
      const res = await productApiService.listProducts({ page });
      if (!res.ok) {
        return res;
      }

      allProducts.push(...res.results);

      if (!res.next) {
        return {
          ok: true,
          count: res.count,
          results: allProducts,
        };
      }

      page += 1;
    }

    return {
      ok: true,
      count: allProducts.length,
      results: allProducts,
    };
  },
};
