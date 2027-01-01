export type ServiceErrorCode = 
  | 'VALIDATION_ERROR' 
  | 'UNAUTHORIZED' 
  | 'FORBIDDEN' 
  | 'NOT_FOUND' 
  | 'DATABASE_ERROR' 
  | 'UNKNOWN_ERROR' 
  | 'INVALID_CREDENTIALS' 
  | 'PAYMENT_REQUIRED' 
  | 'INVALID_PASSWORD' 
  | 'INVALID_COUPON' 
  | 'MIN_ORDER_NOT_MET' 
  | 'COUPON_NOT_STARTED' 
  | 'COUPON_EXPIRED' 
  | 'USAGE_LIMIT_EXCEEDED'
  | 'PASSWORD_UPDATE_FAILED'
  | 'INVALID_TOKEN'
  | 'INACTIVE_TABLE'
  | 'INACTIVE_BRANCH'
  | 'INSUFFICIENT_STOCK'
  | 'AUTH_ERROR'
  | 'NO_BRANCH'
  | 'CREATE_FAILED'
  | 'ORDER_REJECTED';

export type ServiceError = {
  code: ServiceErrorCode;
  message: string;
  details?: unknown;
};

export type ServiceResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: ServiceError };
