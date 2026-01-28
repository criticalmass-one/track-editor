import { generateGpx, type GpxPoint } from '../services/gpx';

export class GpxExporter {
  download(points: GpxPoint[], filename: string = 'track.gpx'): void {
    if (points.length === 0) return;

    const gpxString = generateGpx(points, filename.replace(/\.gpx$/i, ''));
    const blob = new Blob([gpxString], { type: 'application/gpx+xml' });
    const url = URL.createObjectURL(blob);

    const a = document.createElement('a');
    a.href = url;
    a.download = filename.endsWith('.gpx') ? filename : `${filename}.gpx`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  getGpxString(points: GpxPoint[], name: string = 'Track'): string {
    return generateGpx(points, name);
  }
}
