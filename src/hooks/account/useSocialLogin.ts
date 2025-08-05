import { useState, useCallback } from 'react'
import { backendAuthService } from '@/services/backendAuth'

export interface SocialLoginHook {
  isModalOpen: boolean
  isLoading: boolean
  error: string | null
  openModal: () => void
  closeModal: () => void
  login: (provider: 'google' | 'facebook') => Promise<{
    accounts: string[]
    user: any
    isNewUser: boolean
  }>
}

export const useSocialLogin = (): SocialLoginHook => {
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const openModal = useCallback(() => {
    setIsModalOpen(true)
    setError(null)
  }, [])

  const closeModal = useCallback(() => {
    setIsModalOpen(false)
    setError(null)
    setIsLoading(false)
  }, [])

  const login = useCallback(async (provider: 'google' | 'facebook') => {
    setIsLoading(true)
    setError(null)

    try {
      console.log('🚀 Starting social login for:', provider)
      const authData = await backendAuthService.performOAuth(provider)
      
      // Wallet address is now always available from signer in wallet object
      let walletAddress = authData.data.wallet?.signer?.address || 
                         authData.data.wallet?.walletAddress || 
                         authData.data.user.walletAddress
      
      if (!walletAddress) {
        console.error('❌ No wallet address available in login response')
        throw new Error('Login failed: No wallet address returned from backend')
      }
      
      setIsModalOpen(false)
      setIsLoading(false)
      
      console.log('✅ Social login successful:', {
        provider,
        walletAddress,
        isNewUser: !!authData.data.wallet.deviceShare
      })
      
      return {
        accounts: [walletAddress],
        user: authData.data.user,
        isNewUser: !!authData.data.wallet.deviceShare
      }
    } catch (error) {
      console.error('Social login failed:', error)
      const errorMessage = error instanceof Error ? error.message : 'Login failed'
      setError(errorMessage)
      setIsLoading(false)
      throw error
    }
  }, [])

  return {
    isModalOpen,
    isLoading,
    error,
    openModal,
    closeModal,
    login
  }
} 