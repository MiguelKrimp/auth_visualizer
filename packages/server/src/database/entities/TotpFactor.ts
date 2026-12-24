import { Column, Entity, JoinColumn, OneToOne, PrimaryColumn } from 'typeorm';

import { User } from './User';

@Entity()
export class TotpFactor {
  @PrimaryColumn() username!: string;
  @OneToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'username' })
  user!: User;
  @Column() encrypted!: string;
  @Column() lastStep!: number;
  @Column() registration!: string;
}
