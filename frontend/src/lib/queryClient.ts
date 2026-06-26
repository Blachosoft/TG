import { QueryClient } from '@tanstack/react-query'

/** Datos válidos toda la sesión: no se vuelve a pedir a Oracle hasta logout o cambio de filtros. */
export const SESSION_STALE_TIME = Number.POSITIVE_INFINITY

/** Tiempo en memoria antes de GC (mientras la pestaña siga abierta). */
export const SESSION_GC_TIME = 1000 * 60 * 60 * 12

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: SESSION_STALE_TIME,
      gcTime: SESSION_GC_TIME,
      retry: 1,
      refetchOnWindowFocus: false,
      refetchOnMount: false,
      refetchOnReconnect: false,
    },
  },
})

export function clearSessionCache() {
  queryClient.clear()
}
