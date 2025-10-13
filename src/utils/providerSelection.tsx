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
        // Detect if input is phone number or email
        const isPhoneNumber = /^\+?[\d\s\-\(\)]{10,}$/.test(email.trim())
        
        let sendEndpoint: string
        let requestBody: any
        
        if (isPhoneNumber) {
          // Use phone API
          sendEndpoint = `${apiBaseUrl}/api/v1/auth/phone/send`
          requestBody = { phoneNumber: email.trim() }
        } else {
          // Use email API
          sendEndpoint = `${apiBaseUrl}/api/v1/auth/email/send`
          requestBody = { email: email.trim(), type: 'otp' }
        }

        console.log(`🔄 Sending ${isPhoneNumber ? 'SMS' : 'email'} OTP to:`, email.trim())
        
        // Send OTP request
        const response = await fetch(sendEndpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(requestBody),
        })

        if (!response.ok) {
          throw new Error(`Failed to send ${isPhoneNumber ? 'SMS' : 'email'} OTP`)
        }

        const data = await response.json()
        if (!data.success) {
          throw new Error(data.error?.message || `Failed to send ${isPhoneNumber ? 'SMS' : 'email'} OTP`)
        }

        console.log(`✅ ${isPhoneNumber ? 'SMS' : 'Email'} OTP sent successfully`)
        
        // Show OTP verification modal
        showOTPVerificationModal(email, apiBaseUrl, isPhoneNumber, resolve, reject, cleanup)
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
  contact: string, 
  apiBaseUrl: string,
  isPhoneNumber: boolean,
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
      let verifyEndpoint: string
      let requestBody: any
      
      if (isPhoneNumber) {
        // Use phone verify API
        verifyEndpoint = `${apiBaseUrl}/api/v1/auth/phone/verify`
        requestBody = { phoneNumber: contact, code }
      } else {
        // Use email verify API
        verifyEndpoint = `${apiBaseUrl}/api/v1/auth/email/verify`
        requestBody = { email: contact, code }
      }

      console.log(`🔄 Verifying ${isPhoneNumber ? 'SMS' : 'email'} OTP for:`, contact)
      
      const response = await fetch(verifyEndpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(requestBody),
      })

      if (!response.ok) {
        throw new Error(`Failed to verify ${isPhoneNumber ? 'SMS' : 'email'} OTP`)
      }

      const data = await response.json()
      if (!data.success) {
        throw new Error(data.error?.message || `Failed to verify ${isPhoneNumber ? 'SMS' : 'email'} OTP`)
      }

      console.log(`✅ ${isPhoneNumber ? 'SMS' : 'Email'} OTP verified successfully`)
      
      // Clean up and resolve with the actual auth data from the API
      otpCleanup() 
      cleanup()
      resolve(JSON.stringify({
        type: isPhoneNumber ? 'phone-otp' : 'email-otp',
        tokens: data.data.tokens,
        user: data.data.user,
        wallet: data.data.wallet,
        contact: contact
      }))
    } catch (error) {
      console.error('Error verifying OTP:', error)
      // Could show error message to user here
    }
  }

  const handleResendOTP = async () => {
    try {
      let sendEndpoint: string
      let requestBody: any
      
      if (isPhoneNumber) {
        // Use phone API
        sendEndpoint = `${apiBaseUrl}/api/v1/auth/phone/send`
        requestBody = { phoneNumber: contact }
      } else {
        // Use email API
        sendEndpoint = `${apiBaseUrl}/api/v1/auth/email/send`
        requestBody = { email: contact, type: 'otp' }
      }

      console.log(`🔄 Resending ${isPhoneNumber ? 'SMS' : 'email'} OTP to:`, contact)
      
      const response = await fetch(sendEndpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(requestBody),
      })

      if (!response.ok) {
        throw new Error(`Failed to resend ${isPhoneNumber ? 'SMS' : 'email'} OTP`)
      }

      const data = await response.json()
      if (!data.success) {
        throw new Error(data.error?.message || `Failed to resend ${isPhoneNumber ? 'SMS' : 'email'} OTP`)
      }

      console.log(`✅ ${isPhoneNumber ? 'SMS' : 'Email'} OTP resent successfully`)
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
      email={contact}
      onVerifyOTP={handleVerifyOTP}
      onResendOTP={handleResendOTP}
      onBack={handleBack}
      onCancel={handleCancel}
    />
  )
}
