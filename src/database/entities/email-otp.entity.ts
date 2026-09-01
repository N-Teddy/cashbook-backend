import { Entity, Column, Index } from 'typeorm';
import { BaseEntity } from './base.entity';
import { OtpType } from '../../common/enums/otp-type.enum';

export { OtpType };


@Entity('email_otps')
@Index('IDX_otp_email_type_active', ['email', 'type', 'isUsed'])
export class EmailOtpEntity extends BaseEntity {
  @Index()
  @Column({ type: 'varchar', length: 255 })
  email: string;

  @Column({ name: 'code_hash', type: 'varchar' })
  codeHash: string;

  @Column({ type: 'enum', enum: OtpType, default: OtpType.EMAIL_VERIFICATION })
  type: OtpType;

  @Column({ name: 'attempts_count', type: 'int', default: 0 })
  attemptsCount: number;

  @Column({ name: 'expires_at', type: 'timestamp with time zone' })
  expiresAt: Date;

  @Column({ name: 'is_used', type: 'boolean', default: false })
  isUsed: boolean;
}
