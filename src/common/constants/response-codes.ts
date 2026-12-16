export type Severity = 'INFO' | 'WARNING' | 'ERROR' | 'CRITICAL';
export type NotificationStyle = 'success' | 'info' | 'warning' | 'error' | 'critical';

export interface SuccessDefinition {
  code: number;
  messageKey: string;
  defaultMessage: string;
  silent?: boolean;
  notificationStyle?: NotificationStyle;
}

export interface ErrorDefinition {
  code: number;
  messageKey: string;
  defaultMessage: string;
  severity?: Severity;
  status?: number;
  notificationStyle?: NotificationStyle;
}

export const RESPONSE_CODES = {
  // Generic Success Codes (1000 - 1049)
  SUCCESS: {
    code: 1000,
    messageKey: 'success.generic',
    defaultMessage: 'Operation completed successfully.',
    silent: true,
    notificationStyle: 'success' as const,
  },
  CREATED: {
    code: 1001,
    messageKey: 'success.created',
    defaultMessage: 'Resource created successfully.',
    notificationStyle: 'success' as const,
  },
  UPDATED: {
    code: 1002,
    messageKey: 'success.updated',
    defaultMessage: 'Resource updated successfully.',
    notificationStyle: 'success' as const,
  },
  DELETED: {
    code: 1003,
    messageKey: 'success.deleted',
    defaultMessage: 'Resource deleted successfully.',
    silent: true,
    notificationStyle: 'success' as const,
  },
  FETCHED: {
    code: 1004,
    messageKey: 'success.fetched',
    defaultMessage: 'Resources retrieved successfully.',
    silent: true,
    notificationStyle: 'info' as const,
  },

  // Generic Exception Codes (1050 - 1099)
  UNKNOWN_EXCEPTION: {
    code: 1050,
    messageKey: 'error.unknown',
    defaultMessage: 'An unexpected error occurred.',
    severity: 'CRITICAL' as const,
    notificationStyle: 'critical' as const,
  },
  INTERNAL_SERVER_ERROR: {
    code: 1051,
    messageKey: 'error.internal',
    defaultMessage: 'Internal server error.',
    severity: 'CRITICAL' as const,
    notificationStyle: 'critical' as const,
  },
  VALIDATION_ERROR: {
    code: 1052,
    messageKey: 'error.validation',
    defaultMessage: 'Validation error.',
    severity: 'WARNING' as const,
    notificationStyle: 'warning' as const,
  },
  BAD_REQUEST: {
    code: 1053,
    messageKey: 'error.badRequest',
    defaultMessage: 'Bad request.',
    severity: 'WARNING' as const,
    notificationStyle: 'warning' as const,
    status: 400,
  },
  NOT_FOUND: {
    code: 1054,
    messageKey: 'error.notFound',
    defaultMessage: 'Resource not found.',
    severity: 'ERROR' as const,
    notificationStyle: 'error' as const,
    status: 404,
  },
  CONFLICT: {
    code: 1055,
    messageKey: 'error.conflict',
    defaultMessage: 'This resource already exists.',
    severity: 'ERROR' as const,
    notificationStyle: 'error' as const,
    status: 409,
  },
  TOO_MANY_REQUESTS: {
    code: 1056,
    messageKey: 'error.tooManyRequests',
    defaultMessage: "You're moving too fast! Please slow down and try again in a moment.",
    severity: 'WARNING' as const,
    notificationStyle: 'warning' as const,
    status: 429,
  },

  // Auth & Security Codes (2000 - 2099)
  REGISTER_SUCCESS: {
    code: 2000,
    messageKey: 'success.register',
    defaultMessage: 'Registration successful.',
    notificationStyle: 'success' as const,
  },
  LOGIN_SUCCESS: {
    code: 2001,
    messageKey: 'success.login',
    defaultMessage: 'Login successful.',
    notificationStyle: 'success' as const,
  },
  TOKEN_REFRESH_SUCCESS: {
    code: 2002,
    messageKey: 'success.tokenRefresh',
    defaultMessage: 'Token refreshed successfully.',
    silent: true,
    notificationStyle: 'success' as const,
  },
  LOGOUT_SUCCESS: {
    code: 2003,
    messageKey: 'success.logout',
    defaultMessage: 'Logged out successfully.',
    silent: true,
    notificationStyle: 'success' as const,
  },
  OTP_RESEND_SUCCESS: {
    code: 2004,
    messageKey: 'success.otpResend',
    defaultMessage: 'A new OTP verification code has been sent to your email.',
    notificationStyle: 'success' as const,
  },
  UNAUTHORIZED: {
    code: 2050,
    messageKey: 'error.unauthorized',
    defaultMessage: 'Unauthorized access.',
    severity: 'ERROR' as const,
    notificationStyle: 'error' as const,
    status: 401,
  },
  INVALID_CREDENTIALS: {
    code: 2051,
    messageKey: 'error.invalidCredentials',
    defaultMessage: 'Invalid credentials.',
    severity: 'ERROR' as const,
    notificationStyle: 'error' as const,
    status: 401,
  },
  TOKEN_EXPIRED: {
    code: 2052,
    messageKey: 'error.tokenExpired',
    defaultMessage: 'Token has expired.',
    severity: 'ERROR' as const,
    notificationStyle: 'error' as const,
    status: 401,
  },
  FORBIDDEN_ACCESS: {
    code: 2053,
    messageKey: 'error.forbiddenAccess',
    defaultMessage: 'Access denied: Insufficient permissions.',
    severity: 'ERROR' as const,
    notificationStyle: 'error' as const,
    status: 403,
  },
  USER_NOT_FOUND: {
    code: 2054,
    messageKey: 'error.userNotFound',
    defaultMessage: 'User not found.',
    severity: 'ERROR' as const,
    notificationStyle: 'error' as const,
    status: 404,
  },
  USER_ALREADY_EXISTS: {
    code: 2055,
    messageKey: 'error.userAlreadyExists',
    defaultMessage: 'A user with this email already exists.',
    severity: 'WARNING' as const,
    notificationStyle: 'warning' as const,
    status: 409,
  },
  OAUTH_ACCOUNT_PASSWORD_MISSING: {
    code: 2056,
    messageKey: 'error.oauthAccountPasswordMissing',
    defaultMessage:
      'This account was created via Google Sign-In. Please sign in with Google or perform account linking.',
    severity: 'WARNING' as const,
    notificationStyle: 'warning' as const,
    status: 400,
  },
  CANNOT_CHANGE_OAUTH_PASSWORD: {
    code: 2057,
    messageKey: 'error.cannotChangeOauthPassword',
    defaultMessage:
      'Password cannot be changed because this account was created via Google Sign-In. Use Account Linking to set a password.',
    severity: 'WARNING' as const,
    notificationStyle: 'warning' as const,
    status: 400,
  },

  // Profiles Domain Codes (3000 - 3099)
  PROFILE_CREATED: {
    code: 3000,
    messageKey: 'success.profileCreated',
    defaultMessage: 'Profile created successfully.',
    notificationStyle: 'success' as const,
  },
  PROFILE_SWITCHED: {
    code: 3001,
    messageKey: 'success.profileSwitched',
    defaultMessage: 'Profile switched successfully.',
    notificationStyle: 'success' as const,
  },
  PIN_RESET_OTP_SENT: {
    code: 3004,
    messageKey: 'success.pinResetOtpSent',
    defaultMessage: 'Profile PIN reset code has been sent to your email.',
    notificationStyle: 'info' as const,
  },
  PIN_RESET_SUCCESS: {
    code: 3005,
    messageKey: 'success.pinResetSuccess',
    defaultMessage: 'Profile PIN reset successfully.',
    notificationStyle: 'success' as const,
  },
  PROFILE_NOT_FOUND: {
    code: 3050,
    messageKey: 'error.profileNotFound',
    defaultMessage: 'Profile not found.',
    severity: 'ERROR' as const,
    notificationStyle: 'error' as const,
    status: 404,
  },
  PROFILE_HEADER_MISSING: {
    code: 3051,
    messageKey: 'error.profileHeaderMissing',
    defaultMessage: 'The X-Profile-Id header is required for this operation.',
    severity: 'WARNING' as const,
    notificationStyle: 'warning' as const,
    status: 400,
  },
  PROFILE_ACCESS_DENIED: {
    code: 3052,
    messageKey: 'error.profileAccessDenied',
    defaultMessage: 'You do not have access to this profile.',
    severity: 'ERROR' as const,
    notificationStyle: 'error' as const,
    status: 403,
  },
  PROFILE_LOCKED: {
    code: 3053,
    messageKey: 'error.profileLocked',
    defaultMessage: 'This profile is locked. Enter its PIN to unlock it.',
    severity: 'WARNING' as const,
    notificationStyle: 'warning' as const,
    status: 423,
  },
  PIN_ATTEMPTS_EXCEEDED: {
    code: 3054,
    messageKey: 'error.pinAttemptsExceeded',
    defaultMessage: 'Too many incorrect PIN attempts. Try again later or reset your PIN by email.',
    severity: 'ERROR' as const,
    notificationStyle: 'error' as const,
    status: 429,
  },

  // Sync Engine Codes (4000 - 4099)
  SYNC_PUSH_SUCCESS: {
    code: 4000,
    messageKey: 'success.syncPush',
    defaultMessage: 'Push changes ingested successfully.',
    silent: true,
    notificationStyle: 'success' as const,
  },
  SYNC_PULL_SUCCESS: {
    code: 4001,
    messageKey: 'success.syncPull',
    defaultMessage: 'Pull changes retrieved successfully.',
    silent: true,
    notificationStyle: 'info' as const,
  },
  SYNC_CONFLICT: {
    code: 4050,
    messageKey: 'error.syncConflict',
    defaultMessage: 'Synchronization conflict detected.',
    severity: 'WARNING' as const,
    notificationStyle: 'warning' as const,
    status: 409,
  },

  // Accounts Domain Codes (5000 - 5099)
  ACCOUNT_NOT_FOUND: {
    code: 5050,
    messageKey: 'error.accountNotFound',
    defaultMessage: 'Account not found.',
    severity: 'ERROR' as const,
    notificationStyle: 'error' as const,
    status: 404,
  },
  ACCOUNT_CURRENCY_MISMATCH: {
    code: 5051,
    messageKey: 'error.accountCurrencyMismatch',
    defaultMessage: 'Account currency must match profile base currency.',
    severity: 'WARNING' as const,
    notificationStyle: 'warning' as const,
    status: 400,
  },
  ACCOUNT_DEFAULT_CANNOT_DELETE: {
    code: 5052,
    messageKey: 'error.accountDefaultCannotDelete',
    defaultMessage: 'Default account cannot be deleted or archived directly. Switch default first.',
    severity: 'WARNING' as const,
    notificationStyle: 'warning' as const,
    status: 400,
  },
  ACCOUNT_NON_ZERO_BALANCE_DELETE: {
    code: 5053,
    messageKey: 'error.accountNonZeroBalanceDelete',
    defaultMessage: 'Cannot delete an account with non-zero balance.',
    severity: 'WARNING' as const,
    notificationStyle: 'warning' as const,
    status: 400,
  },

  // Logical Funds Domain Codes (6000 - 6099)
  FUND_NOT_FOUND: {
    code: 6050,
    messageKey: 'error.fundNotFound',
    defaultMessage: 'Logical fund not found.',
    severity: 'ERROR' as const,
    notificationStyle: 'error' as const,
    status: 404,
  },
  FUND_DEFAULT_CANNOT_DELETE: {
    code: 6051,
    messageKey: 'error.fundDefaultCannotDelete',
    defaultMessage: 'Default fund cannot be archived or deleted directly.',
    severity: 'WARNING' as const,
    notificationStyle: 'warning' as const,
    status: 400,
  },
  FUND_NON_ZERO_BALANCE_ARCHIVE: {
    code: 6052,
    messageKey: 'error.fundNonZeroBalanceArchive',
    defaultMessage: 'Logical fund must have zero balance to be archived.',
    severity: 'WARNING' as const,
    notificationStyle: 'warning' as const,
    status: 400,
  },
  FUND_INSUFFICIENT_BALANCE: {
    code: 6053,
    messageKey: 'error.fundInsufficientBalance',
    defaultMessage: 'Insufficient balance in source logical fund for transfer.',
    severity: 'WARNING' as const,
    notificationStyle: 'warning' as const,
    status: 400,
  },

  // Shared Funds Domain Codes (7000 - 7099)
  SHARED_FUND_NOT_FOUND: {
    code: 7050,
    messageKey: 'error.sharedFundNotFound',
    defaultMessage: 'Shared fund not found.',
    severity: 'ERROR' as const,
    notificationStyle: 'error' as const,
    status: 404,
  },
  SHARED_FUND_IMMUTABLE_REFUNDABLE: {
    code: 7051,
    messageKey: 'error.sharedFundImmutableRefundable',
    defaultMessage: 'is_refundable property is locked upon creation and cannot be changed.',
    severity: 'WARNING' as const,
    notificationStyle: 'warning' as const,
    status: 400,
  },
  SHARED_FUND_NON_ZERO_CLOSURE: {
    code: 7052,
    messageKey: 'error.sharedFundNonZeroClosure',
    defaultMessage: 'Shared fund balance must be zero before closing.',
    severity: 'WARNING' as const,
    notificationStyle: 'warning' as const,
    status: 400,
  },
  SHARED_FUND_CLOSED_OR_CANCELLED: {
    code: 7053,
    messageKey: 'error.sharedFundClosedOrCancelled',
    defaultMessage:
      'Shared fund is closed or cancelled and cannot accept new contributions or withdrawals.',
    severity: 'WARNING' as const,
    notificationStyle: 'warning' as const,
    status: 400,
  },
  SHARED_FUND_TEMP_CONTRIBUTOR_NOT_FOUND: {
    code: 7054,
    messageKey: 'error.sharedFundTempContributorNotFound',
    defaultMessage: 'Temporary contributor not found.',
    severity: 'ERROR' as const,
    notificationStyle: 'error' as const,
    status: 404,
  },

  // Health & Database Codes (9000 - 9099)
  HEALTHY: {
    code: 9000,
    messageKey: 'success.healthy',
    defaultMessage: 'All backend systems operational.',
    silent: true,
    notificationStyle: 'success' as const,
  },
  DATABASE_UNAVAILABLE: {
    code: 9050,
    messageKey: 'error.databaseUnavailable',
    defaultMessage: 'Database connection unavailable.',
    severity: 'CRITICAL' as const,
    notificationStyle: 'critical' as const,
    status: 503,
  },
} as const;

export type ResponseCodeKey = keyof typeof RESPONSE_CODES;
export type ErrorCodeKey = keyof typeof RESPONSE_CODES;
