import { useSyncExternalStore } from "react";
import { getState, subscribe } from "./store";
import type { RelayState } from "./types";

export function useRelay(): RelayState {
  return useSyncExternalStore(subscribe, getState, getState);
}
