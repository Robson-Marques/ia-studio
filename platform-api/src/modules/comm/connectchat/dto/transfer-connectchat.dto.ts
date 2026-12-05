import { ApiProperty } from '@nestjs/swagger';
import { IsIn, IsString, Length } from 'class-validator';

// Alvo da transferência de uma conversa do ConnectChat: para um atendente (user),
// uma fila (queue) ou uma equipe (team). O id é curado pela própria UI (listas do
// atendimento), nunca digitado à mão.
export class TransferConnectchatDto {
  @ApiProperty({ enum: ['user', 'queue', 'team'] })
  @IsIn(['user', 'queue', 'team'])
  type!: 'user' | 'queue' | 'team';

  @ApiProperty({ minLength: 1, maxLength: 64 })
  @IsString()
  @Length(1, 64)
  id!: string;
}
