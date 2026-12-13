// WhatsApp > Diagnóstico de captura de números (LIDs → telefones reais).
//
// Dois endpoints — um read-only (status atual) e um action (varredura
// on-demand). Consumidos pela página WhatsApp > Números no painel pra que o
// operador veja na UI se o Store do NOWEB está habilitado e quantos chats
// ainda têm LID como telefone, e dispare a resolução sem logar no servidor.
import { Controller, Get, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { RequirePermissions } from '../../../shared/auth/permissions.decorator';
import { PERMISSIONS } from '../../../shared/permissions.constants';
import { LidDiagnostics, LidResolutionResult, WhatsappDataNormalizerService } from './whatsapp-data-normalizer.service';

@ApiTags('Comm — WhatsApp Diagnóstico')
@ApiBearerAuth()
@Controller('comm/whatsapp/connections/:id')
export class WhatsappDiagnosticsController {
  constructor(private readonly normalizer: WhatsappDataNormalizerService) {}

  @Get('lid-diagnostics')
  @RequirePermissions(PERMISSIONS.COMM_WHATSAPP_NUMBERS_READ)
  async diagnostics(@Param('id', ParseUUIDPipe) id: string): Promise<LidDiagnostics> {
    return this.normalizer.diagnoseConnection(id);
  }

  @Post('resolve-lids')
  @RequirePermissions(PERMISSIONS.COMM_WHATSAPP_NUMBERS_READ, PERMISSIONS.INTEGRATIONS_CONNECTIONS_WRITE)
  async resolve(@Param('id', ParseUUIDPipe) id: string): Promise<LidResolutionResult> {
    return this.normalizer.resolveConnectionNow(id);
  }
}
