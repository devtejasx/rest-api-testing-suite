import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { userApisService } from "@/services";
import { useAuth } from "./useAuth";
import { queryKeys } from "./queryKeys";

/** The cache is kept per user, so signing in as someone else never shows the wrong list. */
function useMyApisKey() {
  return queryKeys.myApis(useAuth().user?.id ?? "signed-out");
}

function useMyApisMutation<TInput, TResult>(mutationFn: (input: TInput) => Promise<TResult>) {
  const queryClient = useQueryClient();
  const queryKey = useMyApisKey();
  return useMutation({
    mutationFn,
    onSettled: () => queryClient.invalidateQueries({ queryKey }),
  });
}

export function useMyApis() {
  const { isAuthenticated } = useAuth();
  return useQuery({
    queryKey: useMyApisKey(),
    queryFn: userApisService.list,
    enabled: isAuthenticated,
  });
}

export const useAddApi = () => useMyApisMutation(userApisService.add);
export const useCheckApi = () => useMyApisMutation(userApisService.check);
export const useDeleteApi = () => useMyApisMutation(userApisService.remove);
