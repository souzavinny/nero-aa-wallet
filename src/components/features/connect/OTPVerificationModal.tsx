import React, { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'

interface OTPVerificationModalProps {
  email: string
  onVerifyOTP: (code: string) => void
  onResendOTP: () => void
  onBack: () => void
  onCancel: () => void
  isLoading?: boolean
  isResending?: boolean
}

export const OTPVerificationModal: React.FC<OTPVerificationModalProps> = ({
  email,
  onVerifyOTP,
  onResendOTP,
  onBack,
  onCancel,
  isLoading = false,
  isResending = false,
}) => {
  const [isVisible, setIsVisible] = useState(false)
  const [code, setCode] = useState('')
  const [countdown, setCountdown] = useState(60)
  const [canResend, setCanResend] = useState(false)

  // Trigger animation after component mounts
  useEffect(() => {
    const timer = setTimeout(() => setIsVisible(true), 10)
    return () => clearTimeout(timer)
  }, [])

  // Countdown timer for resend
  useEffect(() => {
    if (countdown > 0) {
      const timer = setTimeout(() => setCountdown(countdown - 1), 1000)
      return () => clearTimeout(timer)
    } else {
      setCanResend(true)
    }
  }, [countdown])

  const handleOverlayClick = (e: React.MouseEvent) => {
    if (e.target === e.currentTarget) {
      onCancel()
    }
  }

  const handleVerifyOTP = () => {
    if (code.trim().length === 6 && !isLoading) {
      onVerifyOTP(code.trim())
    }
  }

  const handleResendOTP = () => {
    if (canResend && !isResending) {
      setCountdown(60)
      setCanResend(false)
      onResendOTP()
    }
  }

  const handleCodeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value.replace(/\D/g, '').slice(0, 6)
    setCode(value)
  }

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && code.length === 6) {
      handleVerifyOTP()
    }
  }

  const modalContent = (
    <div
      className={`fixed inset-0 bg-black flex items-center justify-center p-4 transition-all duration-300 ease-out ${
        isVisible ? 'bg-opacity-50' : 'bg-opacity-0'
      }`}
      style={{ zIndex: 2147483647 }}
      onClick={handleOverlayClick}
    >
      <div 
        className={`bg-white rounded-lg shadow-xl w-full max-w-sm transition-all duration-300 ease-out transform ${
          isVisible 
            ? 'scale-100 opacity-100 translate-y-0' 
            : 'scale-95 opacity-0 translate-y-4'
        }`}
      >
        <div className="p-6">
          {/* Header */}
          <div className="flex items-center justify-between mb-4">
            <button
              onClick={onBack}
              disabled={isLoading}
              className="p-1 text-gray-400 hover:text-gray-600 transition-colors disabled:opacity-50"
            >
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
              </svg>
            </button>
            <div className="flex-1 text-center">
              <h2 className="text-2xl font-semibold text-gray-900">
                Verify Code
              </h2>
              <p className="text-sm text-gray-600 mt-1">
                Enter the 6-digit code sent to
              </p>
              <p className="text-sm font-medium text-gray-800">
                {email}
              </p>
            </div>
            <button
              onClick={onCancel}
              disabled={isLoading}
              className="p-1 text-gray-400 hover:text-gray-600 transition-colors disabled:opacity-50"
            >
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          {/* OTP Input */}
          <div className="mb-6">
            <input
              type="text"
              value={code}
              onChange={handleCodeChange}
              onKeyPress={handleKeyPress}
              placeholder="123456"
              disabled={isLoading}
              maxLength={6}
              className="w-full px-4 py-3 text-center text-2xl tracking-widest border border-gray-300 rounded-lg placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent disabled:bg-gray-100 disabled:opacity-50"
            />
            <p className="text-xs text-gray-500 text-center mt-2">
              Enter the 6-digit verification code
            </p>
          </div>

          {/* Verify Button */}
          <button
            onClick={handleVerifyOTP}
            disabled={code.length !== 6 || isLoading}
            className="w-full px-4 py-3 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed mb-4"
          >
            {isLoading ? (
              <div className="flex items-center justify-center">
                <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                Verifying...
              </div>
            ) : (
              'Verify Code'
            )}
          </button>

          {/* Resend Section */}
          <div className="text-center">
            <p className="text-sm text-gray-600 mb-2">
              Didn't receive the code?
            </p>
            {canResend ? (
              <button
                onClick={handleResendOTP}
                disabled={isResending}
                className="text-sm text-blue-600 hover:text-blue-800 transition-colors disabled:opacity-50"
              >
                {isResending ? 'Sending...' : 'Resend code'}
              </button>
            ) : (
              <p className="text-sm text-gray-500">
                Resend in {countdown}s
              </p>
            )}
          </div>

          {/* Loading State */}
          {(isLoading || isResending) && (
            <div className="absolute inset-0 bg-white bg-opacity-90 flex items-center justify-center rounded-lg">
              <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-blue-600"></div>
              <span className="ml-2 text-sm text-gray-600">
                {isLoading ? 'Verifying code...' : 'Sending new code...'}
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  )

  return createPortal(modalContent, document.body)
}

export default OTPVerificationModal
