# 🚀 NERO MPC Auth Integration Guide

## 📋 Overview

This guide explains how to integrate the NERO Wallet with the NERO MPC Auth system to replace Web3Auth with a secure, self-hosted MPC-TSS solution.

## ✨ What's New

- **Enhanced Security**: No private key exposure - uses Virtual MPC-TSS for threshold cryptography
- **Self-Hosted**: No external dependencies on Web3Auth infrastructure  
- **Same UX**: Seamless social login experience (Google, Facebook, etc.)
- **ERC-4337 Compatible**: Full Account Abstraction support maintained

## 🔧 Setup Instructions

### 1. **Start the NERO MPC Auth API**

Make sure your NERO MPC Auth API is running:

```bash
cd /Users/marcussouza/Documents/Repositories/nero-mpc-auth
npm run dev
```

The API should be available at `http://localhost:3000`

### 2. **Configure Environment Variables**

Copy the example environment file:

```bash
cp env.nero-mpc-auth.example .env.local
```

Update `.env.local` with your configuration:

```env
# NERO MPC Auth API Configuration
VITE_NERO_MPC_AUTH_API_URL=http://localhost:3000
VITE_NERO_MPC_AUTH_REDIRECT_URI=http://localhost:5173/oauth-callback

# OAuth providers will be handled by the NERO MPC Auth API
# No need for Web3Auth client IDs when using NERO MPC Auth
```

### 3. **Wallet Configuration**

The integration is already configured in `nerowallet.config.ts`. Each chain config now includes:

```typescript
neroMPCAuth: {
  apiBaseUrl: import.meta.env.VITE_NERO_MPC_AUTH_API_URL ?? 'http://localhost:3000',
  redirectUri: import.meta.env.VITE_NERO_MPC_AUTH_REDIRECT_URI ?? 'http://localhost:5173/oauth-callback',
  uiConfig: {
    appName: 'NERO',
    theme: {
      primary: '#768729',
    },
  },
}
```

### 4. **OAuth Callback Handling**

The integration automatically handles OAuth callbacks. Make sure your redirect URI is correctly configured and accessible.

## 🎯 How It Works

### **Authentication Flow**

1. **User clicks connect** → RainbowKit modal shows "NERO wallet MPC" option
2. **OAuth redirect** → User authenticates with Google/Facebook/etc.
3. **Token exchange** → NERO MPC Auth API exchanges code for user info and generates wallet
4. **Virtual signer** → Wallet uses Virtual MPC Signer for all cryptographic operations
5. **Account creation** → Same SimpleAccount creation process as before

### **Key Differences from Web3Auth**

| Aspect | Web3Auth | NERO MPC Auth |
|--------|----------|---------------|
| **Private Keys** | Exposed to client | Never exposed (MPC-TSS) |
| **Infrastructure** | External dependency | Self-hosted |
| **Security Model** | Shamir's Secret Sharing | Virtual MPC-TSS |
| **Account Recovery** | Web3Auth manages | You control |
| **Provider Lock-in** | Yes | No |

### **Virtual MPC Signer**

The `VirtualMPCSigner` class provides ethers.js compatibility while delegating all cryptographic operations to the NERO MPC Auth API:

- `signMessage()` → Calls `/api/v1/wallet/sign-message`
- `signTransaction()` → Calls `/api/v1/wallet/sign-transaction`  
- `getAddress()` → Calls `/api/v1/wallet/smart-wallet-config`

## 🔍 Authentication Detection

The wallet automatically detects the authentication method:

```typescript
// In AccountManagerContext.tsx
if (connector.id === 'nero-mpc-auth') {
  return {
    method: 'nero-mpc-auth',
    userId: userInfo.id || userInfo.email,
    walletName: `NERO MPC (${userInfo.email})`,
  }
}
```

This enables proper storage isolation and user identification.

## 🛠 Development Testing

### **Testing the Integration**

1. **Start both services:**
   ```bash
   # Terminal 1: NERO MPC Auth API
   cd nero-mpc-auth && npm run dev
   
   # Terminal 2: NERO Wallet
   cd nero-aa-wallet && npm run dev
   ```

2. **Test the flow:**
   - Open wallet at `http://localhost:5173`
   - Click "Connect Wallet" 
   - Select "NERO wallet MPC"
   - Complete Google OAuth
   - Verify wallet creation and signing

### **Debugging**

Check browser console and network tab for:
- OAuth URL generation: `GET /api/v1/auth/oauth-url/google`
- Token exchange: `POST /api/v1/auth/social-login`
- Wallet config: `GET /api/v1/wallet/smart-wallet-config`
- Message signing: `POST /api/v1/wallet/sign-message`

## 🚨 Important Notes

### **OAuth Redirect URI**

Make sure your redirect URI exactly matches:
- Environment variable: `VITE_NERO_MPC_AUTH_REDIRECT_URI`
- API configuration: Your API's CORS settings
- Frontend routing: Your app should handle `/oauth-callback` route

### **CORS Configuration**

The NERO MPC Auth API must allow requests from your wallet's origin:

```env
# In nero-mpc-auth/.env
CORS_ORIGIN=http://localhost:5173
```

### **Token Storage**

Tokens are stored in localStorage:
- `nero-mpc-auth-token` - JWT access token
- `nero-mpc-auth-user` - User information

This data is automatically cleared on disconnect.

## 🔄 Migration from Web3Auth

If you have existing Web3Auth users, both systems can coexist:

1. **Parallel Operation**: Keep both connectors active during transition
2. **User Choice**: Let users choose between Web3Auth and NERO MPC Auth
3. **Gradual Migration**: Migrate users over time as they reconnect

The wallet's storage isolation ensures no conflicts between authentication methods.

## 🎉 Benefits

✅ **Enhanced Security** - No private key exposure  
✅ **Self-Sovereignty** - You control the infrastructure  
✅ **Cost Reduction** - No Web3Auth subscription fees  
✅ **Customization** - Full control over OAuth and UX  
✅ **Reliability** - No external service dependencies  
✅ **Compliance** - Better data control for regulations  

## 🆘 Troubleshooting

### **Common Issues**

1. **CORS Errors**: Check CORS_ORIGIN in API environment
2. **OAuth Callback Failed**: Verify redirect URI configuration
3. **Connection Loops**: Clear localStorage and try again
4. **API Unreachable**: Ensure NERO MPC Auth API is running
5. **Signing Failures**: Check JWT token validity and API logs

### **Support**

- Check API logs in terminal running `npm run dev`
- Use browser dev tools to inspect network requests
- Verify environment variables are loaded correctly
- Test API endpoints directly with curl/Postman

## 🚀 Production Deployment

For production deployment:

1. **Deploy NERO MPC Auth API** to your cloud provider
2. **Update environment variables** with production URLs
3. **Configure OAuth providers** with production redirect URIs
4. **Set up proper CORS** for your production domain
5. **Implement proper key management** for JWT secrets

The integration is now ready for use! 🎊
