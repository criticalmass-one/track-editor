export interface GpxPoint {
  lat: number;
  lon: number;
  ele?: number;
  time?: string;
}

export function parseGpx(xmlString: string): GpxPoint[] {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlString, 'application/xml');

  const parseError = doc.querySelector('parsererror');
  if (parseError) {
    throw new Error('Ungültige GPX-Datei: XML konnte nicht geparst werden.');
  }

  const points: GpxPoint[] = [];

  // Parse track points
  const trkpts = doc.querySelectorAll('trkpt');
  trkpts.forEach((trkpt) => {
    const lat = parseFloat(trkpt.getAttribute('lat') || '');
    const lon = parseFloat(trkpt.getAttribute('lon') || '');

    if (isNaN(lat) || isNaN(lon)) return;

    const point: GpxPoint = { lat, lon };

    const ele = trkpt.querySelector('ele');
    if (ele?.textContent) {
      point.ele = parseFloat(ele.textContent);
    }

    const time = trkpt.querySelector('time');
    if (time?.textContent) {
      point.time = time.textContent;
    }

    points.push(point);
  });

  // If no track points, try route points
  if (points.length === 0) {
    const rtepts = doc.querySelectorAll('rtept');
    rtepts.forEach((rtept) => {
      const lat = parseFloat(rtept.getAttribute('lat') || '');
      const lon = parseFloat(rtept.getAttribute('lon') || '');

      if (isNaN(lat) || isNaN(lon)) return;

      const point: GpxPoint = { lat, lon };

      const ele = rtept.querySelector('ele');
      if (ele?.textContent) {
        point.ele = parseFloat(ele.textContent);
      }

      points.push(point);
    });
  }

  // If still nothing, try waypoints
  if (points.length === 0) {
    const wpts = doc.querySelectorAll('wpt');
    wpts.forEach((wpt) => {
      const lat = parseFloat(wpt.getAttribute('lat') || '');
      const lon = parseFloat(wpt.getAttribute('lon') || '');

      if (isNaN(lat) || isNaN(lon)) return;

      const point: GpxPoint = { lat, lon };
      points.push(point);
    });
  }

  return points;
}

export function generateGpx(points: GpxPoint[], name: string = 'Track'): string {
  const now = new Date().toISOString();

  let gpx = `<?xml version="1.0" encoding="UTF-8"?>
<gpx xmlns="http://www.topografix.com/GPX/1/1"
     xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
     xsi:schemaLocation="http://www.topografix.com/GPX/1/1 http://www.topografix.com/GPX/1/1/gpx.xsd"
     version="1.1"
     creator="criticalmass.in Track Editor">
  <metadata>
    <name>${escapeXml(name)}</name>
    <time>${now}</time>
  </metadata>
  <trk>
    <name>${escapeXml(name)}</name>
    <trkseg>
`;

  for (const point of points) {
    gpx += `      <trkpt lat="${point.lat.toFixed(7)}" lon="${point.lon.toFixed(7)}">`;

    if (point.ele !== undefined) {
      gpx += `<ele>${point.ele.toFixed(1)}</ele>`;
    }

    if (point.time) {
      gpx += `<time>${point.time}</time>`;
    }

    gpx += `</trkpt>\n`;
  }

  gpx += `    </trkseg>
  </trk>
</gpx>`;

  return gpx;
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}
