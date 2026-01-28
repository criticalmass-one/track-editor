import L from 'leaflet';
import 'leaflet-routing-machine';
import type { GpxPoint } from '../services/gpx';

export interface MapEvents {
  onWaypointsChanged: (waypoints: L.LatLng[]) => void;
  onRouteCalculated: (points: GpxPoint[]) => void;
  onStatusMessage: (message: string) => void;
}

export class MapComponent {
  private map: L.Map;
  private routingControl: L.Routing.Control | null = null;
  private waypoints: L.LatLng[] = [];
  private waypointMarkers: L.Marker[] = [];
  private gpxDisplayLayer: L.Polyline | null = null;
  private events: MapEvents;
  private routePoints: GpxPoint[] = [];

  constructor(containerId: string, events: MapEvents) {
    this.events = events;

    this.map = L.map(containerId, {
      center: [51.1657, 10.4515], // Germany center
      zoom: 6,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      maxZoom: 19,
    }).addTo(this.map);

    this.map.on('click', (e: L.LeafletMouseEvent) => {
      this.addWaypoint(e.latlng);
    });
  }

  addWaypoint(latlng: L.LatLng): void {
    this.waypoints.push(latlng);
    this.addWaypointMarker(latlng, this.waypoints.length - 1);
    this.updateRoute();
    this.events.onWaypointsChanged(this.waypoints);
  }

  private addWaypointMarker(latlng: L.LatLng, index: number): void {
    let className = 'waypoint-marker';
    if (index === 0) className += ' waypoint-marker-start';
    else if (index === this.waypoints.length - 1 && this.waypoints.length > 1) {
      className += ' waypoint-marker-end';
    }

    const marker = L.marker(latlng, {
      draggable: true,
      icon: L.divIcon({
        className,
        iconSize: [14, 14],
        iconAnchor: [7, 7],
      }),
    });

    marker.on('dragend', () => {
      const pos = marker.getLatLng();
      this.waypoints[index] = pos;
      this.updateRoute();
      this.events.onWaypointsChanged(this.waypoints);
    });

    marker.on('contextmenu', (e: L.LeafletMouseEvent) => {
      L.DomEvent.stopPropagation(e);
      this.removeWaypoint(index);
    });

    marker.addTo(this.map);
    this.waypointMarkers.push(marker);
  }

  removeWaypoint(index: number): void {
    if (index < 0 || index >= this.waypoints.length) return;

    this.waypoints.splice(index, 1);
    this.rebuildMarkers();
    this.updateRoute();
    this.events.onWaypointsChanged(this.waypoints);
    this.events.onStatusMessage(
      `Wegpunkt entfernt. ${this.waypoints.length} Wegpunkte verbleibend.`
    );
  }

  private rebuildMarkers(): void {
    for (const marker of this.waypointMarkers) {
      marker.remove();
    }
    this.waypointMarkers = [];

    this.waypoints.forEach((latlng, index) => {
      this.addWaypointMarker(latlng, index);
    });
  }

  private updateRoute(): void {
    if (this.gpxDisplayLayer) {
      this.gpxDisplayLayer.remove();
      this.gpxDisplayLayer = null;
    }

    if (this.waypoints.length < 2) {
      if (this.routingControl) {
        this.map.removeControl(this.routingControl);
        this.routingControl = null;
      }
      this.routePoints = [];
      this.events.onRouteCalculated([]);
      return;
    }

    if (this.routingControl) {
      this.routingControl.setWaypoints(
        this.waypoints.map((wp) => L.latLng(wp.lat, wp.lng))
      );
    } else {
      this.routingControl = L.Routing.control({
        waypoints: this.waypoints.map((wp) => L.latLng(wp.lat, wp.lng)),
        router: L.Routing.osrmv1({
          serviceUrl: 'https://router.project-osrm.org/route/v1',
          profile: 'bike',
        }),
        routeWhileDragging: false,
        addWaypoints: false,
        fitSelectedRoutes: false,
        show: false,
        lineOptions: {
          styles: [{ color: '#e94560', weight: 4, opacity: 0.8 }],
          extendToWaypoints: true,
          missingRouteTolerance: 0,
        },
        createMarker: () => {
          return null as unknown as L.Marker;
        },
      }).addTo(this.map);

      this.routingControl.on('routesfound', (e: L.Routing.RoutingResultEvent) => {
        const route = e.routes[0];
        if (route) {
          this.routePoints = route.coordinates.map(
            (coord: L.LatLng): GpxPoint => ({
              lat: coord.lat,
              lon: coord.lng,
            })
          );
          this.events.onRouteCalculated(this.routePoints);
          const distKm = (route.summary.totalDistance / 1000).toFixed(1);
          this.events.onStatusMessage(
            `Route berechnet: ${distKm} km, ${this.routePoints.length} Punkte`
          );
        }
      });

      this.routingControl.on('routingerror', () => {
        this.events.onStatusMessage('Routing-Fehler: Route konnte nicht berechnet werden.');
      });
    }
  }

  displayGpxTrack(points: GpxPoint[]): void {
    if (this.gpxDisplayLayer) {
      this.gpxDisplayLayer.remove();
    }

    if (points.length === 0) return;

    const latlngs = points.map((p) => L.latLng(p.lat, p.lon));

    this.gpxDisplayLayer = L.polyline(latlngs, {
      color: '#3498db',
      weight: 3,
      opacity: 0.7,
      dashArray: '8, 6',
    }).addTo(this.map);

    const bounds = L.latLngBounds(latlngs);
    this.map.fitBounds(bounds, { padding: [40, 40] });
  }

  setWaypointsFromGpx(points: GpxPoint[]): void {
    this.clear();

    // Reduce points to reasonable waypoint count for routing
    const waypoints = this.reduceToWaypoints(points, 20);

    for (const wp of waypoints) {
      this.waypoints.push(L.latLng(wp.lat, wp.lon));
    }

    this.rebuildMarkers();

    if (this.waypoints.length >= 2) {
      this.updateRoute();
    }

    this.events.onWaypointsChanged(this.waypoints);

    if (this.waypoints.length > 0) {
      const bounds = L.latLngBounds(this.waypoints);
      this.map.fitBounds(bounds, { padding: [40, 40] });
    }
  }

  private reduceToWaypoints(points: GpxPoint[], maxWaypoints: number): GpxPoint[] {
    if (points.length <= maxWaypoints) return points;

    const result: GpxPoint[] = [points[0]];
    const step = (points.length - 1) / (maxWaypoints - 1);

    for (let i = 1; i < maxWaypoints - 1; i++) {
      result.push(points[Math.round(i * step)]);
    }

    result.push(points[points.length - 1]);
    return result;
  }

  getWaypoints(): L.LatLng[] {
    return [...this.waypoints];
  }

  getRoutePoints(): GpxPoint[] {
    return [...this.routePoints];
  }

  clear(): void {
    for (const marker of this.waypointMarkers) {
      marker.remove();
    }
    this.waypointMarkers = [];
    this.waypoints = [];
    this.routePoints = [];

    if (this.routingControl) {
      this.map.removeControl(this.routingControl);
      this.routingControl = null;
    }

    if (this.gpxDisplayLayer) {
      this.gpxDisplayLayer.remove();
      this.gpxDisplayLayer = null;
    }
  }

  removeLastWaypoint(): void {
    if (this.waypoints.length === 0) return;
    this.removeWaypoint(this.waypoints.length - 1);
  }
}
