import { Column, Entity, JoinColumn, OneToOne, PrimaryColumn } from 'typeorm';

import { User } from './User';

@Entity()
export class ExternalIdentity {
  @PrimaryColumn() issuer!: string;
  @PrimaryColumn() subject!: string;
  @Column() username!: string;
  @OneToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'username' })
  user!: User;
}
