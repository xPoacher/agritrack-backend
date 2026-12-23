import { Entity, Column, PrimaryColumn } from 'typeorm';

@Entity('support_tickets')
export class SupportTicket {
  @PrimaryColumn()
  id: string;

  @Column({ name: 'reporter_email' })
  reporterEmail: string;

  @Column({ name: 'company_name', nullable: true })
  companyName: string;

  @Column()
  category: string;

  @Column()
  subject: string;

  @Column({ type: 'text' })
  description: string;

  @Column({ default: 'Medium' })
  severity: string;

  @Column({ default: 'Open' })
  status: string;

  @Column({ name: 'created_at', type: 'bigint' })
  createdAt: number;
}
