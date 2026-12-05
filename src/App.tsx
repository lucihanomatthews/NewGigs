/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Locate,
  LocateFixed,
  AlertCircle,
  Plus,
  Minus,
  Search,
  X,
  Layers,
  MapPin,
  Loader2,
  Users,
  Share2,
  Briefcase,
  Bell,
  User,
  Copy,
  Check,
  Star,
  ArrowUpRight,
  ShieldCheck,
} from 'lucide-react';

interface SearchResult {
  place_id: number;
  lat: string;
  lon: string;
  display_name: string;
  boundingbox?: [string, string, string, string];
  type?: string;
  class?: string;
}

type TabType = 'none' | 'seekers' | 'referrals' | 'gigs' | 'notifications' | 'profile';

export default function App() {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const accuracyCircleRef = useRef<L.Circle | null>(null);
  const searchMarkerRef = useRef<L.Marker | null>(null);
  const hasCenteredInitiallyRef = useRef<boolean>(false);

  // Layers
  const streetLayerRef = useRef<L.TileLayer | null>(null);
  const satelliteLayerRef = useRef<L.TileLayer | null>(null);
  const [isSatellite, setIsSatellite] = useState<boolean>(false);

  // Geolocation state
  const [coords, setCoords] = useState<{ lat: number; lng: number; accuracy: number } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isLocating, setIsLocating] = useState<boolean>(true);

  // Search state
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const [isSearching, setIsSearching] = useState<boolean>(false);
  const [isSearchOpen, setIsSearchOpen] = useState<boolean>(false);
  const [selectedPlaceName, setSelectedPlaceName] = useState<string | null>(null);
  const searchContainerRef = useRef<HTMLDivElement | null>(null);
  const searchDebounceRef = useRef<NodeJS.Timeout | null>(null);

  // Active Bottom Tab
  const [activeTab, setActiveTab] = useState<TabType>('none');
  const [copiedCode, setCopiedCode] = useState(false);

  // Initialize Map and Layers
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    // Default center before geolocation (starts at 0, 0 with low zoom)
    const map = L.map(mapContainerRef.current, {
      center: [20, 0],
      zoom: 2,
      zoomControl: false,
      attributionControl: false,
    });

    // Street layer (OpenStreetMap)
    const streetLayer = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
    });

    // Satellite layer (Esri World Imagery)
    const satelliteLayer = L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      {
        maxZoom: 19,
        maxNativeZoom: 19,
      }
    );

    streetLayer.addTo(map);
    streetLayerRef.current = streetLayer;
    satelliteLayerRef.current = satelliteLayer;
    mapInstanceRef.current = map;

    return () => {
      map.remove();
      mapInstanceRef.current = null;
    };
  }, []);

  // Handle Layer Toggle (Street <-> Satellite)
  const toggleMapLayer = () => {
    const map = mapInstanceRef.current;
    if (!map || !streetLayerRef.current || !satelliteLayerRef.current) return;

    if (isSatellite) {
      map.removeLayer(satelliteLayerRef.current);
      streetLayerRef.current.addTo(map);
      setIsSatellite(false);
    } else {
      map.removeLayer(streetLayerRef.current);
      satelliteLayerRef.current.addTo(map);
      setIsSatellite(true);
    }
  };

  // Track User Location
  useEffect(() => {
    if (!navigator.geolocation) {
      setErrorMsg('Geolocation is not supported by your browser.');
      setIsLocating(false);
      return;
    }

    setIsLocating(true);
    setErrorMsg(null);

    const handleSuccess = (position: GeolocationPosition) => {
      const { latitude, longitude, accuracy } = position.coords;
      const userLatLng: L.LatLngExpression = [latitude, longitude];

      setCoords({ lat: latitude, lng: longitude, accuracy });
      setIsLocating(false);
      setErrorMsg(null);

      const map = mapInstanceRef.current;
      if (!map) return;

      // Pulse marker icon
      const userIcon = L.divIcon({
        className: 'user-location-marker-container',
        html: `
          <div style="position: relative; width: 28px; height: 28px; display: flex; align-items: center; justify-content: center;">
            <div style="position: absolute; width: 28px; height: 28px; background: rgba(37, 99, 235, 0.35); border-radius: 50%; animation: pulse-ring 1.8s cubic-bezier(0.215, 0.61, 0.355, 1) infinite;"></div>
            <div style="position: relative; width: 14px; height: 14px; background: #2563eb; border: 2.5px solid #ffffff; border-radius: 50%; box-shadow: 0 2px 6px rgba(0,0,0,0.35);"></div>
          </div>
        `,
        iconSize: [28, 28],
        iconAnchor: [14, 14],
      });

      // Update or create marker
      if (!markerRef.current) {
        markerRef.current = L.marker(userLatLng, { icon: userIcon }).addTo(map);
        markerRef.current.bindPopup(
          `<div style="font-family: sans-serif; text-align: center; font-size: 13px;">
            <strong>Your Location</strong><br/>
            <span style="color: #64748b; font-size: 11px;">Accuracy: ±${Math.round(accuracy)}m</span>
          </div>`
        );
      } else {
        markerRef.current.setLatLng(userLatLng);
        markerRef.current.setIcon(userIcon);
      }

      // Update or create accuracy circle
      if (!accuracyCircleRef.current) {
        accuracyCircleRef.current = L.circle(userLatLng, {
          radius: accuracy,
          color: '#3b82f6',
          weight: 1.5,
          opacity: 0.6,
          fillColor: '#60a5fa',
          fillOpacity: 0.15,
        }).addTo(map);
      } else {
        accuracyCircleRef.current.setLatLng(userLatLng);
        accuracyCircleRef.current.setRadius(accuracy);
      }

      // Center map on user location the first time
      if (!hasCenteredInitiallyRef.current) {
        map.setView(userLatLng, 16, { animate: true });
        hasCenteredInitiallyRef.current = true;
      }
    };

    const handleError = (error: GeolocationPositionError) => {
      setIsLocating(false);
      switch (error.code) {
        case error.PERMISSION_DENIED:
          setErrorMsg('Location access was denied. Please allow location access to view your position on the map.');
          break;
        case error.POSITION_UNAVAILABLE:
          setErrorMsg('Location information is currently unavailable.');
          break;
        case error.TIMEOUT:
          setErrorMsg('Location request timed out. Retrying...');
          break;
        default:
          setErrorMsg('An error occurred while retrieving your location.');
          break;
      }
    };

    const watchId = navigator.geolocation.watchPosition(handleSuccess, handleError, {
      enableHighAccuracy: true,
      timeout: 15000,
      maximumAge: 0,
    });

    return () => {
      navigator.geolocation.clearWatch(watchId);
    };
  }, []);

  // Center on user location
  const handleCenterOnUser = () => {
    if (coords && mapInstanceRef.current) {
      mapInstanceRef.current.flyTo([coords.lat, coords.lng], 16, {
        duration: 0.8,
      });
      if (markerRef.current) {
        markerRef.current.openPopup();
      }
    } else if (navigator.geolocation) {
      setIsLocating(true);
      setErrorMsg(null);
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const { latitude, longitude } = pos.coords;
          if (mapInstanceRef.current) {
            mapInstanceRef.current.flyTo([latitude, longitude], 16, { duration: 0.8 });
          }
        },
        (err) => {
          setIsLocating(false);
          setErrorMsg(err.message);
        },
        { enableHighAccuracy: true }
      );
    }
  };

  const handleZoomIn = () => {
    mapInstanceRef.current?.zoomIn();
  };

  const handleZoomOut = () => {
    mapInstanceRef.current?.zoomOut();
  };

  // Close search dropdown on click outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (searchContainerRef.current && !searchContainerRef.current.contains(event.target as Node)) {
        setIsSearchOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Search logic using OpenStreetMap Nominatim API
  const fetchSearchResults = async (query: string) => {
    const trimmed = query.trim();
    if (!trimmed || trimmed.length < 2) {
      setSearchResults([]);
      setIsSearching(false);
      return;
    }

    setIsSearching(true);
    try {
      const response = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(
          trimmed
        )}&addressdetails=1&limit=6`
      );
      if (!response.ok) throw new Error('Search failed');
      const data: SearchResult[] = await response.json();
      setSearchResults(data);
      setIsSearchOpen(true);
    } catch {
      setSearchResults([]);
    } finally {
      setIsSearching(false);
    }
  };

  const handleSearchChange = (value: string) => {
    setSearchQuery(value);
    if (searchDebounceRef.current) {
      clearTimeout(searchDebounceRef.current);
    }

    if (value.trim().length >= 2) {
      setIsSearching(true);
      searchDebounceRef.current = setTimeout(() => {
        fetchSearchResults(value);
      }, 400);
    } else {
      setSearchResults([]);
      setIsSearchOpen(false);
      setIsSearching(false);
    }
  };

  const handleSearchSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (searchDebounceRef.current) {
      clearTimeout(searchDebounceRef.current);
    }
    if (searchQuery.trim().length >= 2) {
      fetchSearchResults(searchQuery);
    }
  };

  // Select place and fly map to it
  const handleSelectLocation = (result: SearchResult) => {
    const map = mapInstanceRef.current;
    if (!map) return;

    const lat = parseFloat(result.lat);
    const lon = parseFloat(result.lon);
    if (isNaN(lat) || isNaN(lon)) return;

    const parts = result.display_name.split(', ');
    const mainTitle = parts[0] || result.display_name;
    const subtitle = parts.slice(1).join(', ');

    setSelectedPlaceName(mainTitle);
    setSearchQuery(mainTitle);
    setIsSearchOpen(false);

    // Red destination pin
    const searchIcon = L.divIcon({
      className: 'search-destination-marker',
      html: `
        <div style="position: relative; width: 34px; height: 42px; display: flex; align-items: center; justify-content: center;">
          <svg width="34" height="42" viewBox="0 0 24 24" fill="#dc2626" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" style="filter: drop-shadow(0 3px 6px rgba(0,0,0,0.45));">
            <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path>
            <circle cx="12" cy="10" r="3" fill="#ffffff"></circle>
          </svg>
        </div>
      `,
      iconSize: [34, 42],
      iconAnchor: [17, 42],
      popupAnchor: [0, -38],
    });

    if (!searchMarkerRef.current) {
      searchMarkerRef.current = L.marker([lat, lon], { icon: searchIcon }).addTo(map);
    } else {
      searchMarkerRef.current.setLatLng([lat, lon]);
      searchMarkerRef.current.setIcon(searchIcon);
      if (!map.hasLayer(searchMarkerRef.current)) {
        searchMarkerRef.current.addTo(map);
      }
    }

    searchMarkerRef.current
      .bindPopup(
        `<div style="font-family: sans-serif; font-size: 13px; max-width: 220px; text-align: left; padding: 2px;">
          <strong style="color: #0f172a; font-size: 14px; display: block; margin-bottom: 2px;">${mainTitle}</strong>
          ${subtitle ? `<span style="color: #64748b; font-size: 11px; line-height: 1.3; display: block;">${subtitle}</span>` : ''}
        </div>`
      )
      .openPopup();

    if (result.boundingbox && result.boundingbox.length === 4) {
      const south = parseFloat(result.boundingbox[0]);
      const north = parseFloat(result.boundingbox[1]);
      const west = parseFloat(result.boundingbox[2]);
      const east = parseFloat(result.boundingbox[3]);

      if (!isNaN(south) && !isNaN(north) && !isNaN(west) && !isNaN(east)) {
        map.fitBounds(
          [
            [south, west],
            [north, east],
          ],
          { padding: [50, 50], maxZoom: 17, duration: 1.2 }
        );
        return;
      }
    }

    let zoomLevel = 15;
    if (result.type === 'country') zoomLevel = 6;
    else if (result.type === 'state' || result.type === 'province') zoomLevel = 8;
    else if (result.type === 'city' || result.type === 'county') zoomLevel = 12;

    map.flyTo([lat, lon], zoomLevel, { duration: 1.2 });
  };

  const handleClearSearch = () => {
    setSearchQuery('');
    setSearchResults([]);
    setIsSearchOpen(false);
    setSelectedPlaceName(null);
    if (searchMarkerRef.current && mapInstanceRef.current) {
      mapInstanceRef.current.removeLayer(searchMarkerRef.current);
    }
  };

  const handleTabClick = (tab: TabType) => {
    setActiveTab((prev) => (prev === tab ? 'none' : tab));
  };

  const handleCopyCode = () => {
    navigator.clipboard.writeText('SEEKER-2026-MAP');
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  return (
    <div className="relative w-screen h-[100dvh] h-screen m-0 p-0 overflow-hidden bg-slate-100 flex flex-col">
      <style>{`
        @keyframes pulse-ring {
          0% {
            transform: scale(0.6);
            opacity: 0.8;
          }
          100% {
            transform: scale(2.2);
            opacity: 0;
          }
        }
        .user-location-marker-container,
        .search-destination-marker {
          background: transparent !important;
          border: none !important;
        }
        .leaflet-control-attribution {
          display: none !important;
        }
      `}</style>

      {/* Fullscreen Map Canvas */}
      <div ref={mapContainerRef} className="w-full h-full z-0 flex-1" />

      {/* Top Search Bar */}
      <div
        ref={searchContainerRef}
        className="fixed top-4 left-1/2 -translate-x-1/2 z-[1000] w-[calc(100%-2rem)] max-w-md sm:max-w-lg"
      >
        <form onSubmit={handleSearchSubmit} className="relative">
          <div className="flex items-center w-full bg-white/95 backdrop-blur-md rounded-full shadow-lg border border-slate-200/90 pl-4 pr-2 py-2 transition-all focus-within:ring-2 focus-within:ring-blue-500 focus-within:border-blue-500">
            <Search className="w-5 h-5 text-slate-400 shrink-0 mr-2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => handleSearchChange(e.target.value)}
              onFocus={() => {
                if (searchResults.length > 0) setIsSearchOpen(true);
              }}
              placeholder="Search area, street address, province..."
              className="w-full bg-transparent border-none outline-none text-slate-800 placeholder-slate-400 text-sm sm:text-base font-normal leading-normal"
            />
            {isSearching && (
              <Loader2 className="w-4 h-4 text-blue-600 animate-spin shrink-0 mx-2" />
            )}
            {searchQuery && !isSearching && (
              <button
                type="button"
                onClick={handleClearSearch}
                title="Clear search"
                aria-label="Clear search"
                className="p-1.5 hover:bg-slate-100 rounded-full text-slate-400 hover:text-slate-600 transition shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </form>

        {/* Search Results Dropdown */}
        {isSearchOpen && searchResults.length > 0 && (
          <div className="absolute top-full left-0 right-0 mt-2 bg-white/95 backdrop-blur-md rounded-2xl shadow-2xl border border-slate-200 overflow-hidden max-h-80 overflow-y-auto divide-y divide-slate-100 animate-in fade-in slide-in-from-top-1 duration-150">
            {searchResults.map((result) => {
              const parts = result.display_name.split(', ');
              const primary = parts[0];
              const secondary = parts.slice(1).join(', ');

              return (
                <button
                  key={result.place_id}
                  onClick={() => handleSelectLocation(result)}
                  className="w-full px-4 py-3 text-left hover:bg-blue-50/80 active:bg-blue-100/70 transition flex items-start gap-3 cursor-pointer group"
                >
                  <div className="p-2 bg-slate-100 group-hover:bg-blue-100 rounded-full text-slate-500 group-hover:text-blue-600 shrink-0 transition-colors mt-0.5">
                    <MapPin className="w-4 h-4" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-slate-900 truncate group-hover:text-blue-700">
                      {primary}
                    </p>
                    {secondary && (
                      <p className="text-xs text-slate-500 truncate mt-0.5">
                        {secondary}
                      </p>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {/* Empty state */}
        {isSearchOpen && !isSearching && searchResults.length === 0 && searchQuery.trim().length >= 2 && (
          <div className="absolute top-full left-0 right-0 mt-2 bg-white/95 backdrop-blur-md rounded-2xl shadow-xl border border-slate-200 p-4 text-center text-sm text-slate-500">
            No locations found for &ldquo;{searchQuery}&rdquo;
          </div>
        )}
      </div>

      {/* Floating Map Action Bubbles (Fixed with guaranteed clearance above bottom menu bar) */}
      <div
        className="fixed right-4 sm:right-6 z-[950] flex flex-col items-center gap-2.5"
        style={{ bottom: 'calc(76px + env(safe-area-inset-bottom, 0px) + 20px)' }}
      >
        {/* Satellite Toggle Bubble */}
        <button
          onClick={toggleMapLayer}
          title={isSatellite ? 'Switch to Street View' : 'Switch to Satellite View'}
          aria-label={isSatellite ? 'Switch to Street View' : 'Switch to Satellite View'}
          className={`w-11 h-11 sm:w-12 sm:h-12 rounded-full shadow-lg hover:shadow-xl active:scale-95 transition-all border cursor-pointer flex items-center justify-center focus:outline-none focus:ring-2 focus:ring-blue-500 ${
            isSatellite
              ? 'bg-blue-600 text-white border-blue-700 ring-2 ring-blue-400/50'
              : 'bg-white text-slate-700 hover:bg-slate-50 border-slate-200/90'
          }`}
        >
          <Layers className="w-5 h-5 stroke-[2.2]" />
        </button>

        {/* Zoom In Bubble */}
        <button
          onClick={handleZoomIn}
          title="Zoom In"
          aria-label="Zoom In"
          className="w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-white text-slate-700 shadow-lg hover:shadow-xl hover:bg-slate-50 active:scale-95 transition-all border border-slate-200/90 cursor-pointer flex items-center justify-center focus:outline-none focus:ring-2 focus:ring-blue-500"
        >
          <Plus className="w-5 h-5 stroke-[2.5]" />
        </button>

        {/* Zoom Out Bubble */}
        <button
          onClick={handleZoomOut}
          title="Zoom Out"
          aria-label="Zoom Out"
          className="w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-white text-slate-700 shadow-lg hover:shadow-xl hover:bg-slate-50 active:scale-95 transition-all border border-slate-200/90 cursor-pointer flex items-center justify-center focus:outline-none focus:ring-2 focus:ring-blue-500"
        >
          <Minus className="w-5 h-5 stroke-[2.5]" />
        </button>

        {/* My Location Bubble */}
        <button
          onClick={handleCenterOnUser}
          title={coords ? 'Center on my location' : 'Locate me'}
          aria-label="Center on my location"
          className="w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-white text-slate-800 shadow-lg hover:shadow-xl hover:bg-slate-50 active:scale-95 transition-all border border-slate-200/90 cursor-pointer flex items-center justify-center focus:outline-none focus:ring-2 focus:ring-blue-500"
        >
          {coords ? (
            <LocateFixed className="w-5 h-5 sm:w-6 sm:h-6 text-blue-600 stroke-[2.2]" />
          ) : (
            <Locate className={`w-5 h-5 sm:w-6 sm:h-6 ${isLocating ? 'animate-spin text-blue-500' : 'text-slate-600'} stroke-[2.2]`} />
          )}
        </button>
      </div>

      {/* Selected Location Pill (Positioned cleanly above bottom menu bar) */}
      {selectedPlaceName && (
        <div
          className="fixed left-4 sm:left-6 z-[950] max-w-[calc(100%-140px)] bg-white/95 backdrop-blur-md border border-slate-200 text-slate-800 px-3.5 py-2 rounded-full shadow-lg flex items-center gap-2"
          style={{ bottom: 'calc(76px + env(safe-area-inset-bottom, 0px) + 20px)' }}
        >
          <MapPin className="w-4 h-4 text-red-500 shrink-0" />
          <span className="text-xs sm:text-sm font-medium truncate text-slate-900">{selectedPlaceName}</span>
          <button
            onClick={handleClearSearch}
            className="text-slate-400 hover:text-slate-600 p-0.5 rounded-full hover:bg-slate-100 transition shrink-0 cursor-pointer"
            title="Clear selected location"
            aria-label="Clear selected location"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Error notification banner if location is denied or unavailable */}
      {errorMsg && (
        <div
          className="fixed left-1/2 -translate-x-1/2 z-[950] max-w-md w-[90%] bg-white/95 backdrop-blur-sm border border-red-200 text-slate-800 px-4 py-3 rounded-xl shadow-lg flex items-start gap-3"
          style={{ bottom: 'calc(76px + env(safe-area-inset-bottom, 0px) + 24px)' }}
        >
          <AlertCircle className="w-5 h-5 text-red-500 shrink-0 mt-0.5" />
          <div className="flex-1 text-sm leading-tight">
            <p className="font-medium text-slate-900 mb-0.5">Location Access</p>
            <p className="text-slate-600 text-xs">{errorMsg}</p>
          </div>
          <button
            onClick={handleCenterOnUser}
            className="text-xs bg-blue-600 hover:bg-blue-700 text-white font-medium px-3 py-1.5 rounded-md transition cursor-pointer shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* Interactive Modal / Drawer for Active Bottom Menu Items */}
      {activeTab !== 'none' && (
        <div className="fixed inset-0 z-[1100] flex flex-col justify-end pointer-events-none">
          {/* Backdrop */}
          <div
            onClick={() => setActiveTab('none')}
            className="fixed inset-0 bg-black/30 backdrop-blur-xs pointer-events-auto transition-opacity"
          />

          {/* Sheet Content */}
          <div className="relative z-10 w-full max-w-lg mx-auto bg-white rounded-t-3xl shadow-2xl border-t border-slate-200/80 pointer-events-auto flex flex-col max-h-[75vh] animate-in slide-in-from-bottom duration-200">
            {/* Drawer Drag Pill & Header */}
            <div className="pt-3 pb-2 px-6 flex flex-col border-b border-slate-100">
              <div className="w-12 h-1 bg-slate-300 rounded-full mx-auto mb-3" />
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 bg-blue-50 text-blue-600 rounded-xl">
                    {activeTab === 'seekers' && <Users className="w-5 h-5" />}
                    {activeTab === 'referrals' && <Share2 className="w-5 h-5" />}
                    {activeTab === 'gigs' && <Briefcase className="w-5 h-5" />}
                    {activeTab === 'notifications' && <Bell className="w-5 h-5" />}
                    {activeTab === 'profile' && <User className="w-5 h-5" />}
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-slate-900 capitalize leading-tight">
                      {activeTab === 'gigs' ? 'GiGs Board' : activeTab}
                    </h3>
                    <p className="text-xs text-slate-500">
                      {activeTab === 'seekers' && 'Discover people offering or seeking skills nearby'}
                      {activeTab === 'referrals' && 'Share your invite link & earn rewards'}
                      {activeTab === 'gigs' && 'Explore active tasks and gigs in your area'}
                      {activeTab === 'notifications' && 'Updates, messages & activity alerts'}
                      {activeTab === 'profile' && 'Your account overview & credentials'}
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setActiveTab('none')}
                  className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-full transition cursor-pointer"
                  title="Close panel"
                  aria-label="Close panel"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Scrollable Body Content */}
            <div className="p-5 overflow-y-auto space-y-4">
              {/* Seekers View */}
              {activeTab === 'seekers' && (
                <div className="space-y-3">
                  {[
                    { name: 'Sarah Jenkins', role: 'Graphic & UI Designer', distance: '1.2 km away', rating: '4.9', tags: ['Logo', 'Figma', 'Web'] },
                    { name: 'Marcus Chen', role: 'Electrician & Handyman', distance: '2.5 km away', rating: '5.0', tags: ['Wiring', 'Repairs'] },
                    { name: 'Elena Rostova', role: 'Mobile Dog Groomer', distance: '3.1 km away', rating: '4.8', tags: ['Pets', 'Care'] },
                    { name: 'David Ndlovu', role: 'Math & Physics Tutor', distance: '4.0 km away', rating: '4.9', tags: ['STEM', 'Exams'] },
                  ].map((seeker, i) => (
                    <div key={i} className="p-3.5 bg-slate-50 hover:bg-slate-100/80 rounded-2xl border border-slate-200/70 transition flex items-center justify-between">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <p className="font-semibold text-sm text-slate-900">{seeker.name}</p>
                          <span className="flex items-center text-xs text-amber-600 font-medium">
                            <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500 mr-0.5" />
                            {seeker.rating}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600">{seeker.role}</p>
                        <div className="flex items-center gap-1.5 pt-1">
                          <span className="text-[11px] bg-white border border-slate-200 text-slate-600 px-2 py-0.5 rounded-full font-medium">
                            {seeker.distance}
                          </span>
                          {seeker.tags.map((t, ti) => (
                            <span key={ti} className="text-[11px] bg-blue-50 text-blue-600 px-2 py-0.5 rounded-full font-medium">
                              {t}
                            </span>
                          ))}
                        </div>
                      </div>
                      <button className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg shadow-sm cursor-pointer transition">
                        Connect
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {/* Referrals View */}
              {activeTab === 'referrals' && (
                <div className="space-y-4">
                  <div className="bg-gradient-to-br from-blue-600 to-indigo-700 text-white p-5 rounded-2xl shadow-md">
                    <p className="text-xs font-medium uppercase tracking-wider text-blue-200">Invite & Earn</p>
                    <h4 className="text-xl font-bold mt-1">Get $25 for every active seeker or gig creator</h4>
                    <p className="text-xs text-blue-100 mt-1">
                      Share your unique referral link. When friends sign up and complete their first gig, both of you earn credits.
                    </p>

                    <div className="mt-4 bg-white/10 backdrop-blur-md rounded-xl p-2.5 flex items-center justify-between border border-white/20">
                      <span className="text-sm font-mono font-bold tracking-wider pl-2">SEEKER-2026-MAP</span>
                      <button
                        onClick={handleCopyCode}
                        className="flex items-center gap-1.5 px-3 py-1.5 bg-white text-blue-700 rounded-lg text-xs font-semibold hover:bg-blue-50 active:scale-95 transition cursor-pointer"
                      >
                        {copiedCode ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        {copiedCode ? 'Copied!' : 'Copy Code'}
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl text-center">
                      <p className="text-xs text-slate-500 font-medium">Total Referrals</p>
                      <p className="text-xl font-bold text-slate-900 mt-0.5">14</p>
                    </div>
                    <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl text-center">
                      <p className="text-xs text-slate-500 font-medium">Earned Rewards</p>
                      <p className="text-xl font-bold text-emerald-600 mt-0.5">$350</p>
                    </div>
                  </div>
                </div>
              )}

              {/* GiGs View */}
              {activeTab === 'gigs' && (
                <div className="space-y-3">
                  {[
                    { title: 'Local Courier & Delivery', rate: '$45 / task', location: 'Downtown Area (1.5 km)', urgency: 'Immediate', category: 'Logistics' },
                    { title: 'Drone Real Estate Photography', rate: '$180 / session', location: 'Hillside Suburb (3.2 km)', urgency: 'Tomorrow', category: 'Creative' },
                    { title: 'Emergency Plumbing Check', rate: '$85 / hr', location: 'West Avenue (2.0 km)', urgency: 'High', category: 'Home' },
                    { title: 'Weekend Event Setup & Audio', rate: '$150 / day', location: 'Civic Center (5.1 km)', urgency: 'This Sat', category: 'Events' },
                  ].map((gig, i) => (
                    <div key={i} className="p-3.5 bg-slate-50 hover:bg-slate-100/80 rounded-2xl border border-slate-200/70 transition space-y-2">
                      <div className="flex items-start justify-between">
                        <div>
                          <h4 className="font-semibold text-sm text-slate-900">{gig.title}</h4>
                          <p className="text-xs text-slate-500 mt-0.5">{gig.location}</p>
                        </div>
                        <span className="text-sm font-bold text-emerald-600 bg-emerald-50 px-2.5 py-1 rounded-lg border border-emerald-200">
                          {gig.rate}
                        </span>
                      </div>
                      <div className="flex items-center justify-between pt-1">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-slate-200 text-slate-700">
                            {gig.category}
                          </span>
                          <span className="text-[10px] font-medium text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full">
                            {gig.urgency}
                          </span>
                        </div>
                        <button className="flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700 cursor-pointer">
                          View details <ArrowUpRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Notifications View */}
              {activeTab === 'notifications' && (
                <div className="space-y-2.5">
                  {[
                    { title: 'New GiG available nearby', desc: 'A new local delivery gig matches your location coordinates.', time: '10m ago', unread: true },
                    { title: 'Referral reward credited', desc: 'Your friend Jason signed up! $25 has been added to your balance.', time: '2h ago', unread: true },
                    { title: 'Profile verification approved', desc: 'Your address and ID verification badge is now active.', time: '1d ago', unread: false },
                    { title: 'Location search update', desc: 'OpenStreetMap satellite tiles updated for your regional district.', time: '3d ago', unread: false },
                  ].map((n, i) => (
                    <div
                      key={i}
                      className={`p-3.5 rounded-2xl border transition flex items-start gap-3 ${
                        n.unread ? 'bg-blue-50/60 border-blue-200' : 'bg-slate-50 border-slate-200/70'
                      }`}
                    >
                      <div className={`p-2 rounded-full shrink-0 mt-0.5 ${n.unread ? 'bg-blue-600 text-white' : 'bg-slate-200 text-slate-600'}`}>
                        <Bell className="w-4 h-4" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between">
                          <p className="text-xs font-bold text-slate-900">{n.title}</p>
                          <span className="text-[10px] text-slate-400">{n.time}</span>
                        </div>
                        <p className="text-xs text-slate-600 mt-0.5 leading-snug">{n.desc}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Profile View */}
              {activeTab === 'profile' && (
                <div className="space-y-4">
                  <div className="flex items-center gap-3.5 p-3.5 bg-slate-50 rounded-2xl border border-slate-200">
                    <div className="w-13 h-13 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold text-lg shadow-sm">
                      AH
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5">
                        <h4 className="font-bold text-slate-900 text-sm">Alex Hunter</h4>
                        <ShieldCheck className="w-4 h-4 text-blue-600" />
                      </div>
                      <p className="text-xs text-slate-500">alex.hunter@example.com</p>
                      <p className="text-[11px] text-emerald-600 font-medium mt-0.5">Verified Seeker & Creator</p>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="p-3 bg-white border border-slate-200 rounded-xl flex items-center justify-between text-xs">
                      <span className="text-slate-600">Location Services</span>
                      <span className="text-blue-600 font-semibold">High Accuracy (GPS)</span>
                    </div>
                    <div className="p-3 bg-white border border-slate-200 rounded-xl flex items-center justify-between text-xs">
                      <span className="text-slate-600">Map Tile Provider</span>
                      <span className="text-slate-900 font-semibold">OpenStreetMap & Esri</span>
                    </div>
                    <div className="p-3 bg-white border border-slate-200 rounded-xl flex items-center justify-between text-xs">
                      <span className="text-slate-600">Account Status</span>
                      <span className="text-emerald-600 font-semibold">Active & Online</span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Bottom Menu Bar */}
      <nav
        aria-label="Bottom Navigation"
        className="fixed bottom-0 left-0 right-0 z-[1000] bg-white/95 backdrop-blur-md border-t border-slate-200/90 px-2 sm:px-6 pt-1.5 shadow-[0_-4px_20px_rgba(0,0,0,0.06)]"
        style={{ paddingBottom: 'max(8px, env(safe-area-inset-bottom, 8px))' }}
      >
        <div className="grid grid-cols-5 max-w-lg mx-auto items-center">
          {/* 1. Seekers */}
          <button
            onClick={() => handleTabClick('seekers')}
            className={`flex flex-col items-center justify-center py-1.5 px-1 rounded-xl transition cursor-pointer select-none ${
              activeTab === 'seekers'
                ? 'text-blue-600 font-semibold bg-blue-50/70'
                : 'text-slate-500 hover:text-slate-800 hover:bg-slate-50'
            }`}
          >
            <Users className="w-5 h-5 stroke-[2]" />
            <span className="text-[10px] sm:text-[11px] font-medium leading-none mt-1">Seekers</span>
          </button>

          {/* 2. Referrals */}
          <button
            onClick={() => handleTabClick('referrals')}
            className={`flex flex-col items-center justify-center py-1.5 px-1 rounded-xl transition cursor-pointer select-none ${
              activeTab === 'referrals'
                ? 'text-blue-600 font-semibold bg-blue-50/70'
                : 'text-slate-500 hover:text-slate-800 hover:bg-slate-50'
            }`}
          >
            <Share2 className="w-5 h-5 stroke-[2]" />
            <span className="text-[10px] sm:text-[11px] font-medium leading-none mt-1">Referrals</span>
          </button>

          {/* 3. GiGs */}
          <button
            onClick={() => handleTabClick('gigs')}
            className={`flex flex-col items-center justify-center py-1.5 px-1 rounded-xl transition cursor-pointer select-none ${
              activeTab === 'gigs'
                ? 'text-blue-600 font-semibold bg-blue-50/70'
                : 'text-slate-500 hover:text-slate-800 hover:bg-slate-50'
            }`}
          >
            <Briefcase className="w-5 h-5 stroke-[2]" />
            <span className="text-[10px] sm:text-[11px] font-medium leading-none mt-1">GiGs</span>
          </button>

          {/* 4. Notification Bell */}
          <button
            onClick={() => handleTabClick('notifications')}
            className={`flex flex-col items-center justify-center py-1.5 px-1 rounded-xl transition cursor-pointer select-none ${
              activeTab === 'notifications'
                ? 'text-blue-600 font-semibold bg-blue-50/70'
                : 'text-slate-500 hover:text-slate-800 hover:bg-slate-50'
            }`}
          >
            <div className="relative">
              <Bell className="w-5 h-5 stroke-[2]" />
              <span className="absolute -top-0.5 -right-0.5 w-2 h-2 bg-red-500 rounded-full ring-2 ring-white" />
            </div>
            <span className="text-[10px] sm:text-[11px] font-medium leading-none mt-1">Notifications</span>
          </button>

          {/* 5. Profile */}
          <button
            onClick={() => handleTabClick('profile')}
            className={`flex flex-col items-center justify-center py-1.5 px-1 rounded-xl transition cursor-pointer select-none ${
              activeTab === 'profile'
                ? 'text-blue-600 font-semibold bg-blue-50/70'
                : 'text-slate-500 hover:text-slate-800 hover:bg-slate-50'
            }`}
          >
            <User className="w-5 h-5 stroke-[2]" />
            <span className="text-[10px] sm:text-[11px] font-medium leading-none mt-1">Profile</span>
          </button>
        </div>
      </nav>
    </div>
  );
}
