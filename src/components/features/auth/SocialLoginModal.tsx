import React from 'react'
import { backendAuthService } from '@/services/backendAuth'

interface SocialLoginModalProps {
  isOpen: boolean
  onClose: () => void
}

export const SocialLoginModal: React.FC<SocialLoginModalProps> = ({ isOpen, onClose }) => {
  if (!isOpen) return null

  const handleSocialLogin = (provider: 'google' | 'facebook') => {
    const authUrl = backendAuthService.initiateOAuth(provider)
    window.location.href = authUrl
  }

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg p-6 max-w-sm w-full mx-4">
        <div className="flex justify-between items-center mb-4">
          <h2 className="text-xl font-semibold">Connect to NERO</h2>
          <button 
            onClick={onClose}
            className="text-gray-500 hover:text-gray-700"
          >
            ✕
          </button>
        </div>
        
        <div className="space-y-3">
          <button
            onClick={() => handleSocialLogin('google')}
            className="w-full flex items-center justify-center gap-3 px-4 py-3 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
          >
            <span className="text-lg">🔍</span>
            Continue with Google
          </button>
          
          <button
            onClick={() => handleSocialLogin('facebook')}
            className="w-full flex items-center justify-center gap-3 px-4 py-3 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
          >
            <span className="text-lg">📘</span>
            Continue with Facebook
          </button>
        </div>
        
        <p className="text-xs text-gray-500 mt-4 text-center">
          By continuing, you agree to NERO's Terms of Service and Privacy Policy
        </p>
      </div>
    </div>
  )
} 