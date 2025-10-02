import * as React from 'react'
import { providers } from 'ethers'
import { useWalletClient } from 'wagmi'
import { getCurrentVirtualMPCSigner } from '@/config/neroMPCAuthConnector'

export function walletClientToSigner(walletClient: any) {
  const { account, chain, transport } = walletClient
  
  // Check if we have a global NERO MPC Auth signer
  const virtualSigner = getCurrentVirtualMPCSigner()
  if (virtualSigner) {
    console.log('Using NERO MPC Auth Virtual Signer from global store')
    return virtualSigner
  }
  
  // Check if this is a NERO MPC Auth connection with a custom signer in transport
  if (transport && transport._ethersSigner) {
    console.log('Using NERO MPC Auth Virtual Signer from transport')
    return transport._ethersSigner
  }
  
  // Fallback to standard Web3Provider signer
  const network = {
    chainId: chain.id,
    name: chain.name,
    ensAddress: chain.contracts?.ensRegistry?.address,
  }
  const provider = new providers.Web3Provider(transport, network)
  const signer = provider.getSigner(account.address)
  return signer
}

/** Hook to convert a viem Wallet Client to an ethers.js Signer. */
export function useEthersSigner({ chainId }: { chainId?: number } = {}) {
  const { data: walletClient } = useWalletClient({ chainId })
  return React.useMemo(
    () => (walletClient ? walletClientToSigner(walletClient) : undefined),
    [walletClient],
  )
}
