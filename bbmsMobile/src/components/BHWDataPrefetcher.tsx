// src/components/BHWDataPrefetcher.tsx
//
// Renders nothing. Whenever the BHW is online (app open, or connection
// comes back) it: 1) uploads the offline queue, 2) re-downloads all data.
// Prefetch is skipped while queue items are still pending so unsynced local
// changes aren't overwritten by older server data.

import { useEffect, useRef } from "react";
import { useOffline } from "../context/OfflineContext";
import { useAuth } from "../context/AuthContext";
import { prefetchAll } from "../services/OfflineData";

const BHWDataPrefetcher: React.FC = () => {
  const { isConnected, syncData, getQueue } = useOffline();
  const { user } = useAuth();
  const running = useRef(false);

  useEffect(() => {
    if (!isConnected || running.current) return;
    running.current = true;

    (async () => {
      try {
        await syncData(); // waits for any sync already in progress
        const pending = await getQueue();
        if (pending.length === 0) {
          const result = await prefetchAll({ userId: user?.id });
          if (result.failed.length) {
            console.warn("[prefetch] failed:", result.failed.join(", "));
          }
        } else {
          console.log(
            `[prefetch] skipped, ${pending.length} item(s) still pending`,
          );
        }
      } catch (e) {
        console.warn("[prefetch] error", e);
      } finally {
        running.current = false;
      }
    })();
  }, [isConnected, user?.id]);

  return null;
};

export default BHWDataPrefetcher;
