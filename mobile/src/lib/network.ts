import { useNetworkState } from 'expo-network';

/** Optimistic: only an explicit "not connected" counts as offline. Failed requests tell the rest. */
export function useIsOnline(): boolean {
  const { isConnected, isInternetReachable } = useNetworkState();
  // A building's Wi-Fi may reach the API but not the internet, so only full disconnection counts.
  return isConnected !== false || isInternetReachable === true;
}
