import { BadRequestException, Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, Req, Res, StreamableFile } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../../shared/auth/current-user.decorator';
import { AuthenticatedUser } from '../../../shared/auth/auth.types';
import { RequirePermissions } from '../../../shared/auth/permissions.decorator';
import { Auditable } from '../../../shared/audit/auditable.decorator';
import { PERMISSIONS } from '../../../shared/permissions.constants';
import { ConnectchatInboxService } from './connectchat-inbox.service';
import { ConnectchatAttendanceService } from './connectchat-attendance.service';
import { TransferConnectchatDto } from './dto/transfer-connectchat.dto';
import { AckConnectchatReceiptDto } from './dto/ack-connectchat-receipt.dto';
import { EditConnectchatMessageDto } from './dto/edit-connectchat-message.dto';
import { SendConnectchatMessageDto } from './dto/send-connectchat-message.dto';
import { SendConnectchatMediaUrlDto } from './dto/send-connectchat-media-url.dto';
import { RequestConnectchatCustomerLinkDto } from './dto/request-connectchat-customer-link.dto';
import { CompleteConnectchatCustomerLinkDto } from './dto/complete-connectchat-customer-link.dto';
import { SetConnectchatTypingDto } from './dto/set-connectchat-typing.dto';
import type { FastifyReply, FastifyRequest } from 'fastify';

@ApiTags('Comm — ConnectChat')
@ApiBearerAuth()
@Controller('comm/connectchat')
export class ConnectchatInboxController {
  constructor(
    private readonly inbox: ConnectchatInboxService,
    private readonly attendance: ConnectchatAttendanceService,
  ) {}

  @Get('health')
  @RequirePermissions(PERMISSIONS.COMM_CONNECTCHAT_READ)
  @ApiOperation({ summary: 'Verifica a comunicação do backend com o ConnectChat' })
  health() { return this.inbox.health(); }

  @Get('conversations')
  @RequirePermissions(PERMISSIONS.COMM_CONNECTCHAT_READ)
  listConversations(@CurrentUser() user: AuthenticatedUser) { return this.inbox.listConversations(user); }

  @Post('conversations/:conversationId/viewed')
  @RequirePermissions(PERMISSIONS.COMM_CONNECTCHAT_READ)
  viewed(@CurrentUser() user: AuthenticatedUser, @Param('conversationId', new ParseUUIDPipe()) conversationId: string, @Body() dto: AckConnectchatReceiptDto) {
    return this.inbox.markViewed(user, conversationId, dto.sequence);
  }

  // ─── Atendimento (atribuição) — espelha as ações do WhatsApp ─────────────
  @Post('conversations/:conversationId/claim')
  @RequirePermissions(PERMISSIONS.COMM_CONNECTCHAT_WRITE)
  @Auditable({ action: 'comm.connectchat.attendance.claim', entityType: 'ConnectchatConversation', extractEntityId: (args) => args[1] as string })
  claim(@CurrentUser() user: AuthenticatedUser, @Param('conversationId') conversationId: string) {
    return this.attendance.claim(conversationId, user.sub);
  }

  @Post('conversations/:conversationId/release')
  @RequirePermissions(PERMISSIONS.COMM_CONNECTCHAT_WRITE)
  @Auditable({ action: 'comm.connectchat.attendance.release', entityType: 'ConnectchatConversation', extractEntityId: (args) => args[1] as string })
  release(@CurrentUser() user: AuthenticatedUser, @Param('conversationId') conversationId: string) {
    return this.attendance.release(conversationId, user.sub);
  }

  @Get('conversations/:conversationId/timeline')
  @RequirePermissions(PERMISSIONS.COMM_CONNECTCHAT_READ)
  @ApiOperation({ summary: 'Histórico de atendimento da conversa (assumir/transferir/encerrar)' })
  timeline(@Param('conversationId') conversationId: string) {
    return this.attendance.timeline(conversationId);
  }

  @Post('conversations/:conversationId/transfer')
  @RequirePermissions(PERMISSIONS.COMM_CONNECTCHAT_WRITE)
  @Auditable({ action: 'comm.connectchat.attendance.transfer', entityType: 'ConnectchatConversation', extractEntityId: (args) => args[0] as string })
  transfer(
    @CurrentUser() user: AuthenticatedUser,
    @Param('conversationId') conversationId: string,
    @Body() dto: TransferConnectchatDto,
  ) {
    return this.attendance.transfer(conversationId, { type: dto.type, id: dto.id }, user.sub);
  }

  @Post('conversations/:conversationId/close')
  @RequirePermissions(PERMISSIONS.COMM_CONNECTCHAT_WRITE)
  @Auditable({ action: 'comm.connectchat.attendance.close', entityType: 'ConnectchatConversation', extractEntityId: (args) => args[1] as string })
  close(@CurrentUser() user: AuthenticatedUser, @Param('conversationId') conversationId: string) {
    return this.attendance.close(conversationId, user.sub);
  }

  @Post('conversations/:conversationId/reopen')
  @RequirePermissions(PERMISSIONS.COMM_CONNECTCHAT_WRITE)
  @Auditable({ action: 'comm.connectchat.attendance.reopen', entityType: 'ConnectchatConversation', extractEntityId: (args) => args[1] as string })
  reopen(@CurrentUser() user: AuthenticatedUser, @Param('conversationId') conversationId: string) {
    return this.attendance.reopen(conversationId, user.sub);
  }

  @Post('conversations/:conversationId/customer-link-requests')
  @RequirePermissions(PERMISSIONS.COMM_CONNECTCHAT_LINK_CUSTOMER)
  @Auditable({ action: 'comm.connectchat.customer_link.request', entityType: 'ConnectchatConversation', extractEntityId: (args) => args[1] as string })
  requestCustomerLink(
    @CurrentUser() user: AuthenticatedUser,
    @Param('conversationId', new ParseUUIDPipe()) conversationId: string,
    @Body() dto: RequestConnectchatCustomerLinkDto,
  ) {
    return this.inbox.requestCustomerLink(user, conversationId, dto.customerId);
  }

  @Post('conversations/:conversationId/customer-unlink')
  @RequirePermissions(PERMISSIONS.COMM_CONNECTCHAT_LINK_CUSTOMER)
  @Auditable({ action: 'comm.connectchat.customer_link.disconnect', entityType: 'ConnectchatConversation', extractEntityId: (args) => args[1] as string })
  unlinkCustomer(
    @CurrentUser() user: AuthenticatedUser,
    @Param('conversationId', new ParseUUIDPipe()) conversationId: string,
  ) {
    return this.inbox.unlinkCustomer(user, conversationId);
  }

  @Post('conversations/:conversationId/customer-link-requests/complete')
  @RequirePermissions(PERMISSIONS.COMM_CONNECTCHAT_LINK_CUSTOMER)
  @Auditable({ action: 'comm.connectchat.customer_link.complete', entityType: 'ConnectchatConversation', extractEntityId: (args) => args[1] as string })
  completeCustomerLink(
    @CurrentUser() user: AuthenticatedUser,
    @Param('conversationId', new ParseUUIDPipe()) conversationId: string,
    @Body() dto: CompleteConnectchatCustomerLinkDto,
  ) {
    return this.inbox.completeCustomerLink(user, conversationId, dto.requestId);
  }

  @Get('conversations/:conversationId/messages')
  @RequirePermissions(PERMISSIONS.COMM_CONNECTCHAT_READ)
  listMessages(
    @Param('conversationId', new ParseUUIDPipe()) conversationId: string,
    @Query('after_sequence') afterSequence?: string,
    @Query('limit') limit?: string,
  ) {
    return this.inbox.getMessages(conversationId, afterSequence, limit ? Number(limit) : undefined);
  }

  @Get('conversations/:conversationId/transcript.pdf')
  @RequirePermissions(PERMISSIONS.COMM_CONNECTCHAT_READ)
  async transcript(@Param('conversationId', new ParseUUIDPipe()) conversationId: string) {
    const data = await this.inbox.exportTranscript(conversationId);
    return new StreamableFile(data, { type: 'application/pdf', disposition: `attachment; filename="conversa-${conversationId}.pdf"` });
  }

  @Post('conversations/:conversationId/messages')
  @RequirePermissions(PERMISSIONS.COMM_CONNECTCHAT_WRITE)
  send(
    @CurrentUser() user: AuthenticatedUser,
    @Param('conversationId', new ParseUUIDPipe()) conversationId: string,
    @Body() dto: SendConnectchatMessageDto,
  ) {
    return this.inbox.send(user, { conversationId, ...dto });
  }

  @Post('conversations/:conversationId/media-url')
  @RequirePermissions(PERMISSIONS.COMM_CONNECTCHAT_WRITE)
  @Auditable({ action: 'comm.connectchat.media_url.create', entityType: 'ConnectchatConversation', extractEntityId: (args) => args[1] as string })
  @ApiOperation({ summary: 'Envia mídia por endereço público (o servidor baixa a URL e manda pela Central)' })
  sendMediaUrl(
    @CurrentUser() user: AuthenticatedUser,
    @Param('conversationId', new ParseUUIDPipe()) conversationId: string,
    @Body() dto: SendConnectchatMediaUrlDto,
  ) {
    return this.inbox.sendMediaByUrl(user, { conversationId, kind: dto.kind, url: dto.url, caption: dto.caption });
  }

  @Post('conversations/:conversationId/attachments')
  @RequirePermissions(PERMISSIONS.COMM_CONNECTCHAT_WRITE)
  @Auditable({ action: 'comm.connectchat.attachment.create', entityType: 'ConnectchatConversation', extractEntityId: (args) => args[1] as string })
  @ApiOperation({ summary: 'Envia um anexo pela Central para o ConnectChat' })
  async sendAttachment(
    @CurrentUser() user: AuthenticatedUser,
    @Param('conversationId', new ParseUUIDPipe()) conversationId: string,
    @Req() req: FastifyRequest,
  ) {
    const multipartRequest = req as FastifyRequest & {
      isMultipart?: () => boolean;
      file?: () => Promise<{
        filename: string;
        mimetype: string;
        toBuffer: () => Promise<Buffer>;
        fields?: Record<string, { value?: string } | Array<{ value?: string }>>;
      } | undefined>;
    };
    if (typeof multipartRequest.isMultipart === 'function' && !multipartRequest.isMultipart()) {
      throw new BadRequestException('Envie o arquivo como multipart/form-data.');
    }
    if (typeof multipartRequest.file !== 'function') {
      throw new BadRequestException('Upload multipart indisponível no momento.');
    }
    const uploaded = await multipartRequest.file();
    if (!uploaded) throw new BadRequestException('Selecione um arquivo para enviar.');
    const field = (name: string) => {
      const value = (uploaded.fields as Record<string, unknown> | undefined)?.[name];
      const current = Array.isArray(value) ? value[0] : value;
      const raw = (current as { value?: unknown } | undefined)?.value;
      return typeof raw === 'string' ? raw.trim() : '';
    };
    const attachmentKind = field('attachmentKind');
    if (!['IMAGE', 'DOCUMENT', 'AUDIO', 'VIDEO'].includes(attachmentKind)) {
      throw new BadRequestException('O tipo do anexo é inválido.');
    }
    const clientMessageId = field('clientMessageId');
    if (!clientMessageId || clientMessageId.length > 128) throw new BadRequestException('Não foi possível identificar este envio. Tente novamente.');
    return this.inbox.sendAttachment(user, {
      conversationId,
      clientMessageId,
      attachmentKind: attachmentKind as 'IMAGE' | 'DOCUMENT' | 'AUDIO' | 'VIDEO',
      data: await uploaded.toBuffer(),
      filename: uploaded.filename || 'arquivo',
      mimeType: uploaded.mimetype || 'application/octet-stream',
    });
  }

  @Get('attachments/:attachmentId/content')
  @RequirePermissions(PERMISSIONS.COMM_CONNECTCHAT_READ)
  @ApiOperation({ summary: 'Abre um anexo autorizado do ConnectChat' })
  async attachment(
    @Param('attachmentId', new ParseUUIDPipe()) attachmentId: string,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const content = await this.inbox.getAttachment(attachmentId) as { data: Buffer; mimeType: string; filename: string };
    reply.header('Content-Type', content.mimeType);
    reply.header('Content-Length', content.data.length);
    reply.header('Content-Disposition', `inline; filename*=UTF-8''${encodeURIComponent(content.filename)}`);
    reply.header('X-Content-Type-Options', 'nosniff');
    reply.header('Cache-Control', 'private, no-store');
    return new StreamableFile(content.data);
  }

  @Patch('messages/:messageId')
  @RequirePermissions(PERMISSIONS.COMM_CONNECTCHAT_WRITE)
  edit(@CurrentUser() user: AuthenticatedUser, @Param('messageId', new ParseUUIDPipe()) messageId: string, @Body() dto: EditConnectchatMessageDto) {
    return this.inbox.edit(user, messageId, dto.body);
  }

  @Post('conversations/:conversationId/typing')
  @RequirePermissions(PERMISSIONS.COMM_CONNECTCHAT_WRITE)
  setTyping(
    @CurrentUser() user: AuthenticatedUser,
    @Param('conversationId', new ParseUUIDPipe()) conversationId: string,
    @Body() dto: SetConnectchatTypingDto,
  ) {
    return this.inbox.setTyping(user, conversationId, dto.status);
  }

  @Get('conversations/:conversationId/typing')
  @RequirePermissions(PERMISSIONS.COMM_CONNECTCHAT_READ)
  getTyping(@Param('conversationId', new ParseUUIDPipe()) conversationId: string) {
    return this.inbox.getTyping(conversationId);
  }

  @Post('conversations/:conversationId/receipts/read')
  @RequirePermissions(PERMISSIONS.COMM_CONNECTCHAT_WRITE)
  markRead(@CurrentUser() user: AuthenticatedUser, @Param('conversationId', new ParseUUIDPipe()) conversationId: string, @Body() dto: AckConnectchatReceiptDto) {
    return this.inbox.markRead(user, conversationId, dto.sequence);
  }

  @Post('conversations/:conversationId/receipts/delivered')
  @RequirePermissions(PERMISSIONS.COMM_CONNECTCHAT_WRITE)
  markDelivered(@CurrentUser() user: AuthenticatedUser, @Param('conversationId', new ParseUUIDPipe()) conversationId: string, @Body() dto: AckConnectchatReceiptDto) {
    return this.inbox.markDelivered(user, conversationId, dto.sequence);
  }
}
