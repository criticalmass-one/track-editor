import * as L from 'leaflet';

declare module 'leaflet' {
  namespace Routing {
    interface RoutingResultEvent {
      routes: RoutingResult[];
    }

    interface RoutingResult {
      coordinates: L.LatLng[];
      summary: {
        totalDistance: number;
        totalTime: number;
      };
      instructions: unknown[];
      waypoints: L.LatLng[];
    }

    interface ControlOptions {
      waypoints?: L.LatLng[];
      router?: Router;
      routeWhileDragging?: boolean;
      addWaypoints?: boolean;
      fitSelectedRoutes?: boolean;
      show?: boolean;
      lineOptions?: {
        styles?: L.PathOptions[];
        extendToWaypoints?: boolean;
        missingRouteTolerance?: number;
      };
      createMarker?: (
        waypointIndex: number,
        waypoint: L.LatLng,
        numberOfWaypoints: number
      ) => L.Marker | null;
    }

    interface Router {}

    interface Control extends L.Control {
      setWaypoints(waypoints: L.LatLng[]): this;
      getWaypoints(): L.LatLng[];
      on(event: string, handler: (e: RoutingResultEvent) => void): this;
    }

    function control(options: ControlOptions): Control;

    interface OsrmV1Options {
      serviceUrl?: string;
      profile?: string;
    }

    function osrmv1(options?: OsrmV1Options): Router;
  }
}
