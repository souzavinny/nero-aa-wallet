import * as React from 'react'
import { providers, Wallet } from 'ethers'
import { backendAuthService } from '@/services/backendAuth'

interface BackendSigner {
  signer: Wallet | undefined
  isLoading: boolean
  error: string | null
  isAuthenticated: boolean
}

/** Hook to get signer from backend service instead of Web3Auth */
export function useBackendSigner(): BackendSigner {
  const [signer, setSigner] = React.useState<Wallet | undefined>(undefined)
  const [isLoading, setIsLoading] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const [isAuthenticated, setIsAuthenticated] = React.useState(false)

  const createSignerFromPrivateKey = React.useCallback((privateKey: string, rpcUrl: string) => {
    try {
      const provider = new providers.JsonRpcProvider(rpcUrl)
      const wallet = new Wallet(privateKey, provider)
      return wallet
    } catch (error) {
      console.error('Failed to create signer from private key:', error)
      return undefined
    }
  }, [])

  const loadSigner = React.useCallback(async (rpcUrl?: string) => {
    if (!backendAuthService.isAuthenticated()) {
      setIsAuthenticated(false)
      setSigner(undefined)
      return
    }

    setIsLoading(true)
    setError(null)

    try {
      const signerData = await backendAuthService.getSigner()
      
      // Use provided RPC URL or default
      const defaultRpcUrl = rpcUrl || 'https://rpc-testnet.nerochain.io'
      const wallet = createSignerFromPrivateKey(signerData.privateKey, defaultRpcUrl)
      
      setIsAuthenticated(true)
      setSigner(wallet)
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to load signer'
      setError(errorMessage)
      setIsAuthenticated(false)
      setSigner(undefined)
    } finally {
      setIsLoading(false)
    }
  }, [createSignerFromPrivateKey])

  // Load signer on mount and auth state changes
  React.useEffect(() => {
    loadSigner()
  }, [loadSigner])

  // Check for OAuth callback
  React.useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search)
    const code = urlParams.get('code')
    const provider = urlParams.get('provider') || 'google'

    if (code) {
      // Complete OAuth flow
      backendAuthService.completeOAuth(code, provider)
        .then((authData) => {
          backendAuthService.saveUserInfo(authData.user)
          // Clear URL params
          window.history.replaceState({}, document.title, window.location.pathname)
          // Reload signer
          loadSigner()
        })
        .catch((error) => {
          console.error('OAuth completion failed:', error)
          setError('Authentication failed')
        })
    }
  }, [loadSigner])

  return {
    signer,
    isLoading,
    error,
    isAuthenticated
  }
} 