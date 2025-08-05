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

    // Check if user can actually sign (has device share)
    if (!backendAuthService.canSign()) {
      console.log('⏸️ User authenticated but cannot sign yet (no device share)')
      setIsAuthenticated(true)
      setSigner(undefined)
      setError('Device share not available. Please complete login flow.')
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
      console.log('✅ Signer loaded successfully')
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to load signer'
      console.error('❌ Failed to load signer:', errorMessage)
      setError(errorMessage)
      setIsAuthenticated(true) // Still authenticated, just can't sign
      setSigner(undefined)
    } finally {
      setIsLoading(false)
    }
  }, [createSignerFromPrivateKey])

  // Load signer on mount and auth state changes
  React.useEffect(() => {
    loadSigner()
  }, [loadSigner])

  // Auto-load signer when authentication or device share state changes
  React.useEffect(() => {
    const interval = setInterval(() => {
      const wasAuthenticated = isAuthenticated
      const nowAuthenticated = backendAuthService.isAuthenticated()
      const canSign = backendAuthService.canSign()
      const hasSigner = !!signer
      
      // Only reload if state changed meaningfully
      if (!wasAuthenticated && nowAuthenticated) {
        console.log('🔄 User authenticated, attempting to load signer...')
        loadSigner()
      } else if (nowAuthenticated && !hasSigner && canSign) {
        console.log('🔄 User can sign but no signer yet, attempting to load...')
        loadSigner()
      }
    }, 5000) // Check every 5 seconds instead of every second

    return () => clearInterval(interval)
  }, [isAuthenticated, signer, loadSigner])

  return {
    signer,
    isLoading,
    error,
    isAuthenticated
  }
} 