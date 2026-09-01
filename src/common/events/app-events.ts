export const APP_EVENTS = {
  USER_REGISTERED: 'user.registered',
  USER_LOGGED_IN: 'user.logged_in',
  PROFILE_CREATED: 'profile.created',
  SYNC_PUSHED: 'sync.pushed',
  SYNC_PULLED: 'sync.pulled',
  AUDIT_LOG: 'audit.log',
} as const;

export type AppEventName = typeof APP_EVENTS[keyof typeof APP_EVENTS];

export interface UserRegisteredEvent {
  userId: string;
  email: string;
  timestamp: Date;
}

export interface UserLoggedInEvent {
  userId: string;
  email: string;
  ipAddress?: string;
  timestamp: Date;
}

export interface ProfileCreatedEvent {
  profileId: string;
  userId: string;
  name: string;
  currency: string;
  timestamp: Date;
}

export interface SyncPushedEvent {
  userId: string;
  profileId: string;
  recordCount: number;
  entities: string[];
  timestamp: Date;
}

export interface SyncPulledEvent {
  userId: string;
  profileId: string;
  sinceTimestamp?: string;
  recordCount: number;
  timestamp: Date;
}

export interface AuditLogEvent {
  userId?: string;
  profileId?: string;
  action: string;
  resource: string;
  details?: any;
  timestamp: Date;
}
