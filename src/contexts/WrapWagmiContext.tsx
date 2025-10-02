import React, { createContext, useContext } from 'react'
import { getDefaultConfig } from '@rainbow-me/rainbowkit'
import { metaMaskWallet, bitgetWallet, gateWallet } from '@rainbow-me/rainbowkit/wallets'
import { defineChain } from 'viem'
import { http, WagmiProvider } from 'wagmi'
import { rainbowWeb3AuthConnector } from '@/config/rainbowWeb3authConnector'
import { neroMPCAuthConnector } from '@/config/neroMPCAuthConnector'
import { ConfigContext } from '@/contexts'

interface WrapWagmiContextProps {
  entryPoint?: string
  projectId?: string
  zIndex?: number
  children?: React.ReactNode
}

const WrapWagmiContext = createContext<WrapWagmiContextProps | undefined>(undefined)

export const WrapWagmiProvider: React.FC<WrapWagmiContextProps> = ({ children }) => {
  const config = useContext(ConfigContext)

  if (!config) {
    throw new Error('WrapWagmiProvider must be used within a ConfigProvider')
  }

  const {
    projectId,
    chainId,
    chainName,
    networkType,
    rpcUrl,
    explorerUrl,
    tokenName,
    tokenSymbol,
    tokenDecimals,
    walletName,
    walletLogo,
    uiConfig,
    loginConfig,
    clientId,
    walletBackground,
    neroMPCAuth,
    hasNeroMPCAuthConfig,
  } = config

  const neroChain = defineChain({
    id: chainId,
    name: chainName,
    network: chainName.toLowerCase(),
    nativeCurrency: {
      decimals: Number(tokenDecimals),
      name: tokenName,
      symbol: tokenSymbol,
    },
    rpcUrls: {
      default: {
        http: [rpcUrl],
      },
      public: {
        http: [rpcUrl],
      },
    },
    blockExplorers: {
      default: {
        name: 'NeroScan',
        url: explorerUrl,
      },
    },
  })

  const NEROWallet = rainbowWeb3AuthConnector({
    chain: neroChain,
    walletConfig: {
      name: walletName,
      networkType: networkType,
      logo: walletLogo,
      walletBackground,
      clientId,
      uiConfig: {
        ...uiConfig,
        uxMode: 'redirect',
        modalZIndex: '2147483647',
      },
      loginConfig,
    },
  })

  // NERO MPC Auth Wallet connector
  const NEROMPCWallet = neroMPCAuthConnector({
    chain: neroChain,
    walletConfig: {
      name: `${walletName} MPC`,
      logo: walletLogo,
      walletBackground,
      apiBaseUrl: neroMPCAuth?.apiBaseUrl || 'http://localhost:3000',
      redirectUri: neroMPCAuth?.redirectUri || 'http://localhost:5173/oauth-callback',
      uiConfig: {
        appName: neroMPCAuth?.uiConfig?.appName || uiConfig.appName,
        theme: {
          primary: neroMPCAuth?.uiConfig?.theme?.primary || uiConfig.theme.primary,
        },
      },
    },
  })

  const wagmiConfig = getDefaultConfig({
    appName: uiConfig.appName,
    projectId,
    chains: [neroChain],
    transports: {
      [neroChain.id]: http(),
    },
    wallets: [
      {
        groupName: 'Recommended',
        wallets: [
          ...(hasNeroMPCAuthConfig ? [NEROMPCWallet] : []),
          ...(config?.hasWeb3AuthConfig ? [NEROWallet] : []),
          metaMaskWallet,
          bitgetWallet,
          gateWallet,
        ],
      },
    ],
  })

  return <WagmiProvider config={wagmiConfig}>{children}</WagmiProvider>
}

export { WrapWagmiContext }
export type { WrapWagmiContextProps }
