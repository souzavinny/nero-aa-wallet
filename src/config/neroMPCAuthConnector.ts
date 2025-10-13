import { Wallet, WalletDetailsParams } from '@rainbow-me/rainbowkit'
import { Chain } from 'viem'
import { createConnector as createWagmiConnector } from 'wagmi'
import { ethers } from 'ethers'
import { showProviderSelectionModal } from '@/utils'

interface NEROAuthConfig {
  chain: Chain
  walletConfig: {
    name: string
    logo: string
    walletBackground: string
    apiBaseUrl: string
    redirectUri: string
    uiConfig: {
      appName: string
      theme: {
        primary: string
      }
    }
  }
}

// Virtual MPC Signer that delegates to NERO MPC Auth API
class VirtualMPCSigner {
  private apiBaseUrl: string
  private accessToken: string
  private cachedAddress?: string
  private chainId: number
  provider: any
  
  // Ethers.js compatibility properties
  readonly _isSigner: boolean = true
  readonly _isProvider: boolean = false
  
  constructor(apiBaseUrl: string, accessToken: string, provider: any, chainId: number, address?: string) {
    this.apiBaseUrl = apiBaseUrl
    this.accessToken = accessToken
    this.cachedAddress = address
    this.chainId = chainId
    this.provider = provider
    
    console.log('VirtualMPCSigner created:', {
      _isSigner: this._isSigner,
      hasProvider: !!this.provider,
      providerType: this.provider?.constructor?.name || 'unknown',
      address: address || 'will fetch',
      chainId
    })
  }

  async getAddress(): Promise<string> {
    if (this.cachedAddress) {
      console.log('VirtualMPCSigner: Returning cached address:', this.cachedAddress)
      return this.cachedAddress
    }
    
    try {
      console.log('VirtualMPCSigner: Fetching wallet address from API...')
      console.log('VirtualMPCSigner: API URL:', `${this.apiBaseUrl}/api/v1/wallet/smart-wallet-config`)
      console.log('VirtualMPCSigner: Token length:', this.accessToken?.length || 0)
      
      // Get smart wallet config from API
      const response = await fetch(`${this.apiBaseUrl}/api/v1/wallet/smart-wallet-config`, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${this.accessToken}`,
          'Content-Type': 'application/json',
        },
      })

      console.log('VirtualMPCSigner: Response status:', response.status)
      console.log('VirtualMPCSigner: Response ok:', response.ok)

      if (!response.ok) {
        const errorText = await response.text()
        console.error('VirtualMPCSigner: Failed to get smart wallet config, status:', response.status)
        console.error('VirtualMPCSigner: Error response:', errorText)
        throw new Error('Failed to get smart wallet config')
      }

      const data = await response.json()
      console.log('VirtualMPCSigner: Raw API response:', data)

      if (!data.success) {
        console.error('VirtualMPCSigner: Smart wallet config API returned error:', data.error)
        throw new Error(data.error?.message || 'Failed to get smart wallet config')
      }

      console.log('VirtualMPCSigner: Data.data:', data.data)
      console.log('VirtualMPCSigner: Signer config:', data.data?.signer)
      console.log('VirtualMPCSigner: Wallet address from API:', data.data?.signer?.walletAddress)

      this.cachedAddress = data.data?.signer?.walletAddress
      console.log('VirtualMPCSigner: Cached address set to:', this.cachedAddress)

      if (!this.cachedAddress) {
        console.error('VirtualMPCSigner: Wallet address is undefined in API response!')
        console.error('VirtualMPCSigner: Full response structure:', JSON.stringify(data, null, 2))
        throw new Error('Wallet address is undefined in API response')
      }

      return this.cachedAddress
    } catch (error) {
      console.error('VirtualMPCSigner: Error getting wallet address:', error)
      throw error
    }
  }

  async signMessage(message: string | Uint8Array): Promise<string> {
    try {
      // Handle different message types
      let messageStr: string
      if (typeof message === 'string') {
        messageStr = message
      } else if (message instanceof Uint8Array) {
        // Convert Uint8Array to hex string for API
        messageStr = '0x' + Array.from(message).map(byte => byte.toString(16).padStart(2, '0')).join('')
      } else {
        // Convert other types to string
        messageStr = String(message)
      }
      
      console.log('VirtualMPCSigner: Signing message (type:', typeof message, ', length:', messageStr.length, ')')
      console.log('VirtualMPCSigner: Message hash:', messageStr)
      console.log('VirtualMPCSigner: EOA address:', this.cachedAddress)
      
      // Verify token integrity
      const storedToken = localStorage.getItem('nero-mpc-auth-token')
      if (this.accessToken !== storedToken) {
        console.warn('VirtualMPCSigner: Token mismatch detected, signer token differs from localStorage')
      }
      
      // Detect if this is a raw hash (from SimpleAccount init) vs a regular message
      let requestBody: any
      if (messageStr.startsWith('0x') && messageStr.length === 66 && message instanceof Uint8Array) {
        // This looks like a raw hash from SimpleAccount - sign it directly without message prefix
        console.log('VirtualMPCSigner: Detected raw hash, using messageType: hash')
        requestBody = { message: messageStr, messageType: 'hash' }
      } else {
        // Regular message signing with Ethereum prefix
        requestBody = { message: messageStr }
      }
      
      const response = await fetch(`${this.apiBaseUrl}/api/v1/wallet/sign-message`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${this.accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(requestBody),
      })

      if (!response.ok) {
        console.error('VirtualMPCSigner: Sign message API failed, status:', response.status)
        
        if (response.status === 401) {
          console.error('VirtualMPCSigner: Authentication failed - check token validity')
        }
        
        throw new Error('Failed to sign message')
      }

      const data = await response.json()
      if (!data.success) {
        console.error('VirtualMPCSigner: Sign message API returned error:', data.error)
        throw new Error(data.error?.message || 'Failed to sign message')
      }

      console.log('VirtualMPCSigner: Message signed successfully, signature length:', data.data.signature?.length)
      return data.data.signature
    } catch (error) {
      console.error('Error signing message:', error)
      throw error
    }
  }

  async signTransaction(transaction: any): Promise<string> {
    try {
      const response = await fetch(`${this.apiBaseUrl}/api/v1/wallet/sign-transaction`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${this.accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ transaction }),
      })

      if (!response.ok) {
        throw new Error('Failed to sign transaction')
      }

      const data = await response.json()
      if (!data.success) {
        throw new Error(data.error?.message || 'Failed to sign transaction')
      }

      return data.data.signedTransaction
    } catch (error) {
      console.error('Error signing transaction:', error)
      throw error
    }
  }

  async sendTransaction(transaction: any): Promise<any> {
    const signedTx = await this.signTransaction(transaction)
    return await this.provider.broadcastTransaction(signedTx)
  }

  connect(providerOrSigner: any): VirtualMPCSigner {
    return new VirtualMPCSigner(this.apiBaseUrl, this.accessToken, providerOrSigner, this.chainId, this.cachedAddress)
  }

  async getChainId(): Promise<number> {
    return this.chainId
  }

  // Additional ethers.js compatibility methods
  async getBalance(): Promise<any> {
    const address = await this.getAddress()
    return await this.provider.getBalance(address)
  }

  async getTransactionCount(): Promise<number> {
    const address = await this.getAddress()
    return await this.provider.getTransactionCount(address)
  }

  async estimateGas(transaction: any): Promise<any> {
    return await this.provider.estimateGas(transaction)
  }

  async call(transaction: any): Promise<string> {
    return await this.provider.call(transaction)
  }

  async resolveName(name: string): Promise<string | null> {
    return await this.provider.resolveName(name)
  }

  // Required for ethers.js compatibility
  async signTypedData(
    domain: any,
    types: Record<string, any[]>,
    value: Record<string, any>
  ): Promise<string> {
    return this._signTypedData(domain, types, value);
  }

  async _signTypedData(
    domain: any,
    types: Record<string, any[]>,
    value: Record<string, any>
  ): Promise<string> {
    try {
      const response = await fetch(`${this.apiBaseUrl}/api/v1/wallet/sign-typed-data`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${this.accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ domain, types, value }),
      })

      if (!response.ok) {
        throw new Error('Failed to sign typed data')
      }

      const data = await response.json()
      if (!data.success) {
        throw new Error(data.error?.message || 'Failed to sign typed data')
      }

      return data.data.signature
    } catch (error) {
      console.error('Error signing typed data:', error)
      throw error
    }
  }

  // Additional ethers.js compatibility methods that Contract constructor checks for
  checkTransaction(transaction: any): any {
    return this.provider.checkTransaction ? this.provider.checkTransaction(transaction) : transaction
  }

  populateTransaction(transaction: any): Promise<any> {
    return this.provider.populateTransaction ? this.provider.populateTransaction(transaction) : Promise.resolve(transaction)
  }

  // Support for ethers.js Signer interface methods used internally
  _checkProvider(operation?: string): void {
    if (!this.provider) {
      throw new Error(`missing provider for operation: ${operation || 'unknown'}`)
    }
  }

  // Getter method that some ethers versions expect
  get address(): Promise<string> {
    return this.getAddress()
  }

  // Ethers v5 specific compatibility methods
  isSigner(value: any): value is VirtualMPCSigner {
    return value && value._isSigner === true
  }

  // Static method that ethers v5 looks for
  static isSigner(value: any): value is VirtualMPCSigner {
    return value && value._isSigner === true
  }

  // Method to create a connected instance (ethers v5 pattern)
  connectUnchecked(): VirtualMPCSigner {
    return this
  }

  // Additional provider forwarding methods that Contract might use
  getNetwork(): Promise<any> {
    return this.provider.getNetwork()
  }

  getGasPrice(): Promise<any> {
    return this.provider.getGasPrice()
  }

  async getFeeData(): Promise<any> {
    if (this.provider.getFeeData) {
      return this.provider.getFeeData()
    } else {
      const gasPrice = await this.provider.getGasPrice()
      return { gasPrice }
    }
  }

  getCode(addressOrName: string, blockTag?: any): Promise<string> {
    return this.provider.getCode(addressOrName, blockTag)
  }

  getStorageAt(addressOrName: string, position: any, blockTag?: any): Promise<string> {
    return this.provider.getStorageAt(addressOrName, position, blockTag)
  }

  // Implementation of Signer-specific methods that Contract constructor validates
  async _computeAddress(): Promise<string> {
    return this.getAddress()
  }

  _fail(message: string, operation: string): never {
    throw new Error(`${operation}: ${message}`)
  }
}

// Global storage for Virtual MPC Signer (to be accessed by walletClientToSigner)
let globalVirtualMPCSigner: VirtualMPCSigner | null = null

// Helper function to create providers compatible with ethers v5/v6
function createJsonRpcProvider(rpcUrl: string): any {
  // For ethers v5 (which this project uses)
  if ((ethers as any).providers && (ethers as any).providers.JsonRpcProvider) {
    return new (ethers as any).providers.JsonRpcProvider(rpcUrl)
  }
  // Fallback for ethers v6
  if ((ethers as any).JsonRpcProvider) {
    return new (ethers as any).JsonRpcProvider(rpcUrl)
  }
  throw new Error('Could not create JsonRpcProvider - unsupported ethers version')
}

// Export function to get the current Virtual MPC Signer
export function getCurrentVirtualMPCSigner(): VirtualMPCSigner | null {
  return globalVirtualMPCSigner
}

type WalletFunction = () => Wallet

export const neroMPCAuthConnector = ({
  chain,
  walletConfig,
}: NEROAuthConfig): WalletFunction => {
  return () => ({
    id: 'nero-mpc-auth',
    name: walletConfig.name,
    rdns: 'nero-mpc-auth',
    iconUrl: walletConfig.logo,
    iconBackground: walletConfig.walletBackground,
    installed: true,
    downloadUrls: {},
    createConnector: (_walletDetails: WalletDetailsParams) => {
      return createWagmiConnector((_config) => ({
        id: 'nero-mpc-auth',
        name: walletConfig.name,
        type: 'nero-mpc-auth' as const,
        
        async setup() {
          // No special setup required
        },

        async connect({ chainId: targetChainId }: { chainId?: number } = {}) {
          try {
            // 🔍 DEBUG: Log when connect is called
            console.log('🚀 NERO MPC Auth connect() called:', {
              targetChainId,
              currentUrl: window.location.href,
              hasCodeParam: window.location.search.includes('code='),
              hasStateParam: window.location.search.includes('state='),
              urlSearch: window.location.search
            })

            // CRITICAL FIX: Check for OAuth callback FIRST before doing anything else
            const urlParams = new URLSearchParams(window.location.search)
            const code = urlParams.get('code')
            const state = urlParams.get('state')
            const error = urlParams.get('error')

            // 🔍 COMPREHENSIVE OAUTH DEBUG - Add this to find the bug
            console.log('🔍 OAuth Callback Debug:', {
              fullUrl: window.location.href,
              search: window.location.search,
              code: code,
              codeLength: code?.length || 0,
              codeStart: code?.substring(0, 20) + '...',
              codeEnd: '...' + code?.substring(code?.length - 20),
              state: state,
              stateLength: state?.length || 0,
              error: error,
              allParams: Object.fromEntries(urlParams.entries())
            })

            // 🔍 MANUAL DEBUG HELPER - Add this to global scope for easy testing
            if (typeof window !== 'undefined') {
              (window as any).debugOAuthParams = () => {
                const params = new URLSearchParams(window.location.search)
                console.log('🔬 Manual OAuth Debug:', {
                  url: window.location.href,
                  search: window.location.search,
                  code: params.get('code'),
                  codeLength: params.get('code')?.length,
                  state: params.get('state'),
                  allParams: Object.fromEntries(params.entries())
                })
                return {
                  code: params.get('code'),
                  state: params.get('state'),
                  allParams: Object.fromEntries(params.entries())
                }
              }
            }

            // VERIFY the code looks correct for Google OAuth
            if (!code) {
              console.log('ℹ️ No code parameter found - this is initial connection attempt')
            } else {
              if (code.length < 50) {
                console.warn('⚠️ OAuth code seems too short! Expected 80+ chars, got:', code.length)
              }
              if (!code.startsWith('4/')) {
                console.warn('⚠️ Google OAuth codes should start with "4/", got:', code.substring(0, 10))
              }
              if (code.length >= 50 && code.startsWith('4/')) {
                console.log('✅ OAuth code format looks correct')
              }
            }

            if (code && state) {
              // We're in the OAuth callback - exchange code for tokens
              console.log('🔄 Processing OAuth callback...')
              const storedProvider = localStorage.getItem('nero-mpc-auth-provider') || 'google'
              
              console.log('🔄 Sending OAuth login request with:', {
                provider: storedProvider,
                codeLength: code.length,
                stateLength: state.length,
                redirectUri: walletConfig.redirectUri
              })

              const loginResponse = await fetch(`${walletConfig.apiBaseUrl}/api/v1/auth/social-login`, {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                  provider: storedProvider,
                  code,
                  state,
                  redirectUri: walletConfig.redirectUri,
                }),
              })

              if (!loginResponse.ok) {
                const errorText = await loginResponse.text()
                console.error('OAuth login failed:', errorText)
                throw new Error('OAuth login failed')
              }

              const loginData = await loginResponse.json()
              if (!loginData.success) {
                console.error('OAuth login API error:', loginData.error)
                throw new Error(loginData.error?.message || 'OAuth login failed')
              }

              // Store tokens for the session
              const { tokens, user } = loginData.data
              const accessToken = tokens.accessToken
              localStorage.setItem('nero-mpc-auth-token', accessToken)
              localStorage.setItem('nero-mpc-auth-user', JSON.stringify(user))
              
              console.log('Connect: Stored token length:', accessToken?.length, 'User:', user.email)

              // Clean up URL parameters but keep the page
              const cleanUrl = window.location.origin + window.location.pathname
              window.history.replaceState({}, document.title, cleanUrl)

              // Create provider and signer (compatible with ethers v5/v6)
              const provider = createJsonRpcProvider(chain.rpcUrls.default.http[0])
              const signer = new VirtualMPCSigner(walletConfig.apiBaseUrl, accessToken, provider, chain.id, user.walletAddress)
              globalVirtualMPCSigner = signer // Store globally for walletClientToSigner access
              console.log('Connect: Created VirtualMPCSigner with token length:', accessToken?.length)
              const address = await signer.getAddress()

              console.log('✅ OAuth callback completed successfully, returning accounts:', [address])
              
              // Trigger RainbowKit's connection update with a slight delay
              setTimeout(() => {
                // Dispatch custom event to signal successful connection
                window.dispatchEvent(new CustomEvent('walletConnected', { 
                  detail: { address, provider: 'nero-mpc-auth' } 
                }))
              }, 100)
              
              return {
                accounts: [address as `0x${string}`],
                chainId: targetChainId || chain.id,
              }
            }

            // Check if we already have stored tokens
            const storedToken = localStorage.getItem('nero-mpc-auth-token')
            const storedUser = localStorage.getItem('nero-mpc-auth-user')

            if (storedToken && storedUser) {
              try {
                console.log('🔄 Using existing stored tokens...')
                const user = JSON.parse(storedUser)
                const provider = createJsonRpcProvider(chain.rpcUrls.default.http[0])
                const signer = new VirtualMPCSigner(walletConfig.apiBaseUrl, storedToken, provider, chain.id, user.walletAddress)
                globalVirtualMPCSigner = signer // Store globally for walletClientToSigner access
                const address = await signer.getAddress()

                return {
                  accounts: [address as `0x${string}`],
                  chainId: targetChainId || chain.id,
                }
              } catch (error) {
                // Clear invalid stored data
                localStorage.removeItem('nero-mpc-auth-token')
                localStorage.removeItem('nero-mpc-auth-user')
              }
            }

            console.log('🔄 Starting fresh OAuth flow...')
            // Step 1: Get available OAuth providers
            const providersResponse = await fetch(`${walletConfig.apiBaseUrl}/api/v1/auth/providers`)
            if (!providersResponse.ok) {
              throw new Error('Failed to get OAuth providers')
            }
            const providersData = await providersResponse.json()
            
            if (!providersData.success || !providersData.data?.providers?.length) {
              throw new Error('No OAuth providers available')
            }

            // Show provider selection UI
            const providers = providersData.data.providers.map((p: any) => ({
              provider: p.provider,
              displayName: p.displayName || p.provider,
              description: p.description,
            }))

            let provider: string
            try {
              provider = await showProviderSelectionModal(providers, walletConfig.apiBaseUrl)
              console.log('User selected OAuth provider:', provider)
              
              // Handle email/phone OTP flow
              if (provider.startsWith('{') && provider.includes('type')) {
                // Parse the OTP authentication data
                const authData = JSON.parse(provider)
                console.log(`📧 ${authData.type === 'phone-otp' ? 'SMS' : 'Email'} OTP authentication completed`)
                
                // Extract real tokens and user data from the API response
                const { tokens, user, wallet } = authData
                const accessToken = tokens.accessToken
                
                console.log('🔑 Received real access token from API:', {
                  tokenLength: accessToken?.length,
                  userContact: authData.contact,
                  walletAddress: user?.walletAddress || wallet?.address,
                  provider: authData.type
                })
                
                // Store the real authentication data
                localStorage.setItem('nero-mpc-auth-token', accessToken)
                localStorage.setItem('nero-mpc-auth-user', JSON.stringify(user))
                localStorage.setItem('nero-mpc-auth-provider', authData.type)
                
                // Create provider and signer with the real access token
                const ethProvider = createJsonRpcProvider(chain.rpcUrls.default.http[0])
                const signer = new VirtualMPCSigner(
                  walletConfig.apiBaseUrl, 
                  accessToken, 
                  ethProvider, 
                  chain.id, 
                  user?.walletAddress || wallet?.address
                )
                globalVirtualMPCSigner = signer
                console.log(`✅ Created VirtualMPCSigner with real JWT token for ${authData.type}`)
                const address = await signer.getAddress()

                return {
                  accounts: [address as `0x${string}`],
                  chainId: targetChainId || chain.id,
                }
              }
            } catch (error) {
              console.log('Provider selection cancelled:', error)
              throw new Error('Provider selection cancelled')
            }

            // Step 2: Get OAuth authorization URL
            const oauthResponse = await fetch(
              `${walletConfig.apiBaseUrl}/api/v1/auth/oauth-url/${provider}?redirectUri=${encodeURIComponent(walletConfig.redirectUri)}`,
              { method: 'GET' }
            )
            
            if (!oauthResponse.ok) {
              const errorText = await oauthResponse.text()
              console.error('OAuth URL request failed:', {
                status: oauthResponse.status,
                statusText: oauthResponse.statusText,
                error: errorText,
                url: `${walletConfig.apiBaseUrl}/api/v1/auth/oauth-url/${provider}?redirectUri=${encodeURIComponent(walletConfig.redirectUri)}`
              })
              throw new Error(`Failed to get OAuth URL: ${oauthResponse.status} ${oauthResponse.statusText}`)
            }
            
            const oauthData = await oauthResponse.json()
            if (!oauthData.success) {
              throw new Error(oauthData.error?.message || 'Failed to get OAuth URL')
            }

            // Store the provider for use after OAuth redirect
            localStorage.setItem('nero-mpc-auth-provider', provider)

            // Redirect to OAuth provider
            window.location.href = oauthData.data.authUrl
            
            // Return promise that never resolves since we're redirecting
            return new Promise(() => {})
          } catch (error) {
            console.error('NERO MPC Auth connection error:', error)
            throw error
          }
        },

        async disconnect() {
          // Clear stored tokens and provider
          localStorage.removeItem('nero-mpc-auth-token')
          localStorage.removeItem('nero-mpc-auth-user')
          localStorage.removeItem('nero-mpc-auth-provider')
          globalVirtualMPCSigner = null // Clear global signer
        },

        async getAccounts() {
          const storedToken = localStorage.getItem('nero-mpc-auth-token')
          const storedUser = localStorage.getItem('nero-mpc-auth-user')

          if (!storedToken || !storedUser) {
            return []
          }

          try {
            const user = JSON.parse(storedUser)
            const provider = createJsonRpcProvider(chain.rpcUrls.default.http[0])
            const signer = new VirtualMPCSigner(walletConfig.apiBaseUrl, storedToken, provider, chain.id, user.walletAddress)
            globalVirtualMPCSigner = signer // Store globally for walletClientToSigner access
            const address = await signer.getAddress()
            return [address as `0x${string}`]
          } catch (error) {
            console.error('Failed to get accounts:', error)
            return []
          }
        },

        async getChainId() {
          return chain.id
        },

        async isAuthorized() {
          const storedToken = localStorage.getItem('nero-mpc-auth-token')
          const storedUser = localStorage.getItem('nero-mpc-auth-user')
          return !!(storedToken && storedUser)
        },

        async switchChain({ chainId }: { chainId: number }) {
          if (chainId === chain.id) {
            return chain
          }
          throw new Error(`Chain ${chainId} not supported`)
        },

        onAccountsChanged() {
          // NERO MPC Auth doesn't support account changes during session
        },

        onChainChanged() {
          // Will be handled by wagmi config
        },

        onConnect() {
          // Connection handled in connect method
        },

        onDisconnect() {
          // Clear stored tokens and provider
          localStorage.removeItem('nero-mpc-auth-token')
          localStorage.removeItem('nero-mpc-auth-user')
          localStorage.removeItem('nero-mpc-auth-provider')
          globalVirtualMPCSigner = null // Clear global signer
        },

        async getProvider() {
          const storedToken = localStorage.getItem('nero-mpc-auth-token')
          const storedUser = localStorage.getItem('nero-mpc-auth-user')

          if (!storedToken || !storedUser) {
            throw new Error('Not connected to NERO MPC Auth')
          }

          try {
            const user = JSON.parse(storedUser)
            const baseProvider = createJsonRpcProvider(chain.rpcUrls.default.http[0])
            const signer = new VirtualMPCSigner(walletConfig.apiBaseUrl, storedToken, baseProvider, chain.id, user.walletAddress)
            globalVirtualMPCSigner = signer // Store globally for walletClientToSigner access
            
            console.log('Creating NERO MPC Auth provider with Virtual Signer')
            
            // Create a custom transport-like object that includes our signer
            const customTransport = Object.assign(baseProvider, {
              getSigner: () => signer,
              _ethersSigner: signer, // Store for walletClientToSigner access
              // Add methods that wagmi transport might expect
              request: async (params: any) => {
                return await baseProvider.send(params.method, params.params || [])
              },
            })
            
            return customTransport
          } catch (error) {
            console.error('Failed to create provider:', error)
            throw new Error('Failed to create NERO MPC Auth provider')
          }
        },

        ..._walletDetails,
      }))
    },
  })
}
