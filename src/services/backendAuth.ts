// Type declarations for OAuth SDKs
declare global {
  interface Window {
    google?: {
      accounts: {
        oauth2: {
          initCodeClient: (config: any) => any
        }
      }
    }
    FB?: {
      init: (config: any) => void
      login: (callback: (response: any) => void, options: any) => void
    }
  }
}

// Device fingerprint for authentication
interface DeviceFingerprint {
  deviceId: string
  userAgent: string
  screen: {
    width: number
    height: number
    colorDepth: number
  }
  timezone: string
  language: string
  platform: string
  cookieEnabled: boolean
}

// Device share structure
interface DeviceShare {
  index: number
  data: string
  threshold: number
  total: number
}

// API Response structures
interface AuthResponse {
  success: boolean
  data: {
    user: {
      id: string
      email: string
      walletAddress: string
      provider: string
    }
    accessToken: string
    refreshToken: string
    wallet: {                     // Always present, contains signer
      walletAddress: string
      deviceShare?: DeviceShare   // Only for new users
      signer: {
        type: "nero-backend"
        endpoint: string
        address: string
        privateKey: string        // 🔥 PRIVATE KEY INCLUDED
        requiresRecoverySetup: boolean
      }
    }
  }
  error?: string
}

interface RefreshResponse {
  success: boolean
  data: {
    accessToken: string
    expiresAt: string
  }
  error?: string
}

interface ReconstructResponse {
  success: boolean
  data: {
    privateKey: string
    walletAddress: string
    expiresAt: string
  }
  error?: string
}

class BackendAuthService {
  private baseUrl: string = import.meta.env.VITE_BACKEND_URL || 'http://localhost:3001'
  private accessToken: string | null = null
  private refreshToken: string | null = null
  private deviceShare: DeviceShare | null = null
  private deviceFingerprint: DeviceFingerprint | null = null
  
  // Cached signer to avoid repeated reconstruct calls
  private cachedSigner: { privateKey: string; address: string; timestamp: number } | null = null
  private readonly SIGNER_CACHE_DURATION = 30 * 60 * 1000 // 30 minutes
  
  // Track device share loading state
  private deviceShareLoaded: boolean = false
  private deviceShareLoadPromise: Promise<void> | null = null

  // OAuth configurations 
  private oauthConfigs = {
    google: {
      clientId: import.meta.env.VITE_GOOGLE_CLIENT_ID || '',
      scope: 'openid profile email',
    },
    facebook: {
      clientId: import.meta.env.VITE_FACEBOOK_CLIENT_ID || '',
      scope: 'email,public_profile',
    }
  }

  constructor() {
    this.loadTokensFromStorage()
    this.validateConfig()
    this.generateDeviceFingerprint()
    this.testBackendConnection()
    
    // Load device share asynchronously and track completion
    this.deviceShareLoadPromise = this.loadDeviceShareFromStorage()
      .then(() => {
        this.deviceShareLoaded = true
        console.log('✅ Device share loading completed')
      })
      .catch(error => {
        console.warn('Failed to load device share during initialization:', error)
        this.deviceShareLoaded = true // Mark as completed even if failed
      })
  }

  // Validate OAuth configuration
  private validateConfig() {
    if (!this.oauthConfigs.google.clientId) {
      console.warn('VITE_GOOGLE_CLIENT_ID environment variable is not set. Google OAuth will not work.')
    }
    if (!this.oauthConfigs.facebook.clientId) {
      console.warn('VITE_FACEBOOK_CLIENT_ID environment variable is not set. Facebook OAuth will not work.')
    }
    if (!import.meta.env.VITE_BACKEND_URL) {
      console.info(`Using default backend URL: ${this.baseUrl}`)
    }
  }

  // Generate device fingerprint for authentication
  private generateDeviceFingerprint(): void {
    console.log('🖥️ Generating device fingerprint...')
    
    try {
      const deviceId = this.getOrCreateDeviceId()
      
      this.deviceFingerprint = {
        deviceId,
        userAgent: navigator.userAgent,
        screen: {
          width: screen.width,
          height: screen.height,
          colorDepth: screen.colorDepth
        },
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        language: navigator.language,
        platform: navigator.platform,
        cookieEnabled: navigator.cookieEnabled
      }
      
      console.log('✅ Device fingerprint generated:', {
        deviceId: deviceId.substring(0, 10) + '...',
        screenSize: `${screen.width}x${screen.height}`,
        timezone: this.deviceFingerprint.timezone,
        language: this.deviceFingerprint.language
      })
    } catch (error) {
      console.error('❌ Failed to generate device fingerprint:', error)
      throw error
    }
  }

  // Get or create persistent device ID
  private getOrCreateDeviceId(): string {
    let deviceId = localStorage.getItem('nero-device-id')
    if (!deviceId) {
      deviceId = 'fp_' + Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15)
      localStorage.setItem('nero-device-id', deviceId)
    }
    return deviceId
  }

  // Test backend connection
  private async testBackendConnection(): Promise<void> {
    console.log('🔗 Testing backend connection...')
    
    try {
      // Try health endpoint first
      const response = await fetch(`${this.baseUrl}/health`, {
        method: 'GET',
        headers: {
          'Accept': 'application/json'
        }
      })
      
      if (response.ok) {
        console.log('✅ Backend is reachable via /health')
        return
      } else {
        console.warn('⚠️ /health endpoint responded with status:', response.status)
      }
    } catch (error) {
      console.warn('⚠️ /health endpoint not available, trying root...')
    }

    // Try root endpoint as fallback
    try {
      const response = await fetch(`${this.baseUrl}/`, {
        method: 'GET',
        headers: {
          'Accept': 'application/json'
        }
      })
      
      if (response.ok || response.status === 404) {
        console.log('✅ Backend is reachable (responded with status:', response.status, ')')
      } else {
        console.warn('⚠️ Backend responded with status:', response.status)
      }
    } catch (error) {
      console.error('❌ Backend connection failed:', error)
      console.error('💡 Make sure your backend is running on:', this.baseUrl)
      console.error('💡 Check CORS configuration allows origin: http://localhost:3000')
      console.error('💡 Required CORS headers:')
      console.error('   Access-Control-Allow-Origin: http://localhost:3000')
      console.error('   Access-Control-Allow-Methods: POST, GET, OPTIONS')
      console.error('   Access-Control-Allow-Headers: Content-Type, Accept, Authorization')
    }
  }

  // Load stored tokens (without device share)
  private loadTokensFromStorage() {
    try {
      const stored = localStorage.getItem('nero-auth-tokens')
      if (stored) {
        const tokens = JSON.parse(stored)
        this.accessToken = tokens.accessToken
        this.refreshToken = tokens.refreshToken
        // Note: deviceShare now stored in IndexedDB separately
      }
    } catch (error) {
      console.warn('Failed to load tokens from storage:', error)
    }
  }

  // Save tokens to storage (without device share)
  private saveTokensToStorage() {
    try {
      localStorage.setItem('nero-auth-tokens', JSON.stringify({
        accessToken: this.accessToken,
        refreshToken: this.refreshToken
        // Note: deviceShare now stored in IndexedDB separately
      }))
    } catch (error) {
      console.warn('Failed to save tokens to storage:', error)
    }
  }

  // IndexedDB storage for device share (more secure)
  private async saveDeviceShareToStorage() {
    if (!this.deviceShare) return

    try {
      const request = indexedDB.open('nero-wallet', 1)
      
      request.onupgradeneeded = () => {
        const db = request.result
        if (!db.objectStoreNames.contains('auth')) {
          db.createObjectStore('auth')
        }
      }

      request.onsuccess = () => {
        const db = request.result
        const transaction = db.transaction(['auth'], 'readwrite')
        const store = transaction.objectStore('auth')
        store.put(this.deviceShare, 'deviceShare')
        db.close()
      }

      request.onerror = () => {
        console.warn('Failed to save device share to IndexedDB, falling back to localStorage')
        // Fallback to localStorage if IndexedDB fails
        localStorage.setItem('nero-device-share', JSON.stringify(this.deviceShare))
      }
    } catch (error) {
      console.warn('IndexedDB not available, using localStorage for device share:', error)
      localStorage.setItem('nero-device-share', JSON.stringify(this.deviceShare))
    }
  }

  // Load device share from IndexedDB
  private async loadDeviceShareFromStorage(): Promise<void> {
    return new Promise((resolve) => {
      try {
        const request = indexedDB.open('nero-wallet', 1)
        
        request.onupgradeneeded = () => {
          const db = request.result
          if (!db.objectStoreNames.contains('auth')) {
            db.createObjectStore('auth')
          }
        }

        request.onsuccess = () => {
          const db = request.result
          const transaction = db.transaction(['auth'], 'readonly')
          const store = transaction.objectStore('auth')
          const getRequest = store.get('deviceShare')
          
          getRequest.onsuccess = () => {
            if (getRequest.result) {
              this.deviceShare = getRequest.result
              console.log('✅ Device share loaded from IndexedDB')
            } else {
              // Fallback to localStorage
              this.loadDeviceShareFromLocalStorage()
            }
            db.close()
            resolve()
          }

          getRequest.onerror = () => {
            console.warn('Failed to load device share from IndexedDB, trying localStorage')
            this.loadDeviceShareFromLocalStorage()
            db.close()
            resolve()
          }
        }

        request.onerror = () => {
          console.warn('IndexedDB not available, using localStorage for device share')
          this.loadDeviceShareFromLocalStorage()
          resolve()
        }
      } catch (error) {
        console.warn('IndexedDB error, using localStorage for device share:', error)
        this.loadDeviceShareFromLocalStorage()
        resolve()
      }
    })
  }

  // Fallback: Load device share from localStorage
  private loadDeviceShareFromLocalStorage() {
    try {
      const stored = localStorage.getItem('nero-device-share')
      if (stored) {
        this.deviceShare = JSON.parse(stored)
        console.log('✅ Device share loaded from localStorage (fallback)')
      }
    } catch (error) {
      console.warn('Failed to load device share from localStorage:', error)
    }
  }

  // Clear stored tokens and device share
  private async clearTokensFromStorage() {
    this.accessToken = null
    this.refreshToken = null
    this.deviceShare = null
    this.cachedSigner = null
    
    localStorage.removeItem('nero-auth-tokens')
    localStorage.removeItem('nero-user-info')
    localStorage.removeItem('nero-device-share') // Fallback cleanup
    
    // Clear from IndexedDB
    try {
      const request = indexedDB.open('nero-wallet', 1)
      request.onsuccess = () => {
        const db = request.result
        const transaction = db.transaction(['auth'], 'readwrite')
        const store = transaction.objectStore('auth')
        store.delete('deviceShare')
        db.close()
      }
    } catch (error) {
      console.warn('Failed to clear device share from IndexedDB:', error)
    }
  }

  // Load Google OAuth SDK
  private async loadGoogleScript(): Promise<void> {
    if (typeof window.google !== 'undefined') {
      return // Already loaded
    }

    return new Promise((resolve, reject) => {
      const script = document.createElement('script')
      script.src = 'https://accounts.google.com/gsi/client'
      script.async = true
      script.defer = true
      script.onload = () => resolve()
      script.onerror = () => reject(new Error('Failed to load Google OAuth SDK'))
      document.head.appendChild(script)
    })
  }

  // Official Google OAuth popup flow
  async initiateGoogleOAuth(): Promise<string> {
    console.log('🔍 Starting Google OAuth...')
    
    await this.loadGoogleScript()
    console.log('✅ Google script loaded')
    
    if (!window.google?.accounts?.oauth2) {
      console.error('❌ Google OAuth SDK not available')
      throw new Error('Google OAuth SDK not loaded properly')
    }
    
    const config = this.oauthConfigs.google
    console.log('🔑 Google config:', { clientId: config.clientId.substring(0, 20) + '...', scope: config.scope })
    
    if (!config.clientId) {
      console.error('❌ Google Client ID not configured')
      throw new Error('Google Client ID not configured. Please set VITE_GOOGLE_CLIENT_ID environment variable.')
    }
    
    return new Promise((resolve, reject) => {
      console.log('🚀 Initializing Google OAuth client...')
      
      const client = window.google!.accounts.oauth2.initCodeClient({
        client_id: config.clientId,
        scope: config.scope,
        ux_mode: 'popup',
        callback: (response: any) => {
          console.log('📥 Google OAuth response:', response)
          
          if (response.error) {
            console.error('❌ Google OAuth error:', response.error)
            reject(new Error(`Google OAuth error: ${response.error}`))
            return
          }
          
          if (response.code) {
            console.log('✅ Google OAuth code received:', response.code.substring(0, 10) + '...')
            resolve(response.code)
          } else {
            console.error('❌ No authorization code in response')
            reject(new Error('No authorization code received from Google'))
          }
        },
      })

      console.log('🎯 Requesting OAuth code...')
      client.requestCode()
    })
  }

  // Facebook OAuth popup flow (using Facebook SDK)
  async initiateFacebookOAuth(): Promise<string> {
    return new Promise((resolve, reject) => {
      // Load Facebook SDK if not already loaded
      if (!window.FB) {
        const script = document.createElement('script')
        script.src = 'https://connect.facebook.net/en_US/sdk.js'
        script.async = true
        script.defer = true
        script.onload = () => this.initFacebookSDK().then(() => this.performFacebookLogin(resolve, reject))
        script.onerror = () => reject(new Error('Failed to load Facebook SDK'))
        document.head.appendChild(script)
      } else {
        this.performFacebookLogin(resolve, reject)
      }
    })
  }

  private async initFacebookSDK(): Promise<void> {
    return new Promise((resolve) => {
      if (!window.FB) {
        throw new Error('Facebook SDK not loaded')
      }
      window.FB.init({
        appId: this.oauthConfigs.facebook.clientId,
        cookie: true,
        xfbml: true,
        version: 'v18.0'
      })
      resolve()
    })
  }

  private performFacebookLogin(resolve: (code: string) => void, reject: (error: Error) => void): void {
    if (!window.FB) {
      reject(new Error('Facebook SDK not available'))
      return
    }
    
    window.FB.login((response: any) => {
      if (response.authResponse && response.authResponse.accessToken) {
        // For Facebook, we get an access token directly, not an auth code
        // You might need to exchange this on your backend
        resolve(response.authResponse.accessToken)
      } else {
        reject(new Error('Facebook login failed or was cancelled'))
      }
    }, { scope: this.oauthConfigs.facebook.scope })
  }

  // Complete OAuth flow with authorization code
  async completeOAuth(code: string, provider: string): Promise<AuthResponse> {
    console.log('🔐 Starting OAuth completion...', { provider, codeLength: code.length })
    
    if (!this.deviceFingerprint) {
      console.error('❌ Device fingerprint not generated')
      throw new Error('Device fingerprint not generated')
    }

    console.log('📱 Device fingerprint:', this.deviceFingerprint)
    
    const requestBody = {
      provider,
      token: code,
      deviceFingerprint: this.deviceFingerprint
    }
    
    console.log('🚀 Sending login request to:', `${this.baseUrl}/auth/login`)
    console.log('📤 Request body:', requestBody)
    console.log('🌐 CORS Info: Make sure your backend allows requests from http://localhost:3000')

    try {
      const response = await fetch(`${this.baseUrl}/auth/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        },
        body: JSON.stringify(requestBody)
      })

      console.log('📥 Response status:', response.status, response.statusText)

      if (!response.ok) {
        const errorText = await response.text()
        console.error('❌ Login failed:', response.status, errorText)
        throw new Error(`OAuth completion failed: ${response.status} ${response.statusText} - ${errorText}`)
      }

      const authData: AuthResponse = await response.json()
      console.log('✅ Login response:', authData)
      
      if (!authData.success) {
        console.error('❌ Auth failed:', authData.error)
        throw new Error(authData.error || 'Authentication failed')
      }
      
      // Store tokens
      this.accessToken = authData.data.accessToken
      this.refreshToken = authData.data.refreshToken
      
      // Store signer (returned in wallet object)
      if (authData.data.wallet?.signer) {
        this.cachedSigner = {
          privateKey: authData.data.wallet.signer.privateKey,
          address: authData.data.wallet.signer.address,
          timestamp: Date.now()
        }
        console.log('✅ Signer received and cached from login response:', {
          address: authData.data.wallet.signer.address,
          type: authData.data.wallet.signer.type,
          endpoint: authData.data.wallet.signer.endpoint,
          requiresRecoverySetup: authData.data.wallet.signer.requiresRecoverySetup
        })
      }
      
      // Store device share (only present for new users)
      if (authData.data.wallet.deviceShare) {
        this.deviceShare = authData.data.wallet.deviceShare
        console.log('✅ New user: Device share received for future reconstruction')
        
        // Save device share to IndexedDB asynchronously
        this.saveDeviceShareToStorage().catch(error => {
          console.warn('Failed to save device share to storage:', error)
        })
      } else {
        console.log('✅ Existing user: No device share in response (signer provided directly)')
      }
      
      this.saveTokensToStorage()

      console.log('✅ OAuth completion successful')
      console.log('📊 Final auth state:', this.getAuthState())
      return authData
    } catch (error) {
      console.error('❌ Login request failed:', error)
      throw error
    }
  }

  // Full OAuth flow (popup + backend completion)
  async performOAuth(provider: 'google' | 'facebook'): Promise<AuthResponse> {
    let code: string
    
    if (provider === 'google') {
      code = await this.initiateGoogleOAuth()
    } else if (provider === 'facebook') {
      code = await this.initiateFacebookOAuth()
    } else {
      throw new Error(`Unsupported provider: ${provider}`)
    }
    
    const authData = await this.completeOAuth(code, provider)
    
    // Save user info with wallet address from signer (most reliable source)
    const userInfo = {
      ...authData.data.user,
      // Use wallet address from signer (primary), then wallet object, then user object
      walletAddress: authData.data.wallet?.signer?.address || 
                    authData.data.wallet?.walletAddress || 
                    authData.data.user.walletAddress
    }
    this.saveUserInfo(userInfo)
    
    console.log('✅ OAuth flow completed successfully')
    return authData
  }

  // Refresh access token
  async refreshAccessToken(): Promise<boolean> {
    if (!this.refreshToken || !this.deviceFingerprint) {
      return false
    }

    try {
      const response = await fetch(`${this.baseUrl}/auth/refresh`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        },
        body: JSON.stringify({
          refreshToken: this.refreshToken,
          deviceId: this.deviceFingerprint.deviceId
        })
      })

      if (!response.ok) {
        throw new Error('Token refresh failed')
      }

      const refreshData: RefreshResponse = await response.json()
      
      if (!refreshData.success) {
        throw new Error(refreshData.error || 'Token refresh failed')
      }
      
      this.accessToken = refreshData.data.accessToken
      this.saveTokensToStorage()

      return true
    } catch (error) {
      console.error('Token refresh failed:', error)
      this.clearTokensFromStorage()
      return false
    }
  }

  // Get wallet address (for new users, it's available immediately)
  getWalletAddress(): string | null {
    const userInfo = this.getUserInfo()
    return userInfo?.walletAddress || null
  }

  // Check if user has device share (new users get it from login)
  hasDeviceShare(): boolean {
    return !!this.deviceShare
  }

  // Reconstruct wallet from device share
  async getSigner(userPin?: string): Promise<{ privateKey: string; address: string }> {
    console.log('🔑 Getting signer...', { 
      hasDeviceShare: this.hasDeviceShare(),
      hasAccessToken: !!this.accessToken,
      hasCachedSigner: !!this.cachedSigner,
      deviceShareLoaded: this.deviceShareLoaded,
      userPin: userPin ? '****' : 'none'
    })
    
    if (!this.accessToken) {
      console.error('❌ No access token available')
      throw new Error('Not authenticated')
    }

    // Wait for device share loading to complete before proceeding
    console.log('⏳ Waiting for device share loading to complete...')
    await this.waitForDeviceShareLoading()
    
    console.log('✅ Device share loading completed, current state:', {
      hasDeviceShare: this.hasDeviceShare(),
      deviceShareLoaded: this.deviceShareLoaded
    })

    // Check if we have a valid cached signer (from login response or previous reconstruction)
    if (this.cachedSigner) {
      const now = Date.now()
      const isValid = (now - this.cachedSigner.timestamp) < this.SIGNER_CACHE_DURATION
      
      if (isValid) {
        console.log('✅ Using cached signer (from login response or previous reconstruction)')
        return {
          privateKey: this.cachedSigner.privateKey,
          address: this.cachedSigner.address
        }
      } else {
        console.log('🔄 Cached signer expired, will try to reconstruct if device share available')
        this.cachedSigner = null
      }
    }

    // Fallback: If no cached signer, try to reconstruct from device share
    if (this.deviceShare) {
      console.log('🔄 Reconstructing wallet with device share...')
      console.log('📋 Device share info:', {
        index: this.deviceShare.index,
        dataLength: this.deviceShare.data.length,
        threshold: this.deviceShare.threshold,
        total: this.deviceShare.total
      })
      
      const requestBody = {
        deviceShare: this.deviceShare,
        ...(userPin && { userPin })
      }
      
      console.log('🚀 Sending reconstruction request to:', `${this.baseUrl}/wallet/reconstruct`)
      console.log('📤 Request body:', requestBody)
      
      try {
        const response = await fetch(`${this.baseUrl}/wallet/reconstruct`, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${this.accessToken}`,
            'Content-Type': 'application/json',
            'Accept': 'application/json'
          },
          body: JSON.stringify(requestBody)
        })

        console.log('📥 Reconstruction response status:', response.status, response.statusText)

        if (response.status === 401) {
          console.log('🔄 Token expired, attempting refresh...')
          // Try to refresh token
          const refreshed = await this.refreshAccessToken()
          if (refreshed) {
            console.log('✅ Token refreshed, retrying reconstruction...')
            // Retry with new token
            return this.getSigner(userPin)
          }
          throw new Error('Authentication failed - could not refresh token')
        }

        if (!response.ok) {
          const errorText = await response.text()
          console.error('❌ Reconstruction failed:', response.status, errorText)
          throw new Error(`Wallet reconstruction failed: ${response.status} ${response.statusText} - ${errorText}`)
        }

        const reconstructData: ReconstructResponse = await response.json()
        console.log('✅ Reconstruction response:', reconstructData)
        
        if (!reconstructData.success) {
          console.error('❌ Backend returned error:', reconstructData.error)
          throw new Error(reconstructData.error || 'Wallet reconstruction failed')
        }

        console.log('✅ Wallet reconstructed successfully:', {
          address: reconstructData.data.walletAddress,
          privateKeyLength: reconstructData.data.privateKey.length,
          expiresAt: reconstructData.data.expiresAt
        })

        // Cache the signer to avoid repeated reconstruct calls
        this.cachedSigner = {
          privateKey: reconstructData.data.privateKey,
          address: reconstructData.data.walletAddress,
          timestamp: Date.now()
        }
        console.log('💾 Signer cached for 30 minutes')

        return {
          privateKey: reconstructData.data.privateKey,
          address: reconstructData.data.walletAddress
        }
      } catch (error) {
        console.error('❌ Failed to reconstruct wallet:', error)
        
        // Provide more specific error messages
        if (error instanceof TypeError && error.message.includes('fetch')) {
          throw new Error('Network error - could not connect to backend. Check if backend is running and CORS is configured.')
        }
        
        throw error
      }
    } else {
      console.error('❌ No signer available: No cached signer from login and no device share for reconstruction')
      // User needs to re-login to get fresh signer or complete recovery flow
      throw new Error('No signer available. Please log in again or complete wallet recovery setup.')
    }
  }

  // Check if user is authenticated
  isAuthenticated(): boolean {
    return !!this.accessToken
  }

  // Check if user can sign (has cached signer from login or device share for reconstruction)
  canSign(): boolean {
    if (!this.accessToken) return false
    
    // Can sign if we have cached signer from login response
    if (this.cachedSigner) {
      const now = Date.now()
      const isValid = (now - this.cachedSigner.timestamp) < this.SIGNER_CACHE_DURATION
      if (isValid) return true
    }
    
    // Can sign if we have device share for reconstruction
    return !!this.deviceShare
  }

  // Wait for device share loading to complete
  async waitForDeviceShareLoading(): Promise<void> {
    if (this.deviceShareLoaded) {
      return Promise.resolve()
    }
    
    if (this.deviceShareLoadPromise) {
      return this.deviceShareLoadPromise
    }
    
    // If no loading promise exists, device share was never loaded, return immediately
    return Promise.resolve()
  }

  // Get current authentication state for debugging
  getAuthState() {
    const now = Date.now()
    const cacheValid = this.cachedSigner ? 
      (now - this.cachedSigner.timestamp) < this.SIGNER_CACHE_DURATION : false
    
    return {
      hasAccessToken: !!this.accessToken,
      hasRefreshToken: !!this.refreshToken,
      hasDeviceShare: !!this.deviceShare,
      hasDeviceFingerprint: !!this.deviceFingerprint,
      deviceShareLoaded: this.deviceShareLoaded,
      canSign: this.canSign(),
      hasCachedSigner: !!this.cachedSigner,
      cacheValid: cacheValid,
      cacheAge: this.cachedSigner ? `${Math.round((now - this.cachedSigner.timestamp) / 1000)}s` : 'none',
      backendUrl: this.baseUrl,
      userInfo: this.getUserInfo()
    }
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

  // Clear cached signer (force fresh reconstruction on next call)
  clearSignerCache() {
    this.cachedSigner = null
    console.log('🗑️ Signer cache cleared')
  }

  // Debug method to test reconstruction manually
  async testReconstruction(userPin?: string) {
    console.log('🧪 Testing wallet reconstruction...')
    console.log('📊 Current auth state:', this.getAuthState())
    
    try {
      const result = await this.getSigner(userPin)
      console.log('✅ Test reconstruction successful:', result)
      return result
    } catch (error) {
      console.error('❌ Test reconstruction failed:', error)
      throw error
    }
  }

  // Force fresh reconstruction (clears cache first)
  async getFreshSigner(userPin?: string) {
    this.clearSignerCache()
    return this.getSigner(userPin)
  }

  // Debug method to check storage contents
  async debugStorageContents() {
    console.log('🔍 Debugging storage contents...')
    
    // Check localStorage
    const authTokens = localStorage.getItem('nero-auth-tokens')
    const deviceShareLS = localStorage.getItem('nero-device-share')
    const userInfo = localStorage.getItem('nero-user-info')
    
    console.log('📱 localStorage contents:', {
      authTokens: authTokens ? JSON.parse(authTokens) : null,
      deviceShareLS: deviceShareLS ? JSON.parse(deviceShareLS) : null,
      userInfo: userInfo ? JSON.parse(userInfo) : null
    })
    
    // Check IndexedDB
    try {
      const request = indexedDB.open('nero-wallet', 1)
      request.onsuccess = () => {
        const db = request.result
        const transaction = db.transaction(['auth'], 'readonly')
        const store = transaction.objectStore('auth')
        const getRequest = store.get('deviceShare')
        
        getRequest.onsuccess = () => {
          console.log('🗄️ IndexedDB deviceShare:', getRequest.result)
          db.close()
        }
        
        getRequest.onerror = () => {
          console.log('❌ Failed to read from IndexedDB')
          db.close()
        }
      }
      
      request.onerror = () => {
        console.log('❌ IndexedDB not accessible')
      }
    } catch (error) {
      console.log('❌ IndexedDB error:', error)
    }
    
    console.log('📊 Current auth state:', this.getAuthState())
  }

  // Show expected login response format for backend development
  showExpectedLoginResponse() {
    console.log('📋 Expected login response format:')
    console.log(JSON.stringify({
      "success": true,
      "data": {
        "user": {
          "id": "user123",
          "email": "user@example.com", 
          "walletAddress": "0x...",
          "provider": "google"
        },
        "accessToken": "jwt_token_here",
        "refreshToken": "refresh_token_here",
        "wallet": {
          "walletAddress": "0x...",
          "deviceShare": {  // Only for new users
            "index": 1,
            "data": "hex_share_data...",
            "threshold": 2,
            "total": 3
          },
          "signer": {
            "type": "nero-backend",
            "endpoint": "http://localhost:3001/wallet",
            "address": "0x...",
            "privateKey": "a1b2c3d4e5f6...",
            "requiresRecoverySetup": false
          }
        }
      }
    }, null, 2))
  }
}

export const backendAuthService = new BackendAuthService()

// Expose for debugging in browser console
if (typeof window !== 'undefined') {
  (window as any).neroAuth = backendAuthService
}

export default backendAuthService 