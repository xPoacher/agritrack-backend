import { Entity, Column, PrimaryColumn, CreateDateColumn } from 'typeorm';

@Entity('farmers')
export class Farmer {
  @PrimaryColumn({ type: 'varchar', length: 20 })
  phone!: string;

  @Column()
  name!: string;

  @Column({ default: 'Unknown' })
  location!: string;

  @Column({ type: 'varchar', nullable: true })
  otpCode!: string | null;

  @Column({ type: 'bigint', nullable: true })
  otpExpiresAt!: string | null;

  @Column({ default: 0 })
  otpAttempts!: number;

  @CreateDateColumn()
  createdAt!: Date;
}