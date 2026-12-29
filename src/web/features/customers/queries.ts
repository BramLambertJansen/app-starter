import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import type { z } from 'zod';
import type { customersCreateInput, customersUpdateInput } from '#shared/contracts/customers.ts';
import { api } from '#web/lib/api.ts';

// Customers (spec customers): list per page with cursor, create, update and delete.
export const customersKeys = {
  all: ['customers'] as const,
  list: () => [...customersKeys.all, 'list'] as const,
};

const firstPage: string | null = null;

export function useCustomers() {
  return useInfiniteQuery({
    queryKey: customersKeys.list(),
    queryFn: ({ pageParam }) => api.call('GET /customers', pageParam === null ? {} : { cursor: pageParam }),
    initialPageParam: firstPage,
    getNextPageParam: (page) => page.nextCursor,
  });
}

// After every write, also a failed one, the actual list (the first try may have worked, or the customer is gone). The
// mutation waits for it, so a dialog closes on an updated list.
function useListMutation<Input, Output>(mutationFn: (input: Input) => Promise<Output>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSettled: () => queryClient.invalidateQueries({ queryKey: customersKeys.all }),
  });
}

export function useCreateCustomers() {
  return useListMutation((input: z.input<typeof customersCreateInput>) => api.call('POST /customers', input));
}

export function useUpdateCustomers() {
  return useListMutation((input: z.input<typeof customersUpdateInput>) => api.call('PATCH /customers/:id', input));
}

export function useDeleteCustomers() {
  return useListMutation((id: string) => api.call('DELETE /customers/:id', { id }));
}
