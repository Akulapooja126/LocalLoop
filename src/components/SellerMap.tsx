import { useEffect } from 'react';
import { MapContainer, Marker, Popup, TileLayer, useMap } from 'react-leaflet';
import L from 'leaflet';
import { Link } from 'react-router-dom';
import type { Seller } from '../types';

const sellerPin = L.divIcon({
  className: 'localloop-seller-pin',
  html: `<div style="width:26px;height:26px;border-radius:50%;background:#176B45;border:3px solid #ffffff;box-shadow:0 2px 6px rgba(0,0,0,0.28);"></div>`,
  iconSize: [26, 26],
  iconAnchor: [13, 13],
});

const userPin = L.divIcon({
  className: 'localloop-user-pin',
  html: `<div style="width:18px;height:18px;border-radius:50%;background:#F4A340;border:3px solid #ffffff;box-shadow:0 2px 6px rgba(0,0,0,0.28);"></div>`,
  iconSize: [18, 18],
  iconAnchor: [9, 9],
});

function Recenter({ center }: { center: [number, number] }) {
  const map = useMap();
  useEffect(() => {
    map.setView(center, map.getZoom(), { animate: true });
  }, [center, map]);
  return null;
}

interface SellerMapProps {
  sellers: Seller[];
  userCoords?: { lat: number | null; lng: number | null };
  heightClass?: string;
}

export function SellerMap({ sellers, userCoords, heightClass = 'h-[420px]' }: SellerMapProps) {
  const validSellers = sellers.filter((s) => {
    const [lng, lat] = s.location?.coordinates || [0, 0];
    return (
      Number.isFinite(lat) &&
      Number.isFinite(lng) &&
      !(lat === 0 && lng === 0)
    );
  });

  const hasUser =
    userCoords &&
    userCoords.lat != null &&
    userCoords.lng != null &&
    Number.isFinite(userCoords.lat) &&
    Number.isFinite(userCoords.lng);

  const center: [number, number] = hasUser
    ? [userCoords!.lat!, userCoords!.lng!]
    : validSellers.length > 0
    ? [validSellers[0].location.coordinates[1], validSellers[0].location.coordinates[0]]
    : [12.9716, 77.5946];

  return (
    <div className={`w-full ${heightClass} rounded-xl overflow-hidden border border-black/[0.08] bg-[#E8F5EC]`}>
      <MapContainer center={center} zoom={12} scrollWheelZoom={false} className="w-full h-full">
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <Recenter center={center} />
        {hasUser && (
          <Marker position={[userCoords!.lat!, userCoords!.lng!]} icon={userPin}>
            <Popup>
              <div className="text-sm font-medium text-[#242424]">Your Location</div>
            </Popup>
          </Marker>
        )}
        {validSellers.map((s) => {
          const [lng, lat] = s.location.coordinates;
          return (
            <Marker key={s._id} position={[lat, lng]} icon={sellerPin}>
              <Popup>
                <div className="min-w-[180px] space-y-1">
                  <p className="font-semibold text-sm text-[#242424]">{s.businessName}</p>
                  <p className="text-xs text-neutral-600">
                    {s.neighborhood ? `${s.neighborhood}, ` : ''}
                    {s.city} ({s.pincode})
                  </p>
                  {s.distanceKm != null && (
                    <p className="text-xs font-medium text-[#176B45]">{s.distanceKm} km away</p>
                  )}
                  <Link
                    to={`/sellers/${s._id}`}
                    className="inline-block pt-1 text-xs font-semibold text-[#176B45] underline"
                  >
                    Visit Storefront
                  </Link>
                </div>
              </Popup>
            </Marker>
          );
        })}
      </MapContainer>
    </div>
  );
}
