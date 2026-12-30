import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { CommunityReportItem } from '../types/kalinga.ts';

interface LeafletMapProps {
  reports?: CommunityReportItem[];
  selectable?: boolean;
  selectedCoords?: { lat: number; lng: number } | null;
  onSelectCoords?: (coords: { lat: number; lng: number }) => void;
  heightClass?: string;
}

const DEFAULT_CENTER: [number, number] = [14.5995, 120.9842]; // Metro Manila

export const LeafletMap: React.FC<LeafletMapProps> = ({
  reports = [],
  selectable = false,
  selectedCoords = null,
  onSelectCoords,
  heightClass = 'h-80',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersRef = useRef<L.LayerGroup | null>(null);
  const selectionMarkerRef = useRef<L.Circle | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: DEFAULT_CENTER,
      zoom: 11,
      scrollWheelZoom: false,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 16, // Cap zoom to discourage exact household pinpointing
    }).addTo(map);

    const group = L.layerGroup().addTo(map);
    mapRef.current = map;
    markersRef.current = group;

    return () => {
      map.remove();
      mapRef.current = null;
      markersRef.current = null;
      selectionMarkerRef.current = null;
    };
  }, []);

  // Click-to-pick approximate location
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !selectable || !onSelectCoords) return;

    const handleClick = (e: L.LeafletMouseEvent) => {
      const lat = Number(e.latlng.lat.toFixed(3));
      const lng = Number(e.latlng.lng.toFixed(3));
      onSelectCoords({ lat, lng });
    };

    map.on('click', handleClick);
    return () => {
      map.off('click', handleClick);
    };
  }, [selectable, onSelectCoords]);

  // Render selected approximate area circle
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (selectionMarkerRef.current) {
      selectionMarkerRef.current.remove();
      selectionMarkerRef.current = null;
    }

    if (selectedCoords) {
      selectionMarkerRef.current = L.circle([selectedCoords.lat, selectedCoords.lng], {
        radius: 300,
        color: '#2563EB',
        fillColor: '#2563EB',
        fillOpacity: 0.2,
        weight: 2,
      }).addTo(map);
      map.panTo([selectedCoords.lat, selectedCoords.lng]);
    }
  }, [selectedCoords]);

  // Render incident approximate circles
  useEffect(() => {
    const group = markersRef.current;
    if (!group) return;
    group.clearLayers();

    for (const report of reports) {
      if (report.latitude === null || report.longitude === null) continue;
      const color = report.status === 'verified' ? '#173B70' : '#D97706';
      const circle = L.circle([report.latitude, report.longitude], {
        radius: 350,
        color,
        fillColor: color,
        fillOpacity: 0.22,
        weight: 2,
      });

      const popupContainer = document.createElement('div');
      popupContainer.style.fontSize = '12px';
      popupContainer.style.lineHeight = '1.4';
      const titleEl = document.createElement('strong');
      titleEl.textContent = report.title;
      const metaEl = document.createElement('div');
      metaEl.style.color = '#475569';
      metaEl.textContent = `${report.categoryName} · ${report.approximateArea}, ${report.cityMunicipality}`;
      const statusEl = document.createElement('div');
      statusEl.style.marginTop = '4px';
      statusEl.style.textTransform = 'capitalize';
      statusEl.textContent = `Status: ${report.status.replace('_', ' ')} (approx. area)`;
      popupContainer.append(titleEl, metaEl, statusEl);

      circle.bindPopup(popupContainer);
      circle.addTo(group);
    }
  }, [reports]);

  return (
    <div
      ref={containerRef}
      className={`w-full rounded-xl border border-slate-200 bg-slate-100 z-0 ${heightClass}`}
      aria-label="Interactive OpenStreetMap showing approximate community report locations"
    />
  );
};
