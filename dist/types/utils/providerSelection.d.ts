interface Provider {
    provider: string;
    displayName: string;
    description?: string;
}
/**
 * Shows a provider selection modal and returns a promise that resolves with the selected provider
 */
export declare const showProviderSelectionModal: (providers: Provider[]) => Promise<string>;
export {};
