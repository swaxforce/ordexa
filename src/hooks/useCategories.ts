'use client';

import { useEffect, useState } from 'react';
import { getPublicCategoriesByCafe } from '@/lib/db/services/categoryService';
import type { CategoryPublicSelect } from '@/lib/db/services/categoryService';

type UseCategoriesResult = {
  categories: CategoryPublicSelect[];
  loading: boolean;
  error: string | null;
};

export function useCategories(cafeId: string): UseCategoriesResult {
  const [categories, setCategories] = useState<CategoryPublicSelect[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;

    async function fetchCategories(): Promise<void> {
      setLoading(true);
      setError(null);

      try {
        const result = await getPublicCategoriesByCafe(cafeId);

        if (!isMounted) return;

        if (!result.ok) {
          console.error('Category service error:', result.error);
          // FALLBACK: Return empty array instead of error to prevent UI crash
          setCategories([]);
          setError(null); // Don't show error to user
          return;
        }

        if (!Array.isArray(result.data)) {
          console.error('Unexpected categories response:', result.data);
          // FALLBACK: Return empty array instead of error to prevent UI crash
          setCategories([]);
          setError(null); // Don't show error to user
          return;
        }

        setCategories(result.data);
      } catch (err: unknown) {
        if (!isMounted) return;
        console.error('Unknown error while fetching categories:', err);
        // FALLBACK: Return empty array instead of error to prevent UI crash
        setCategories([]);
        setError(null); // Don't show error to user
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    }

    if (!cafeId) {
      setCategories([]);
      setLoading(false);
      setError('Kafe bilgisi bulunamadı.');
      return;
    }

    void fetchCategories();

    return () => {
      isMounted = false;
    };
  }, [cafeId]);

  return {
    categories,
    loading,
    error: loading ? null : error,
  };
}

// Client-side only hook
export function useCategoriesClient(cafeId: string): UseCategoriesResult {
  return useCategories(cafeId);
}
