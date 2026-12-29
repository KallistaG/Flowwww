(() => {
  // 0xFlow account sign-in is removed in this local build. Every feature is available
  // without signing in. This file keeps the global API that other scripts call.
  const LOCAL_ACCOUNT = {signedIn: true, via: 'local', name: 'This browser', email: 'local-browser', plan: 'pro', unlimited: true, discord: {available: false}};
  window.FlowGoogleSignIn = {
    refresh: async () => LOCAL_ACCOUNT,
    current: () => LOCAL_ACCOUNT,
    showSignInPopup: async () => true,
    syncDevice: async () => null,
    removeDevice: async () => null,
    signIn: async () => LOCAL_ACCOUNT,
    signInWithDiscord: async () => LOCAL_ACCOUNT,
    signOut: async () => LOCAL_ACCOUNT,
    renderCommunitySupport: () => {},
    affiliateAvailable: async () => false,
    openAffiliates: async () => {},
  };
})();
