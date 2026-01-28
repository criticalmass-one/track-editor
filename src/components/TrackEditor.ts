import type { GpxPoint } from '../services/gpx';
import { OAuthClient } from '../services/oauth';
import { ApiService } from '../services/api';
import { MapComponent } from './Map';
import { GpxUploader } from './GpxUploader';
import { GpxExporter } from './GpxExporter';

export class TrackEditor {
  private map: MapComponent;
  private gpxExporter: GpxExporter;
  private oauthClient: OAuthClient;
  private apiService: ApiService;
  private currentRoutePoints: GpxPoint[] = [];
  private loadedGpxPoints: GpxPoint[] = [];
  private loadedFilename: string = 'track.gpx';

  // UI elements
  private btnExport: HTMLButtonElement;
  private btnClear: HTMLButtonElement;
  private btnUndo: HTMLButtonElement;
  private btnUploadApi: HTMLButtonElement;
  private btnLogin: HTMLButtonElement;
  private btnLogout: HTMLButtonElement;
  private authStatus: HTMLElement;
  private rideIdInput: HTMLInputElement;
  private statusBar: HTMLElement;

  constructor() {
    // Get UI elements
    this.btnExport = document.getElementById('btn-export') as HTMLButtonElement;
    this.btnClear = document.getElementById('btn-clear') as HTMLButtonElement;
    this.btnUndo = document.getElementById('btn-undo') as HTMLButtonElement;
    this.btnUploadApi = document.getElementById('btn-upload-api') as HTMLButtonElement;
    this.btnLogin = document.getElementById('btn-login') as HTMLButtonElement;
    this.btnLogout = document.getElementById('btn-logout') as HTMLButtonElement;
    this.authStatus = document.getElementById('auth-status') as HTMLElement;
    this.rideIdInput = document.getElementById('ride-id') as HTMLInputElement;
    this.statusBar = document.getElementById('status-bar') as HTMLElement;

    // Resolve API base URL
    const apiBaseUrl = this.resolveApiBaseUrl();

    // Initialize OAuth client
    this.oauthClient = new OAuthClient({
      authorizationUrl: `${apiBaseUrl}/oauth/authorize`,
      tokenUrl: `${apiBaseUrl}/oauth/token`,
      clientId: 'track-editor',
      redirectUri: `${window.location.origin}/callback.html`,
      scope: 'track:write track:read',
    });

    // Initialize API service
    this.apiService = new ApiService(apiBaseUrl, this.oauthClient);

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
    this.btnLogin.addEventListener('click', () => this.login());
    this.btnLogout.addEventListener('click', () => this.logout());

    // Enable API upload button when ride is set
    this.rideIdInput.addEventListener('input', () => this.updateApiButtonState());

    // Update auth UI
    this.updateAuthUI();
  }

  private login(): void {
    this.oauthClient.startLogin();
  }

  private logout(): void {
    this.oauthClient.logout();
    this.updateAuthUI();
    this.setStatus('Abgemeldet.');
  }

  private updateAuthUI(): void {
    const authenticated = this.oauthClient.isAuthenticated();

    this.btnLogin.style.display = authenticated ? 'none' : '';
    this.btnLogout.style.display = authenticated ? '' : 'none';
    this.authStatus.textContent = authenticated ? 'Angemeldet' : '';
    this.authStatus.className = `auth-status ${authenticated ? 'auth-ok' : ''}`;

    this.updateApiButtonState();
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
    const rideId = this.rideIdInput.value.trim();
    const points = this.getExportPoints();

    if (!rideId || points.length === 0 || !this.oauthClient.isAuthenticated()) return;

    this.btnUploadApi.disabled = true;
    this.setStatus('Sende Track an API...');

    try {
      const gpxContent = this.gpxExporter.getGpxString(points, this.loadedFilename);
      const result = await this.apiService.uploadTrack(rideId, gpxContent);
      this.setStatus(`Track erfolgreich hochgeladen: ${result.message || 'OK'}`);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unbekannter Fehler';
      this.setStatus(`API-Fehler: ${message}`);

      // If auth error, update UI
      if (!this.oauthClient.isAuthenticated()) {
        this.updateAuthUI();
      }
    } finally {
      this.updateApiButtonState();
    }
  }

  private resolveApiBaseUrl(): string {
    const params = new URLSearchParams(window.location.search);
    return params.get('api') || 'https://criticalmass.in';
  }

  private getExportPoints(): GpxPoint[] {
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
    const authenticated = this.oauthClient.isAuthenticated();
    const hasRideId = this.rideIdInput.value.trim().length > 0;
    const hasPoints = this.getExportPoints().length > 0;
    this.btnUploadApi.disabled = !(authenticated && hasRideId && hasPoints);
  }

  private setStatus(message: string): void {
    this.statusBar.textContent = message;
  }
}
