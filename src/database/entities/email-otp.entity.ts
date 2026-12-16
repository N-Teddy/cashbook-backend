import { Column, Entity, Index } from 'typeorm';
import { OtpType } from '../../common/enums/otp-type.enum';
import { BaseEntity } from './base.entity';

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

  /** What the code is for beyond its type, e.g. the profile id of a PIN reset. */
  @Column({ type: 'varchar', length: 64, nullable: true })
  subject?: string | null;

  @Column({ name: 'attempts_count', type: 'int', default: 0 })
  attemptsCount: number;

  @Column({ name: 'expires_at', type: 'timestamp with time zone' })
  expiresAt: Date;

  @Column({ name: 'is_used', type: 'boolean', default: false })
  isUsed: boolean;
}
