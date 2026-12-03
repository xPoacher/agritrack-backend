import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn } from 'typeorm';

@Entity('buyers')
export class Buyer {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ unique: true })
  email!: string;

  @Column()
  password!: string;

  @Column()
  companyName!: string;

  @Column({ default: false })
  isVerified!: boolean;

  @Column({ default: 'buyer' })
  role!: string;

  @Column({ type: 'varchar', nullable: true })
  verificationCode!: string | null;

  @Column({ type: 'bigint', nullable: true })
  codeExpiresAt!: string | null;

  @CreateDateColumn()
  createdAt!: Date;
}