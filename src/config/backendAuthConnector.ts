import { Wallet, WalletDetailsParams } from '@rainbow-me/rainbowkit'
import { Chain } from 'viem'
import { createConnector } from 'wagmi'
import { backendAuthService } from '@/services/backendAuth'
import { triggerSocialLogin } from '@/services/socialLoginStore'

interface BackendAuthConfig {
  chain: Chain
  walletConfig: {
    name: string
    logo: string
    walletBackground: string
  }
}

type WalletFunction = () => Wallet

export const backendAuthConnector = ({
  chain,
  walletConfig,
}: BackendAuthConfig): WalletFunction => {
  return () => ({
    id: 'nero-backend-auth',
    name: walletConfig.name,
    rdns: 'nero.backend.auth',
    iconUrl: walletConfig.logo,
    iconBackground: walletConfig.walletBackground,
    installed: true,
    downloadUrls: {},
    createConnector: (walletDetails: WalletDetailsParams) => {
      return createConnector((config) => ({
        id: 'nero-backend-auth',
        name: walletConfig.name,
        type: 'injected',
        
        async connect() {
          // Check if already authenticated
          if (backendAuthService.isAuthenticated()) {
            try {
              const signerData = await backendAuthService.getSigner()
              return {
                accounts: [signerData.address as `0x${string}`],
                chainId: chain.id,
              }
            } catch (error) {
              console.error('Failed to connect with existing auth:', error)
            }
          }

          // Show social login modal
          try {
            const result = await triggerSocialLogin()
            return {
              accounts: [result.accounts[0] as `0x${string}`],
              chainId: chain.id,
            }
          } catch (error) {
            console.error('Social login failed:', error)
            throw new Error('Authentication failed')
          }
        },

        async disconnect() {
          backendAuthService.logout()
        },

        async getAccounts() {
          if (!backendAuthService.isAuthenticated()) {
            return []
          }
          
          try {
            const signerData = await backendAuthService.getSigner()
            return [signerData.address as `0x${string}`]
          } catch (error) {
            console.error('Failed to get accounts:', error)
            return []
          }
        },

        async getChainId() {
          return chain.id
        },

        async isAuthorized() {
          return backendAuthService.isAuthenticated()
        },

        async switchChain() {
          throw new Error('Chain switching not supported')
        },

        onAccountsChanged() {
          // Implementation for account changes
        },

        onChainChanged() {
          // Implementation for chain changes
        },

        onDisconnect() {
          backendAuthService.logout()
        },

        async getProvider() {
          if (!backendAuthService.isAuthenticated()) {
            throw new Error('Not authenticated')
          }

          const signerData = await backendAuthService.getSigner()
          
          // Create a minimal provider interface
          return {
            request: async (request: { method: string; params?: any[] }) => {
              if (request.method === 'eth_accounts') {
                return [signerData.address]
              }
              if (request.method === 'eth_chainId') {
                return `0x${chain.id.toString(16)}`
              }
              throw new Error(`Method ${request.method} not supported`)
            },
            on: () => {},
            removeListener: () => {},
          }
        },
        ...walletDetails,
      }))
    },
  })
} 