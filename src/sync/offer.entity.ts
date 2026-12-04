import { Entity, Column, PrimaryColumn, CreateDateColumn } from 'typeorm';

@Entity('offers')
export class Offer {
  @PrimaryColumn({ type: 'varchar', length: 20 })
  id!: string;

  @Column({ name: 'crop_id' })
  cropId!: string;

  @Column({ name: 'buyer_email' })
  buyerEmail!: string;

  @Column({ name: 'company_name' })
  companyName!: string;

  @Column('decimal', { name: 'offered_price_per_kg' })
  offeredPricePerKg!: number;

  @Column('decimal', { name: 'requested_kg', nullable: true })
  requestedKg!: number | null;

  @Column({ default: 'Pending' })
  status!: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}
