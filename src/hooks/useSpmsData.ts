import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { mockDb } from '@/adapters/mockDatabase';
import { ENV } from '@/config/env';
import { spmsService, subscribeLiveMutations } from '@/services/spmsService';

export const SPMS_QUERY_KEY = ['hu-spms-store'] as const;

export function useSpmsData() {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (ENV.USE_MOCK_API) {
      return mockDb.subscribe(() => {
        queryClient.invalidateQueries({ queryKey: SPMS_QUERY_KEY });
      });
    }
    return subscribeLiveMutations(() => {
      queryClient.invalidateQueries({ queryKey: SPMS_QUERY_KEY });
    });
  }, [queryClient]);

  return useQuery({
    queryKey: SPMS_QUERY_KEY,
    queryFn: () => spmsService.getStoreSnapshot(),
    staleTime: 1000 * 30,
  });
}
