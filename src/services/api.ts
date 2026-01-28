export interface ApiConfig {
  baseUrl: string;
  token: string;
}

export interface ApiResponse {
  success: boolean;
  message: string;
  data?: unknown;
}

export async function uploadTrackToApi(
  config: ApiConfig,
  rideId: string,
  gpxContent: string
): Promise<ApiResponse> {
  const url = `${config.baseUrl}/api/track`;

  const body = JSON.stringify({
    rideId: parseInt(rideId, 10),
    gpxContent: gpxContent,
  });

  const response = await fetch(url, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      'X-Api-Token': config.token,
    },
    body,
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`API-Fehler (${response.status}): ${errorText}`);
  }

  return await response.json();
}
