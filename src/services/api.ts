import type { OAuthClient } from './oauth';

export interface ApiConfig {
  baseUrl: string;
}

export interface ApiResponse {
  success: boolean;
  message: string;
  data?: unknown;
}

export class ApiService {
  private baseUrl: string;
  private oauthClient: OAuthClient;

  constructor(baseUrl: string, oauthClient: OAuthClient) {
    this.baseUrl = baseUrl;
    this.oauthClient = oauthClient;
  }

  async uploadTrack(rideId: string, gpxContent: string): Promise<ApiResponse> {
    const token = await this.oauthClient.getValidAccessToken();

    if (!token) {
      throw new Error('Nicht authentifiziert. Bitte zuerst anmelden.');
    }

    const url = `${this.baseUrl}/api/track`;

    const body = JSON.stringify({
      rideId: parseInt(rideId, 10),
      gpxContent,
    });

    const response = await fetch(url, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
      },
      body,
    });

    if (response.status === 401) {
      // Token might be expired, try refresh
      const refreshed = await this.oauthClient.refreshAccessToken();
      if (refreshed) {
        return this.uploadTrack(rideId, gpxContent);
      }
      throw new Error('Sitzung abgelaufen. Bitte erneut anmelden.');
    }

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`API-Fehler (${response.status}): ${errorText}`);
    }

    return await response.json();
  }
}
