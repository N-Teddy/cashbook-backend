export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

export interface AuthResponse {
  user: {
    id: string;
    email: string;
    providers: string[];
    emailVerified: boolean;
    profileCompleted: boolean;
  };
  tokens?: AuthTokens;
  hasProfiles: boolean;
  hasAccounts?: boolean;
  defaultProfileId?: string;
  requiresOtp?: boolean;
}
