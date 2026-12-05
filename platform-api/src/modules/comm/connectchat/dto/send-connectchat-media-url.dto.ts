import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, IsUrl, Length, MaxLength } from 'class-validator';

// Enviar mídia por endereço público no ConnectChat — espelha o modal do WhatsApp.
// O servidor baixa a URL e manda pelo MESMO caminho do anexo (sendAttachment).
export class SendConnectchatMediaUrlDto {
  @ApiProperty({ enum: ['IMAGE', 'DOCUMENT', 'AUDIO', 'VIDEO'] })
  @IsIn(['IMAGE', 'DOCUMENT', 'AUDIO', 'VIDEO'])
  kind!: 'IMAGE' | 'DOCUMENT' | 'AUDIO' | 'VIDEO';

  @ApiProperty({ description: 'Endereço público http(s) da mídia' })
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true })
  @MaxLength(2048)
  url!: string;

  @ApiPropertyOptional({ maxLength: 4000 })
  @IsOptional()
  @IsString()
  @Length(0, 4000)
  caption?: string;
}
