import { parseGpx, type GpxPoint } from '../services/gpx';

export interface GpxUploaderEvents {
  onGpxLoaded: (points: GpxPoint[], filename: string) => void;
  onError: (message: string) => void;
}

export class GpxUploader {
  private fileInput: HTMLInputElement;
  private events: GpxUploaderEvents;

  constructor(fileInputId: string, events: GpxUploaderEvents) {
    this.events = events;
    this.fileInput = document.getElementById(fileInputId) as HTMLInputElement;

    if (!this.fileInput) {
      throw new Error(`File input element #${fileInputId} not found`);
    }

    this.fileInput.addEventListener('change', () => this.handleFileSelect());
  }

  private handleFileSelect(): void {
    const file = this.fileInput.files?.[0];
    if (!file) return;

    if (!file.name.toLowerCase().endsWith('.gpx')) {
      this.events.onError('Bitte eine .gpx Datei auswählen.');
      return;
    }

    const reader = new FileReader();

    reader.onload = (e) => {
      const content = e.target?.result as string;
      if (!content) {
        this.events.onError('Datei konnte nicht gelesen werden.');
        return;
      }

      try {
        const points = parseGpx(content);
        if (points.length === 0) {
          this.events.onError('Keine Trackpunkte in der GPX-Datei gefunden.');
          return;
        }
        this.events.onGpxLoaded(points, file.name);
      } catch (err) {
        this.events.onError(
          `Fehler beim Parsen der GPX-Datei: ${err instanceof Error ? err.message : 'Unbekannter Fehler'}`
        );
      }
    };

    reader.onerror = () => {
      this.events.onError('Fehler beim Lesen der Datei.');
    };

    reader.readAsText(file);

    // Reset so same file can be re-selected
    this.fileInput.value = '';
  }
}
