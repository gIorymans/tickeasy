"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { saveCityPreference } from "@/lib/preferences/city-preference";

interface HomeCityContextValue {
  /** Code picked during this visit; undefined until the buyer changes it. */
  pickedCityCode: string | null | undefined;
  pickCity: (cityCode: string | null) => void;
  isPickerOpen: boolean;
  setPickerOpen: (isOpen: boolean) => void;
  /** Brings the city picker into view and opens it (used by the empty state). */
  openPicker: () => void;
  pickerTriggerRef: RefObject<HTMLButtonElement | null>;
}

const HomeCityContext = createContext<HomeCityContextValue | null>(null);

/**
 * Shares the selected city between the quick search block and the upcoming list,
 * which are separated by server-rendered sections. The remembered city comes from
 * a cookie on the server; this context only tracks changes made on the page.
 */
export function HomeCityProvider({ children }: { children: ReactNode }) {
  const [pickedCityCode, setPickedCityCode] = useState<string | null | undefined>(undefined);
  const [isPickerOpen, setPickerOpen] = useState(false);
  const pickerTriggerRef = useRef<HTMLButtonElement | null>(null);

  const pickCity = useCallback((cityCode: string | null) => {
    setPickedCityCode(cityCode);
    saveCityPreference(cityCode);
  }, []);

  const openPicker = useCallback(() => {
    pickerTriggerRef.current?.scrollIntoView({ block: "center" });
    pickerTriggerRef.current?.focus();
    setPickerOpen(true);
  }, []);

  const value = useMemo(
    () => ({ pickedCityCode, pickCity, isPickerOpen, setPickerOpen, openPicker, pickerTriggerRef }),
    [pickedCityCode, pickCity, isPickerOpen, openPicker],
  );

  return <HomeCityContext.Provider value={value}>{children}</HomeCityContext.Provider>;
}

function useHomeCityContext(): HomeCityContextValue {
  const context = useContext(HomeCityContext);
  if (!context) throw new Error("useHomeCity must be used inside HomeCityProvider");
  return context;
}

/**
 * Selected city for a home section.
 * @param initialCityCode city remembered from the previous visit, resolved on the server
 */
export function useHomeCity(initialCityCode: string | null) {
  const context = useHomeCityContext();
  const cityCode =
    context.pickedCityCode === undefined ? initialCityCode : context.pickedCityCode;
  return { ...context, cityCode };
}
