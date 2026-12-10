// Map of farms with free OpenStreetMap tiles (AC-04). Clicking a marker opens the farm profile.
import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import L from 'leaflet';
import { useI18n } from '../../i18n.jsx';

export default function FarmMap({ farms, height = 420, single = false }) {
  const el = useRef(null);
  const map = useRef(null);
  const navigate = useNavigate();
  const { farmName } = useI18n();

  useEffect(() => {
    map.current = L.map(el.current, { scrollWheelZoom: false }).setView([33.22, 35.76], 11);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 18,
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map.current);
    return () => map.current.remove();
  }, []);

  useEffect(() => {
    const layer = L.layerGroup().addTo(map.current);
    const points = farms.filter((f) => f.lat && f.lng);
    points.forEach((f) => {
      const icon = L.divIcon({ className: 'map-pin', html: `<span>🍒</span>`, iconSize: [34, 34], iconAnchor: [17, 30] });
      const m = L.marker([f.lat, f.lng], { icon, title: farmName(f) }).addTo(layer);
      m.bindTooltip(farmName(f), { direction: 'top', offset: [0, -26] });
      if (!single) m.on('click', () => navigate(`/farms/${f.id}`));
    });
    if (points.length === 1) map.current.setView([points[0].lat, points[0].lng], 13);
    else if (points.length > 1) map.current.fitBounds(points.map((f) => [f.lat, f.lng]), { padding: [40, 40] });
    return () => layer.remove();
  }, [farms, farmName, navigate, single]);

  return <div ref={el} className="map" style={{ height }} />;
}
