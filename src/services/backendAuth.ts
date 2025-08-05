interface AuthResponse {
  accessToken: string
  refreshToken: string
  deviceShare: string
  user: {
    id: string
    email: string
    name: string
    provider: string
  }
}

interface RefreshResponse {
  accessToken: string
  refreshToken?: string
}

interface SignerResponse {
  privateKey: string
  address: string
}

class BackendAuthService {
  private baseUrl: string = 'http://localhost:3001' // Backend service URL
  private accessToken: string | null = null
  private refreshToken: string | null = null
  private deviceShare: string | null = null

  constructor() {
    this.loadTokensFromStorage()
  }

  // Load stored tokens
  private loadTokensFromStorage() {
    try {
      const stored = localStorage.getItem('nero-auth-tokens')
      if (stored) {
        const tokens = JSON.parse(stored)
        this.accessToken = tokens.accessToken
        this.refreshToken = tokens.refreshToken
        this.deviceShare = tokens.deviceShare
      }
    } catch (error) {
      console.warn('Failed to load tokens from storage:', error)
    }
  }

  // Save tokens to storage
  private saveTokensToStorage() {
    try {
      localStorage.setItem('nero-auth-tokens', JSON.stringify({
        accessToken: this.accessToken,
        refreshToken: this.refreshToken,
        deviceShare: this.deviceShare
      }))
    } catch (error) {
      console.warn('Failed to save tokens to storage:', error)
    }
  }

  // Clear stored tokens
  private clearTokensFromStorage() {
    this.accessToken = null
    this.refreshToken = null
    this.deviceShare = null
    localStorage.removeItem('nero-auth-tokens')
  }

  // Initiate OAuth flow
  initiateOAuth(provider: 'google' | 'facebook'): string {
    const params = new URLSearchParams({
      provider,
      redirect_uri: window.location.origin
    })
    return `${this.baseUrl}/auth/oauth?${params.toString()}`
  }

  // Complete OAuth flow with authorization code
  async completeOAuth(code: string, provider: string): Promise<AuthResponse> {
    const response = await fetch(`${this.baseUrl}/auth/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ code, provider })
    })

    if (!response.ok) {
      throw new Error(`OAuth completion failed: ${response.statusText}`)
    }

    const authData: AuthResponse = await response.json()
    
    // Store tokens
    this.accessToken = authData.accessToken
    this.refreshToken = authData.refreshToken
    this.deviceShare = authData.deviceShare
    this.saveTokensToStorage()

    return authData
  }

  // Refresh access token
  async refreshAccessToken(): Promise<boolean> {
    if (!this.refreshToken) {
      return false
    }

    try {
      const response = await fetch(`${this.baseUrl}/auth/refresh`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ refreshToken: this.refreshToken })
      })

      if (!response.ok) {
        throw new Error('Token refresh failed')
      }

      const refreshData: RefreshResponse = await response.json()
      this.accessToken = refreshData.accessToken
      if (refreshData.refreshToken) {
        this.refreshToken = refreshData.refreshToken
      }
      this.saveTokensToStorage()

      return true
    } catch (error) {
      console.error('Token refresh failed:', error)
      this.clearTokensFromStorage()
      return false
    }
  }

  // Get signer from backend service
  async getSigner(): Promise<SignerResponse> {
    if (!this.accessToken || !this.deviceShare) {
      throw new Error('Not authenticated')
    }

    try {
      const response = await fetch(`${this.baseUrl}/auth/signer`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${this.accessToken}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ deviceShare: this.deviceShare })
      })

      if (response.status === 401) {
        // Try to refresh token
        const refreshed = await this.refreshAccessToken()
        if (refreshed) {
          // Retry with new token
          return this.getSigner()
        }
        throw new Error('Authentication failed')
      }

      if (!response.ok) {
        throw new Error(`Signer request failed: ${response.statusText}`)
      }

      return await response.json()
    } catch (error) {
      console.error('Failed to get signer:', error)
      throw error
    }
  }

  // Check if user is authenticated
  isAuthenticated(): boolean {
    return !!(this.accessToken && this.deviceShare)
  }

  // Logout
  logout() {
    this.clearTokensFromStorage()
  }

  // Get stored user info
  getUserInfo() {
    try {
      const stored = localStorage.getItem('nero-user-info')
      return stored ? JSON.parse(stored) : null
    } catch {
      return null
    }
  }

  // Save user info
  saveUserInfo(user: any) {
    localStorage.setItem('nero-user-info', JSON.stringify(user))
  }
}

export const backendAuthService = new BackendAuthService()
export default backendAuthService 