import { Entity, Column, PrimaryColumn } from 'typeorm';

@Entity('payments')
export class Payment {
  @PrimaryColumn()
  id: string;

  @Column({ name: 'buyer_email' })
  buyerEmail: string;

  @Column({ name: 'company_name', nullable: true })
  companyName: string;

  @Column({ name: 'payment_type' })
  paymentType: string; // 'SUBSCRIPTION' | 'RESERVATION_FEE'

  @Column({ name: 'amount_kes', type: 'numeric' })
  amountKes: number;

  @Column({ default: 'MPESA' })
  method: string;

  @Column({ name: 'mpesa_receipt', nullable: true })
  mpesaReceipt: string;

  @Column({ name: 'phone_number', nullable: true })
  phoneNumber: string;

  @Column({ name: 'crop_id', nullable: true })
  cropId: string;

  @Column({ name: 'offer_id', nullable: true })
  offerId: string;

  @Column({ default: 'COMPLETED' })
  status: string;

  @Column({ name: 'expires_at', type: 'bigint', nullable: true })
  expiresAt: number | null;

  @Column({ name: 'created_at', type: 'bigint' })
  createdAt: number;
}
