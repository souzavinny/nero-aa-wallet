interface SocialLoginStore {
  showModal?: () => Promise<any>
}

const socialLoginStore: SocialLoginStore = {}

export const setSocialLoginModal = (showModal: () => Promise<any>) => {
  socialLoginStore.showModal = showModal
}

export const triggerSocialLogin = (): Promise<any> => {
  if (!socialLoginStore.showModal) {
    throw new Error('Social login modal not initialized')
  }
  return socialLoginStore.showModal()
}

export default socialLoginStore 