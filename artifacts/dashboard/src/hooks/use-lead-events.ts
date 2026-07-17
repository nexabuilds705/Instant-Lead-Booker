import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  getListLeadsQueryKey,
  getGetDashboardStatsQueryKey,
  getGetDashboardActivityQueryKey,
  getListCallsQueryKey,
} from '@workspace/api-client-react';

export type LiveStatus = 'connecting' | 'connected' | 'disconnected';

/**
 * Subscribes to the API server's SSE stream at /api/events.
 * On lead.new / lead.scored / lead.calling / call.started events,
 * invalidates the relevant React Query caches so the UI updates instantly.
 */
export function useLeadEvents() {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<LiveStatus>('connecting');
  const esRef = useRef<EventSource | null>(null);

  useEffect(() => {
    let retryTimeout: ReturnType<typeof setTimeout>;
    let retries = 0;

    function connect() {
      const es = new EventSource('/api/events');
      esRef.current = es;
      setStatus('connecting');

      es.addEventListener('connected', () => {
        setStatus('connected');
        retries = 0;
      });

      es.addEventListener('lead.new', (e) => {
        try {
          const lead = JSON.parse(e.data) as { name: string; serviceRequested: string };
          // Refresh leads list and dashboard immediately
          void queryClient.invalidateQueries({ queryKey: getListLeadsQueryKey() });
          void queryClient.invalidateQueries({ queryKey: getGetDashboardStatsQueryKey() });
          void queryClient.invalidateQueries({ queryKey: getGetDashboardActivityQueryKey() });

          toast.info(`New lead — ${lead.name}`, {
            description: lead.serviceRequested,
            duration: 6000,
          });
        } catch { /* ignore parse errors */ }
      });

      es.addEventListener('lead.scored', () => {
        void queryClient.invalidateQueries({ queryKey: getListLeadsQueryKey() });
        void queryClient.invalidateQueries({ queryKey: getGetDashboardStatsQueryKey() });
        void queryClient.invalidateQueries({ queryKey: getGetDashboardActivityQueryKey() });
      });

      es.addEventListener('lead.calling', () => {
        void queryClient.invalidateQueries({ queryKey: getListLeadsQueryKey() });
        void queryClient.invalidateQueries({ queryKey: getGetDashboardStatsQueryKey() });
      });

      es.addEventListener('call.started', (e) => {
        try {
          const data = JSON.parse(e.data) as { leadName: string };
          void queryClient.invalidateQueries({ queryKey: getListCallsQueryKey() });
          toast.info(`Calling ${data.leadName}…`, { duration: 4000 });
        } catch { /* ignore */ }
      });

      es.addEventListener('call.completed', () => {
        void queryClient.invalidateQueries({ queryKey: getListCallsQueryKey() });
        void queryClient.invalidateQueries({ queryKey: getGetDashboardStatsQueryKey() });
        void queryClient.invalidateQueries({ queryKey: getGetDashboardActivityQueryKey() });
      });

      es.onerror = () => {
        setStatus('disconnected');
        es.close();
        // Exponential back-off: 2s, 4s, 8s … capped at 30s
        const delay = Math.min(2000 * 2 ** retries, 30_000);
        retries += 1;
        retryTimeout = setTimeout(connect, delay);
      };
    }

    connect();

    return () => {
      clearTimeout(retryTimeout);
      esRef.current?.close();
    };
  }, [queryClient]);

  return status;
}
