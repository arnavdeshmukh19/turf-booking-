import { useEffect, useRef, useState } from 'react';
import { MapPin, RotateCw } from 'lucide-react';
import type { Tables } from '@/integrations/supabase/types';

type Turf = Tables<'turfs'>;
type MapPoint = { lat: number; lng: number };
type MapHandle = {
  panTo: (point: MapPoint) => void;
  setZoom: (zoom: number) => void;
};
type MarkerHandle = {
  setMap: (map: MapHandle | null) => void;
  addListener: (event: string, handler: () => void) => { remove: () => void };
};
type MapsNamespace = {
  Map: new (element: HTMLElement, options: Record<string, unknown>) => MapHandle;
  Marker: new (options: {
    map: MapHandle;
    position: MapPoint;
    title: string;
    label: { text: string; color: string; fontWeight: string; fontSize: string };
  }) => MarkerHandle;
  event: { clearInstanceListeners: (target: MarkerHandle) => void };
};
type MapsWindow = Window & {
  google?: { maps: MapsNamespace };
  initTurfBookMap?: () => void;
  gm_authFailure?: () => void;
};

interface TurfMapProps {
  turfs: Turf[];
  activeTurfId?: string;
  onSelectTurf: (id: string) => void;
}

export function TurfMap({ turfs, activeTurfId, onSelectTurf }: TurfMapProps) {
  const mapElement = useRef<HTMLDivElement>(null);
  const mapInstance = useRef<MapHandle | null>(null);
  const markers = useRef<MarkerHandle[]>([]);
  const listeners = useRef<Array<{ remove: () => void }>>([]);
  const callbacks = useRef({ turfs, onSelectTurf });
  const [mapReady, setMapReady] = useState(false);
  const [mapError, setMapError] = useState('');

  callbacks.current = { turfs, onSelectTurf };

  useEffect(() => {
    const mapWindow = window as MapsWindow;
    if (mapWindow.google?.maps && mapElement.current) {
      mapInstance.current = new mapWindow.google.maps.Map(mapElement.current, {
        center: { lat: 19.9975, lng: 73.7898 },
        zoom: 12,
        clickableIcons: false,
        streetViewControl: false,
        fullscreenControl: true,
        mapTypeControl: false,
        styles: [
          { featureType: 'poi', stylers: [{ visibility: 'off' }] },
          { featureType: 'landscape', elementType: 'geometry', stylers: [{ color: '#edf4ec' }] },
          { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#d9ebe4' }] },
          { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#ffffff' }] },
        ],
      });
      setMapReady(true);
      return;
    }

    const browserKey = import.meta.env['VITE_LOVABLE_CONNECTOR_GOOGLE_MAPS_BROWSER_KEY'];
    const trackingId = import.meta.env['VITE_LOVABLE_CONNECTOR_GOOGLE_MAPS_TRACKING_ID'];
    if (!browserKey) {
      setMapError('Map preview needs Google Maps to be connected.');
      return;
    }

    let active = true;
    mapWindow.gm_authFailure = () => {
      if (active) setMapError('This preview address cannot load the map. Your turf list is still available.');
    };
    mapWindow.initTurfBookMap = () => {
      if (!active || !mapElement.current || !mapWindow.google?.maps) return;
      mapInstance.current = new mapWindow.google.maps.Map(mapElement.current, {
        center: { lat: 19.9975, lng: 73.7898 },
        zoom: 12,
        clickableIcons: false,
        streetViewControl: false,
        fullscreenControl: true,
        mapTypeControl: false,
        styles: [
          { featureType: 'poi', stylers: [{ visibility: 'off' }] },
          { featureType: 'landscape', elementType: 'geometry', stylers: [{ color: '#edf4ec' }] },
          { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#d9ebe4' }] },
          { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#ffffff' }] },
        ],
      });
      setMapError('');
      setMapReady(true);
    };

    const script = document.createElement('script');
    const callback = 'initTurfBookMap';
    const channel = trackingId ? `&channel=${encodeURIComponent(trackingId)}` : '';
    script.async = true;
    script.dataset['turfbookMaps'] = 'true';
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(browserKey)}&loading=async&callback=${callback}&language=en&region=IN${channel}`;
    script.onerror = () => {
      if (active) setMapError('The map could not load here. Your turf list is still available.');
    };
    document.head.append(script);

    return () => {
      active = false;
      delete mapWindow.initTurfBookMap;
      delete mapWindow.gm_authFailure;
      script.remove();
    };
  }, []);

  useEffect(() => {
    const mapWindow = window as MapsWindow;
    const map = mapInstance.current;
    const Maps = mapWindow.google?.maps;
    if (!mapReady || !map || !Maps) return;

    listeners.current.forEach((listener) => listener.remove());
    listeners.current = [];
    markers.current.forEach((marker) => {
      Maps.event.clearInstanceListeners(marker);
      marker.setMap(null);
    });
    markers.current = [];

    callbacks.current.turfs.forEach((turf) => {
      if (turf.latitude === null || turf.longitude === null) return;
      const marker = new Maps.Marker({
        map,
        position: { lat: turf.latitude, lng: turf.longitude },
        title: turf.name,
        label: {
          text: `₹${Math.round(turf.hourly_price).toLocaleString('en-IN')}`,
          color: '#174d32',
          fontWeight: '700',
          fontSize: '12px',
        },
      });
      markers.current.push(marker);
      listeners.current.push(marker.addListener('click', () => callbacks.current.onSelectTurf(turf.id)));
    });

    return () => {
      listeners.current.forEach((listener) => listener.remove());
      markers.current.forEach((marker) => {
        Maps.event.clearInstanceListeners(marker);
        marker.setMap(null);
      });
      listeners.current = [];
      markers.current = [];
    };
  }, [mapReady, turfs]);

  useEffect(() => {
    if (!activeTurfId || !mapInstance.current) return;
    const turf = turfs.find((item) => item.id === activeTurfId);
    if (!turf || turf.latitude === null || turf.longitude === null) return;
    mapInstance.current.panTo({ lat: turf.latitude, lng: turf.longitude });
    mapInstance.current.setZoom(14);
  }, [activeTurfId, turfs]);

  return (
    <div className="relative h-[330px] overflow-hidden rounded-3xl border border-border bg-muted md:h-[500px]">
      <div ref={mapElement} className="absolute inset-0" aria-label="Google map of Nashik turf venues" />
      {mapError && (
        <div className="absolute inset-0 grid place-items-center bg-secondary/95 p-6 text-center">
          <div className="max-w-xs rounded-2xl border border-border bg-card p-6 shadow-sm">
            <div className="mx-auto mb-4 grid size-12 place-items-center rounded-full bg-primary/10 text-primary">
              <MapPin aria-hidden="true" className="size-6" />
            </div>
            <h3 className="font-display text-lg font-semibold">Map unavailable here</h3>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">{mapError}</p>
            <button
              type="button"
              onClick={() => {
                setMapError('');
                setMapReady(false);
                const script = document.querySelector<HTMLScriptElement>('script[data-turfbook-maps="true"]');
                script?.remove();
                const browserKey = import.meta.env['VITE_LOVABLE_CONNECTOR_GOOGLE_MAPS_BROWSER_KEY'];
                const trackingId = import.meta.env['VITE_LOVABLE_CONNECTOR_GOOGLE_MAPS_TRACKING_ID'];
                if (!browserKey) {
                  setMapError('Map preview needs Google Maps to be connected.');
                  return;
                }
                const mapWindow = window as MapsWindow;
                const retry = document.createElement('script');
                retry.async = true;
                retry.dataset['turfbookMaps'] = 'true';
                retry.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(browserKey)}&loading=async&callback=initTurfBookMap&language=en&region=IN${trackingId ? `&channel=${encodeURIComponent(trackingId)}` : ''}`;
                retry.onerror = () => setMapError('The map could not load here. Your turf list is still available.');
                if (!mapWindow.initTurfBookMap) {
                  mapWindow.initTurfBookMap = () => {
                    if (!mapElement.current || !mapWindow.google?.maps) return;
                    mapInstance.current = new mapWindow.google.maps.Map(mapElement.current, {
                      center: { lat: 19.9975, lng: 73.7898 },
                      zoom: 12,
                      clickableIcons: false,
                      streetViewControl: false,
                      fullscreenControl: true,
                      mapTypeControl: false,
                      styles: [
                        { featureType: 'poi', stylers: [{ visibility: 'off' }] },
                        { featureType: 'landscape', elementType: 'geometry', stylers: [{ color: '#edf4ec' }] },
                        { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#d9ebe4' }] },
                        { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#ffffff' }] },
                      ],
                    });
                    setMapError('');
                    setMapReady(true);
                  };
                }
                retry.dataset['turfbookMaps'] = 'true';
                document.head.append(retry);
              }}
              className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-primary"
            >
              <RotateCw aria-hidden="true" className="size-4" />
              Try map again
            </button>
          </div>
        </div>
      )}
      {!mapReady && !mapError && (
        <div className="absolute inset-0 grid place-items-center bg-secondary/90 text-sm text-muted-foreground">
          Loading Nashik map…
        </div>
      )}
      <div className="absolute bottom-4 left-4 rounded-full border border-border bg-card/95 px-3 py-1.5 text-xs font-medium text-foreground shadow-sm">
        Nashik · Maharashtra
      </div>
    </div>
  );
}