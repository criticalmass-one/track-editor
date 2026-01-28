export interface OAuthConfig {
  authorizationUrl: string;
  tokenUrl: string;
  clientId: string;
  redirectUri: string;
  scope: string;
}

export interface OAuthTokens {
  accessToken: string;
  refreshToken: string | null;
  expiresAt: number;
}

const STORAGE_KEY = 'track-editor-oauth-tokens';
const VERIFIER_KEY = 'track-editor-oauth-verifier';

export class OAuthClient {
  private config: OAuthConfig;
  private tokens: OAuthTokens | null = null;

  constructor(config: OAuthConfig) {
    this.config = config;
    this.tokens = this.loadTokens();
  }

  isAuthenticated(): boolean {
    if (!this.tokens) return false;
    if (Date.now() >= this.tokens.expiresAt) {
      if (this.tokens.refreshToken) return true; // Can still refresh
      this.clearTokens();
      return false;
    }
    return true;
  }

  getAccessToken(): string | null {
    return this.tokens?.accessToken ?? null;
  }

  async startLogin(): Promise<void> {
    const verifier = this.generateCodeVerifier();
    const challenge = await this.generateCodeChallenge(verifier);

    sessionStorage.setItem(VERIFIER_KEY, verifier);

    const params = new URLSearchParams({
      response_type: 'code',
      client_id: this.config.clientId,
      redirect_uri: this.config.redirectUri,
      scope: this.config.scope,
      code_challenge: challenge,
      code_challenge_method: 'S256',
    });

    window.location.href = `${this.config.authorizationUrl}?${params.toString()}`;
  }

  async handleCallback(code: string): Promise<void> {
    const verifier = sessionStorage.getItem(VERIFIER_KEY);
    if (!verifier) {
      throw new Error('No code verifier found. Please start login again.');
    }
    sessionStorage.removeItem(VERIFIER_KEY);

    const body = new URLSearchParams({
      grant_type: 'authorization_code',
      client_id: this.config.clientId,
      redirect_uri: this.config.redirectUri,
      code_verifier: verifier,
      code,
    });

    const response = await fetch(this.config.tokenUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Token exchange failed: ${errorText}`);
    }

    const data = await response.json();
    this.tokens = {
      accessToken: data.access_token,
      refreshToken: data.refresh_token ?? null,
      expiresAt: Date.now() + data.expires_in * 1000,
    };

    this.saveTokens();
  }

  async refreshAccessToken(): Promise<boolean> {
    if (!this.tokens?.refreshToken) return false;

    const body = new URLSearchParams({
      grant_type: 'refresh_token',
      client_id: this.config.clientId,
      refresh_token: this.tokens.refreshToken,
    });

    try {
      const response = await fetch(this.config.tokenUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: body.toString(),
      });

      if (!response.ok) {
        this.clearTokens();
        return false;
      }

      const data = await response.json();
      this.tokens = {
        accessToken: data.access_token,
        refreshToken: data.refresh_token ?? this.tokens.refreshToken,
        expiresAt: Date.now() + data.expires_in * 1000,
      };

      this.saveTokens();
      return true;
    } catch {
      this.clearTokens();
      return false;
    }
  }

  async getValidAccessToken(): Promise<string | null> {
    if (!this.tokens) return null;

    if (Date.now() >= this.tokens.expiresAt) {
      const refreshed = await this.refreshAccessToken();
      if (!refreshed) return null;
    }

    return this.tokens.accessToken;
  }

  logout(): void {
    this.clearTokens();
  }

  private generateCodeVerifier(): string {
    const array = new Uint8Array(32);
    crypto.getRandomValues(array);
    return this.base64UrlEncode(array);
  }

  private async generateCodeChallenge(verifier: string): Promise<string> {
    const encoder = new TextEncoder();
    const data = encoder.encode(verifier);
    const digest = await crypto.subtle.digest('SHA-256', data);
    return this.base64UrlEncode(new Uint8Array(digest));
  }

  private base64UrlEncode(buffer: Uint8Array): string {
    let binary = '';
    for (const byte of buffer) {
      binary += String.fromCharCode(byte);
    }
    return btoa(binary)
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
  }

  private loadTokens(): OAuthTokens | null {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (!stored) return null;
      return JSON.parse(stored) as OAuthTokens;
    } catch {
      return null;
    }
  }

  private saveTokens(): void {
    if (this.tokens) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.tokens));
    }
  }

  private clearTokens(): void {
    this.tokens = null;
    localStorage.removeItem(STORAGE_KEY);
  }
}
