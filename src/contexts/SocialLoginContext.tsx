import React, { createContext, useContext, useState, useCallback, useEffect } from 'react'
import { SocialLoginModal } from '@/components/features/auth/SocialLoginModal'
import { useSocialLogin } from '@/hooks/account/useSocialLogin'
import { setSocialLoginModal } from '@/services/socialLoginStore'

interface SocialLoginContextType {
  showModal: () => Promise<any>
}

const SocialLoginContext = createContext<SocialLoginContextType | undefined>(undefined)

export const useSocialLoginModal = () => {
  const context = useContext(SocialLoginContext)
  if (!context) {
    throw new Error('useSocialLoginModal must be used within SocialLoginProvider')
  }
  return context
}

interface SocialLoginProviderProps {
  children: React.ReactNode
}

export const SocialLoginProvider: React.FC<SocialLoginProviderProps> = ({ children }) => {
  const [pendingResolve, setPendingResolve] = useState<((value: any) => void) | null>(null)
  const [pendingReject, setPendingReject] = useState<((error: any) => void) | null>(null)
  
  const {
    isModalOpen,
    isLoading,
    error,
    openModal,
    closeModal,
    login
  } = useSocialLogin()

  const showModal = useCallback((): Promise<any> => {
    return new Promise((resolve, reject) => {
      setPendingResolve(() => resolve)
      setPendingReject(() => reject)
      openModal()
    })
  }, [openModal])

  // Register the showModal function globally
  useEffect(() => {
    setSocialLoginModal(showModal)
  }, [showModal])

  const handleLogin = useCallback(async (provider: 'google' | 'facebook') => {
    try {
      const result = await login(provider)
      if (pendingResolve) {
        pendingResolve(result)
        setPendingResolve(null)
        setPendingReject(null)
      }
    } catch (error) {
      if (pendingReject) {
        pendingReject(error)
        setPendingResolve(null)
        setPendingReject(null)
      }
    }
  }, [login, pendingResolve, pendingReject])

  const handleClose = useCallback(() => {
    closeModal()
    if (pendingReject) {
      pendingReject(new Error('User cancelled login'))
      setPendingResolve(null)
      setPendingReject(null)
    }
  }, [closeModal, pendingReject])

  return (
    <SocialLoginContext.Provider value={{ showModal }}>
      {children}
      <SocialLoginModal
        isOpen={isModalOpen}
        isLoading={isLoading}
        error={error}
        onClose={handleClose}
        onLogin={handleLogin}
      />
    </SocialLoginContext.Provider>
  )
} 