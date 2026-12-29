// src/services/network.ts
//
// One synchronous "am I online?" flag that any file can read, plus the
// error used to reject API calls instantly while offline.

import NetInfo from "@react-native-community/netinfo";

let online = true;

const compute = (s: {
  isConnected: boolean | null;
  isInternetReachable: boolean | null;
}) => !!s.isConnected && s.isInternetReachable !== false;

NetInfo.fetch().then((s) => {
  online = compute(s);
});
NetInfo.addEventListener((s) => {
  online = compute(s);
});

export const isOnline = () => online;

/** Looks like an axios network error (no `response`), so callers that
 *  already check `!error.response` treat it as "no connection". */
export const offlineError = (config?: any) => {
  const err: any = new Error("You are offline");
  err.isOffline = true;
  err.config = config;
  return err;
};
