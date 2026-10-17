"use client";

import { Check, ChevronDown, MapPin } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  Button,
  Label,
  ListBox,
  ListBoxItem,
  Popover,
  Select,
  SelectValue,
  type Key,
} from "react-aria-components";
import type { City } from "@/types/catalog";
import { useHomeCity } from "./home-city-context";

/** Select key for "all cities"; city codes are never this value. */
const ALL_CITIES_KEY = "__all__";

interface CityPickerProps {
  cities: City[];
  initialCityCode: string | null;
}

/** City picker of the quick search block. The choice is remembered for the next visit. */
export function CityPicker({ cities, initialCityCode }: CityPickerProps) {
  const t = useTranslations("Home");
  const { cityCode, pickCity, isPickerOpen, setPickerOpen, pickerTriggerRef } =
    useHomeCity(initialCityCode);

  const handleChange = (key: Key | null) => {
    if (key === null) return;
    pickCity(key === ALL_CITIES_KEY ? null : String(key));
  };

  return (
    <Select
      value={cityCode ?? ALL_CITIES_KEY}
      onChange={handleChange}
      isOpen={isPickerOpen}
      onOpenChange={setPickerOpen}
      className="flex min-w-0 flex-col gap-xs"
    >
      <Label className="text-label-md text-ink-muted">{t("cityLabel")}</Label>
      <Button
        ref={pickerTriggerRef}
        className="flex h-3xl w-full items-center gap-sm rounded-sm border border-border-strong bg-surface px-md text-left text-body-md text-ink outline-none data-[focus-visible]:border-info data-[focus-visible]:ring-1 data-[focus-visible]:ring-info"
      >
        <MapPin aria-hidden size={20} strokeWidth={1.75} className="shrink-0 text-ink-subtle" />
        <SelectValue className="min-w-0 flex-1 truncate" />
        <ChevronDown aria-hidden size={20} strokeWidth={1.75} className="shrink-0" />
      </Button>
      <Popover
        placement="bottom start"
        className="max-h-[320px] w-(--trigger-width) overflow-auto rounded-md bg-surface py-xs shadow-overlay outline-none"
      >
        <ListBox className="outline-none">
          <CityOption id={ALL_CITIES_KEY} label={t("allCities")} />
          {cities.map((city) => (
            <CityOption key={city.code} id={city.code} label={city.name} />
          ))}
        </ListBox>
      </Popover>
    </Select>
  );
}

function CityOption({ id, label }: { id: string; label: string }) {
  return (
    <ListBoxItem
      id={id}
      textValue={label}
      className="flex min-h-tap-min cursor-pointer items-center justify-between gap-md px-lg text-body-md text-ink outline-none data-[focused]:bg-neutral data-[selected]:font-semibold"
    >
      {({ isSelected }) => (
        <>
          <span>{label}</span>
          {isSelected && <Check aria-hidden size={20} strokeWidth={1.75} className="shrink-0" />}
        </>
      )}
    </ListBoxItem>
  );
}
