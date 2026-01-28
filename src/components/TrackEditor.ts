import type { GpxPoint } from '../services/gpx';
import { uploadTrackToApi } from '../services/api';
import { MapComponent } from './Map';
import { GpxUploader } from './GpxUploader';
import { GpxExporter } from './GpxExporter';

export class TrackEditor {
  private map: MapComponent;
  private gpxExporter: GpxExporter;
  private currentRoutePoints: GpxPoint[] = [];
  private loadedGpxPoints: GpxPoint[] = [];
  private loadedFilename: string = 'track.gpx';

  // UI elements
  private btnExport: HTMLButtonElement;
  private btnClear: HTMLButtonElement;
  private btnUndo: HTMLButtonElement;
  private btnUploadApi: HTMLButtonElement;
  private apiTokenInput: HTMLInputElement;
  private rideIdInput: HTMLInputElement;
  private statusBar: HTMLElement;

  constructor() {
    // Get UI elements
    this.btnExport = document.getElementById('btn-export') as HTMLButtonElement;
    this.btnClear = document.getElementById('btn-clear') as HTMLButtonElement;
    this.btnUndo = document.getElementById('btn-undo') as HTMLButtonElement;
    this.btnUploadApi = document.getElementById('btn-upload-api') as HTMLButtonElement;
    this.apiTokenInput = document.getElementById('api-token') as HTMLInputElement;
    this.rideIdInput = document.getElementById('ride-id') as HTMLInputElement;
    this.statusBar = document.getElementById('status-bar') as HTMLElement;

    // Initialize map
    this.map = new MapComponent('map', {
      onWaypointsChanged: (waypoints) => this.onWaypointsChanged(waypoints),
      onRouteCalculated: (points) => this.onRouteCalculated(points),
      onStatusMessage: (msg) => this.setStatus(msg),
    });

    // Initialize GPX uploader
    new GpxUploader('gpx-file-input', {
      onGpxLoaded: (points, filename) => this.onGpxLoaded(points, filename),
      onError: (msg) => this.setStatus(`Fehler: ${msg}`),
    });

    // Initialize GPX exporter
    this.gpxExporter = new GpxExporter();

    // Bind button events
    this.btnExport.addEventListener('click', () => this.exportGpx());
    this.btnClear.addEventListener('click', () => this.clearRoute());
    this.btnUndo.addEventListener('click', () => this.undo());
    this.btnUploadApi.addEventListener('click', () => this.uploadToApi());

    // Enable API upload button when token and ride are set
    this.apiTokenInput.addEventListener('input', () => this.updateApiButtonState());
    this.rideIdInput.addEventListener('input', () => this.updateApiButtonState());

    // Load saved API token if available
    const savedToken = localStorage.getItem('track-editor-api-token');
    if (savedToken) {
      this.apiTokenInput.value = savedToken;
    }

    // Save token on change
    this.apiTokenInput.addEventListener('change', () => {
      localStorage.setItem('track-editor-api-token', this.apiTokenInput.value);
    });
  }

  private onGpxLoaded(points: GpxPoint[], filename: string): void {
    this.loadedGpxPoints = points;
    this.loadedFilename = filename;

    // Display original track as dashed line
    this.map.displayGpxTrack(points);

    // Convert to waypoints for routing
    this.map.setWaypointsFromGpx(points);

    this.setStatus(
      `GPX geladen: ${filename} (${points.length} Punkte). Wegpunkte werden über OSRM geroutet.`
    );
  }

  private onWaypointsChanged(waypoints: L.LatLng[]): void {
    this.btnUndo.disabled = waypoints.length === 0;
    this.updateExportState();
  }

  private onRouteCalculated(points: GpxPoint[]): void {
    this.currentRoutePoints = points;
    this.updateExportState();
    this.updateApiButtonState();
  }

  private exportGpx(): void {
    const points = this.getExportPoints();
    if (points.length === 0) return;

    this.gpxExporter.download(points, this.loadedFilename);
    this.setStatus(`GPX-Datei heruntergeladen: ${this.loadedFilename}`);
  }

  private clearRoute(): void {
    this.map.clear();
    this.currentRoutePoints = [];
    this.loadedGpxPoints = [];
    this.loadedFilename = 'track.gpx';
    this.btnExport.disabled = true;
    this.btnUndo.disabled = true;
    this.updateApiButtonState();
    this.setStatus('Route geleert. Klicke auf die Karte, um neue Wegpunkte hinzuzufügen.');
  }

  private undo(): void {
    this.map.removeLastWaypoint();
  }

  private async uploadToApi(): Promise<void> {
    const token = this.apiTokenInput.value.trim();
    const rideId = this.rideIdInput.value.trim();
    const points = this.getExportPoints();

    if (!token || !rideId || points.length === 0) return;

    this.btnUploadApi.disabled = true;
    this.setStatus('Sende Track an API...');

    try {
      const gpxContent = this.gpxExporter.getGpxString(points, this.loadedFilename);
      const apiBaseUrl = this.resolveApiBaseUrl();

      const result = await uploadTrackToApi(
        { baseUrl: apiBaseUrl, token },
        rideId,
        gpxContent
      );

      this.setStatus(`Track erfolgreich hochgeladen: ${result.message || 'OK'}`);
    } catch (err) {
      this.setStatus(
        `API-Fehler: ${err instanceof Error ? err.message : 'Unbekannter Fehler'}`
      );
    } finally {
      this.updateApiButtonState();
    }
  }

  private resolveApiBaseUrl(): string {
    // Default to criticalmass.in, can be overridden via URL param
    const params = new URLSearchParams(window.location.search);
    return params.get('api') || 'https://criticalmass.in';
  }

  private getExportPoints(): GpxPoint[] {
    // Prefer routed points if available, otherwise use loaded GPX points
    if (this.currentRoutePoints.length > 0) {
      return this.currentRoutePoints;
    }
    return this.loadedGpxPoints;
  }

  private updateExportState(): void {
    const hasPoints = this.getExportPoints().length > 0;
    this.btnExport.disabled = !hasPoints;
  }

  private updateApiButtonState(): void {
    const hasToken = this.apiTokenInput.value.trim().length > 0;
    const hasRideId = this.rideIdInput.value.trim().length > 0;
    const hasPoints = this.getExportPoints().length > 0;
    this.btnUploadApi.disabled = !(hasToken && hasRideId && hasPoints);
  }

  private setStatus(message: string): void {
    this.statusBar.textContent = message;
  }
}
