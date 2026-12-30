import React, { createContext, useCallback, useContext, useState } from 'react';

export interface UserLocation {
  lat: number | null;
  lng: number | null;
  city: string;
  pincode: string;
  label: string;
  source: 'gps' | 'manual' | 'unset';
}

interface LocationContextValue {
  location: UserLocation;
  locating: boolean;
  locationError: string | null;
  requestGps: () => void;
  setManualLocation: (city: string, pincode: string, coords?: { lat: number; lng: number } | null) => void;
  clearLocation: () => void;
}

const DEFAULT_LOCATION: UserLocation = {
  lat: null,
  lng: null,
  city: '',
  pincode: '',
  label: 'All neighborhoods',
  source: 'unset',
};

const LocationContext = createContext<LocationContextValue>({
  location: DEFAULT_LOCATION,
  locating: false,
  locationError: null,
  requestGps: () => {},
  setManualLocation: () => {},
  clearLocation: () => {},
});

export function LocationProvider({ children }: { children: React.ReactNode }) {
  const [location, setLocation] = useState<UserLocation>(DEFAULT_LOCATION);
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);

  const requestGps = useCallback(() => {
    if (!navigator.geolocation) {
      setLocationError('Geolocation is not supported in this browser. Enter your city or PIN code manually.');
      return;
    }
    setLocating(true);
    setLocationError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Math.round(pos.coords.latitude * 10000) / 10000;
        const lng = Math.round(pos.coords.longitude * 10000) / 10000;
        setLocation({
          lat,
          lng,
          city: '',
          pincode: '',
          label: `GPS (${lat.toFixed(2)}, ${lng.toFixed(2)})`,
          source: 'gps',
        });
        setLocating(false);
      },
      (err) => {
        setLocating(false);
        setLocationError(
          err.code === err.PERMISSION_DENIED
            ? 'Location access denied. Please enter your city or PIN code manually.'
            : 'Unable to determine your location right now. You can enter a city or PIN code manually.'
        );
      },
      { enableHighAccuracy: false, timeout: 9000 }
    );
  }, []);

  const setManualLocation = useCallback(
    (city: string, pincode: string, coords?: { lat: number; lng: number } | null) => {
      const cleanCity = city.trim();
      const cleanPin = pincode.trim();
      setLocationError(null);
      if (!cleanCity && !cleanPin) {
        setLocation(DEFAULT_LOCATION);
        return;
      }
      const parts = [cleanCity, cleanPin].filter(Boolean);
      setLocation({
        lat: coords?.lat ?? null,
        lng: coords?.lng ?? null,
        city: cleanCity,
        pincode: cleanPin,
        label: parts.join(', '),
        source: 'manual',
      });
    },
    []
  );

  const clearLocation = useCallback(() => {
    setLocationError(null);
    setLocation(DEFAULT_LOCATION);
  }, []);

  return (
    <LocationContext.Provider
      value={{
        location,
        locating,
        locationError,
        requestGps,
        setManualLocation,
        clearLocation,
      }}
    >
      {children}
    </LocationContext.Provider>
  );
}

export function useLocationContext() {
  return useContext(LocationContext);
}
