"use client";

import { MapPin } from "lucide-react";
import { useTranslations } from "next-intl";
import { SelectField } from "@/components/ui/select-field";
import { ALL_CITIES_KEY } from "@/config/search";
import type { City } from "@/types/catalog";
import { useHomeCity } from "./home-city-context";

interface CityPickerProps {
  cities: City[];
  initialCityCode: string | null;
}

/** City picker of the quick search block. The choice is remembered for the next visit. */
export function CityPicker({ cities, initialCityCode }: CityPickerProps) {
  const t = useTranslations("Home");
  const { cityCode, pickCity, isPickerOpen, setPickerOpen, pickerTriggerRef } =
    useHomeCity(initialCityCode);

  const options = [
    { id: ALL_CITIES_KEY, label: t("allCities") },
    ...cities.map((city) => ({ id: city.code, label: city.name })),
  ];

  return (
    <SelectField
      label={t("cityLabel")}
      icon={MapPin}
      options={options}
      value={cityCode ?? ALL_CITIES_KEY}
      onChange={(id) => pickCity(id === ALL_CITIES_KEY ? null : id)}
      isOpen={isPickerOpen}
      onOpenChange={setPickerOpen}
      triggerRef={pickerTriggerRef}
    />
  );
}
