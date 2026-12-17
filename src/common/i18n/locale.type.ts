import { ErrorCode } from '../constants/error-codes';
import { SuccessCode } from '../constants/success-codes';
import { OtpType } from '../enums/otp-type.enum';

export interface OtpEmailText {
  subject: string;
  title: string;
  actionText: string;
  /** Rendered unescaped: may hold <strong>. Never put user input here. */
  notice: string;
}

/** Record<Enum, string> makes a missing code or language key a compile error. */
export interface Locale {
  errors: Record<ErrorCode, string>;
  success: Record<SuccessCode, string>;
  email: {
    otp: Record<OtpType, OtpEmailText>;
    footer: string;
  };
}
