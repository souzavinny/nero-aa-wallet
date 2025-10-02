import { Wallet } from '@rainbow-me/rainbowkit';
import { Chain } from 'viem';
interface NEROAuthConfig {
    chain: Chain;
    walletConfig: {
        name: string;
        logo: string;
        walletBackground: string;
        apiBaseUrl: string;
        redirectUri: string;
        uiConfig: {
            appName: string;
            theme: {
                primary: string;
            };
        };
    };
}
declare class VirtualMPCSigner {
    private apiBaseUrl;
    private accessToken;
    private cachedAddress?;
    private chainId;
    provider: any;
    readonly _isSigner: boolean;
    readonly _isProvider: boolean;
    constructor(apiBaseUrl: string, accessToken: string, provider: any, chainId: number, address?: string);
    getAddress(): Promise<string>;
    signMessage(message: string | Uint8Array): Promise<string>;
    signTransaction(transaction: any): Promise<string>;
    sendTransaction(transaction: any): Promise<any>;
    connect(providerOrSigner: any): VirtualMPCSigner;
    getChainId(): Promise<number>;
    getBalance(): Promise<any>;
    getTransactionCount(): Promise<number>;
    estimateGas(transaction: any): Promise<any>;
    call(transaction: any): Promise<string>;
    resolveName(name: string): Promise<string | null>;
    signTypedData(domain: any, types: Record<string, any[]>, value: Record<string, any>): Promise<string>;
    _signTypedData(domain: any, types: Record<string, any[]>, value: Record<string, any>): Promise<string>;
    checkTransaction(transaction: any): any;
    populateTransaction(transaction: any): Promise<any>;
    _checkProvider(operation?: string): void;
    get address(): Promise<string>;
    isSigner(value: any): value is VirtualMPCSigner;
    static isSigner(value: any): value is VirtualMPCSigner;
    connectUnchecked(): VirtualMPCSigner;
    getNetwork(): Promise<any>;
    getGasPrice(): Promise<any>;
    getFeeData(): Promise<any>;
    getCode(addressOrName: string, blockTag?: any): Promise<string>;
    getStorageAt(addressOrName: string, position: any, blockTag?: any): Promise<string>;
    _computeAddress(): Promise<string>;
    _fail(message: string, operation: string): never;
}
export declare function getCurrentVirtualMPCSigner(): VirtualMPCSigner | null;
type WalletFunction = () => Wallet;
export declare const neroMPCAuthConnector: ({ chain, walletConfig, }: NEROAuthConfig) => WalletFunction;
export {};
