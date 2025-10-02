import React from 'react'
import { createRoot } from 'react-dom/client'
import { ProviderSelectionModal, OTPVerificationModal } from '@/components/features/connect'

interface Provider {
  provider: string
  displayName: string
  description?: string
}

/**
 * Shows a provider selection modal and returns a promise that resolves with the selected provider
 */
export const showProviderSelectionModal = (providers: Provider[], apiBaseUrl: string = 'http://localhost:3000'): Promise<string> => {
  return new Promise((resolve, reject) => {
    // Create a container div
    const container = document.createElement('div')
    document.body.appendChild(container)

    const root = createRoot(container)

    const handleSelectProvider = (provider: string) => {
      cleanup()
      resolve(provider)
    }

    const handleEmailOTP = async (email: string) => {
      try {
        // Send OTP request
        const response = await fetch(`${apiBaseUrl}/api/v1/auth/email/send`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            email,
            type: 'otp'
          }),
        })

        if (!response.ok) {
          throw new Error('Failed to send OTP')
        }

        const data = await response.json()
        if (!data.success) {
          throw new Error(data.error?.message || 'Failed to send OTP')
        }

        // Show OTP verification modal
        showOTPVerificationModal(email, apiBaseUrl, resolve, reject, cleanup)
      } catch (error) {
        console.error('Error sending OTP:', error)
        // Could show error message to user here
      }
    }

    const handleCancel = () => {
      cleanup()
      reject(new Error('Provider selection cancelled'))
    }

    const cleanup = () => {
      root.unmount()
      document.body.removeChild(container)
    }

    // Render the modal
    root.render(
      <ProviderSelectionModal
        providers={providers}
        onSelectProvider={handleSelectProvider}
        onEmailOTP={handleEmailOTP}
        onCancel={handleCancel}
      />
    )
  })
}

/**
 * Shows OTP verification modal
 */
const showOTPVerificationModal = (
  email: string, 
  apiBaseUrl: string,
  resolve: (value: string) => void, 
  reject: (reason?: any) => void,
  cleanup: () => void
) => {
  // Create a new container for OTP modal
  const otpContainer = document.createElement('div')
  document.body.appendChild(otpContainer)

  const otpRoot = createRoot(otpContainer)

  const handleVerifyOTP = async (code: string) => {
    try {
      const response = await fetch(`${apiBaseUrl}/api/v1/auth/email/verify`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          email,
          code
        }),
      })

      if (!response.ok) {
        throw new Error('Failed to verify OTP')
      }

      const data = await response.json()
      if (!data.success) {
        throw new Error(data.error?.message || 'Failed to verify OTP')
      }

      // Clean up and resolve with email OTP success
      otpCleanup()
      cleanup()
      resolve('email-otp')
    } catch (error) {
      console.error('Error verifying OTP:', error)
      // Could show error message to user here
    }
  }

  const handleResendOTP = async () => {
    try {
      const response = await fetch(`${apiBaseUrl}/api/v1/auth/email/send`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          email,
          type: 'otp'
        }),
      })

      if (!response.ok) {
        throw new Error('Failed to resend OTP')
      }

      const data = await response.json()
      if (!data.success) {
        throw new Error(data.error?.message || 'Failed to resend OTP')
      } 
    } catch (error) {
      console.error('Error resending OTP:', error)
    }
  }

  const handleBack = () => {
    // Go back to provider selection
    otpCleanup()
    // Re-show provider selection modal (recursive call)
    showProviderSelectionModal([], apiBaseUrl).then(resolve).catch(reject)
  }

  const handleCancel = () => {
    otpCleanup()
    cleanup()
    reject(new Error('OTP verification cancelled'))
  }

  const otpCleanup = () => {
    otpRoot.unmount()
    document.body.removeChild(otpContainer)
  }

  otpRoot.render(
    <OTPVerificationModal
      email={email}
      onVerifyOTP={handleVerifyOTP}
      onResendOTP={handleResendOTP}
      onBack={handleBack}
      onCancel={handleCancel}
    />
  )
}
