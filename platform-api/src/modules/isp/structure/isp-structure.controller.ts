import { Body, Controller, Get, Param, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { RequirePermissions } from '../../../shared/auth/permissions.decorator';
import { PERMISSIONS } from '../../../shared/permissions.constants';
import { IspStructureService } from './isp-structure.service';
import { IspRadioMonitorService } from './isp-radio-monitor.service';
import { IspStructureSyncService } from './isp-structure-sync.service';
import { IspRadioTicketService } from './isp-radio-ticket.service';
import { IspWhatsappGroupService } from './isp-whatsapp-group.service';

@ApiTags('ISP — Estrutura de rádio')
@ApiBearerAuth()
@Controller('isp/structure')
export class IspStructureController {
  constructor(private readonly structure: IspStructureService, private readonly monitor: IspRadioMonitorService,
    private readonly structureSync: IspStructureSyncService, private readonly tickets: IspRadioTicketService,
    private readonly groups: IspWhatsappGroupService) {}

  @Get('whatsapp/connections')
  @RequirePermissions(PERMISSIONS.ISP_INCIDENTS_READ)
  whatsappConnections() { return this.groups.options(); }

  @Get('whatsapp/groups/:connectionId')
  @RequirePermissions(PERMISSIONS.ISP_INCIDENTS_WRITE)
  whatsappGroups(@Param('connectionId') id: string) { return this.groups.groups(id); }

  @Post('whatsapp/refresh-groups/:connectionId')
  @RequirePermissions(PERMISSIONS.ISP_INCIDENTS_WRITE)
  refreshWhatsappGroups(@Param('connectionId') id: string) { return this.groups.refreshGroups(id); }

  @Post('whatsapp/resolve-group/:connectionId')
  @RequirePermissions(PERMISSIONS.ISP_INCIDENTS_WRITE)
  resolveWhatsappGroup(@Param('connectionId') id: string, @Body() body: Record<string, unknown>) {
    return this.groups.resolveGroup(id, body?.invite);
  }

  @Get('whatsapp/routes/:uispId')
  @RequirePermissions(PERMISSIONS.ISP_INCIDENTS_READ)
  whatsappRoutes(@Param('uispId') id: string) { return this.groups.routes(id); }

  @Post('whatsapp/routes/:uispId')
  @RequirePermissions(PERMISSIONS.ISP_INCIDENTS_WRITE)
  addWhatsappRoute(@Param('uispId') id: string, @Body() body: Record<string, unknown>) {
    return this.groups.add(id, body ?? {});
  }

  @Put('whatsapp/routes/:uispId/:routeId')
  @RequirePermissions(PERMISSIONS.ISP_INCIDENTS_WRITE)
  toggleWhatsappRoute(@Param('uispId') id: string, @Param('routeId') route: string, @Body() body: Record<string, unknown>) {
    return this.groups.toggle(id, route, body?.enabled);
  }

  @Post('whatsapp/test/:uispId/:routeId')
  @RequirePermissions(PERMISSIONS.ISP_INCIDENTS_WRITE)
  testWhatsapp(@Param('uispId') id: string, @Param('routeId') route: string, @Body() body: Record<string, unknown>) {
    return this.groups.test(id, route, body?.confirmed);
  }

  @Post('whatsapp/retry/:uispId/:eventId')
  @RequirePermissions(PERMISSIONS.ISP_INCIDENTS_WRITE)
  retryWhatsapp(@Param('uispId') id: string, @Param('eventId') event: string, @Body() body: Record<string, unknown>) {
    return this.groups.retry(id, event, body?.confirmed, body?.delivered === true);
  }

  @Get('ixc/tickets/config/:uispId')
  @RequirePermissions(PERMISSIONS.ISP_INCIDENTS_READ)
  ticketConfig(@Param('uispId') id: string) { return this.tickets.config(id); }

  @Put('ixc/tickets/config/:uispId')
  @RequirePermissions(PERMISSIONS.ISP_INCIDENTS_WRITE)
  saveTicketConfig(@Param('uispId') id: string, @Body() body: Record<string, unknown>) {
    return this.tickets.save(id, body ?? {});
  }

  @Post('ixc/tickets/process/:uispId')
  @RequirePermissions(PERMISSIONS.ISP_INCIDENTS_WRITE)
  async processTickets(@Param('uispId') id: string) {
    await this.monitor.sync(id);
    await this.tickets.process(id);
    return this.tickets.config(id);
  }

  @Post('ixc/tickets/retry/:uispId/:ticketId')
  @RequirePermissions(PERMISSIONS.ISP_INCIDENTS_WRITE)
  retryTicket(@Param('uispId') id: string, @Param('ticketId') ticketId: string, @Body() body: Record<string, unknown>) {
    return this.tickets.retryCreation(id, ticketId, body?.confirmed);
  }

  @Get('ixc/connections')
  @RequirePermissions(PERMISSIONS.ISP_INCIDENTS_READ)
  ixcConnections() { return this.structureSync.options(); }

  @Get('ixc/options/:ixcId/:kind')
  @RequirePermissions(PERMISSIONS.ISP_INCIDENTS_READ)
  ixcOptions(@Param('ixcId') id: string, @Param('kind') kind: string, @Query('q') q?: string,
    @Query('page') page?: string, @Query('selected') selected?: string) {
    return this.structureSync.lookupOptions(id, kind, q, page, selected);
  }

  @Get('ixc/config/:uispId')
  @RequirePermissions(PERMISSIONS.ISP_INCIDENTS_READ)
  structureConfig(@Param('uispId') id: string) { return this.structureSync.config(id); }

  @Put('ixc/config/:uispId')
  @RequirePermissions(PERMISSIONS.ISP_INCIDENTS_WRITE)
  saveStructureConfig(@Param('uispId') id: string, @Body() body: Record<string, unknown>) {
    return this.structureSync.save(id, body ?? {});
  }

  @Get('connections')
  @RequirePermissions(PERMISSIONS.ISP_INCIDENTS_READ)
  connections() { return this.structure.listConnections(); }

  @Get('devices/:connectionId/:deviceId/diagnostics')
  @RequirePermissions(PERMISSIONS.ISP_INCIDENTS_READ)
  deviceDiagnostics(@Param('connectionId') id: string, @Param('deviceId') deviceId: string,
    @Query('stations') stations?: string) {
    return this.structure.deviceDiagnostics(id, deviceId, stations === 'true');
  }

  @Get('monitor/:connectionId')
  @RequirePermissions(PERMISSIONS.ISP_INCIDENTS_READ)
  dashboard(@Param('connectionId') id: string, @Query('status') status?: string, @Query('page') page?: string) {
    return this.monitor.dashboard(id, status, page);
  }

  @Post('sync/:connectionId')
  @RequirePermissions(PERMISSIONS.ISP_INCIDENTS_WRITE)
  sync(@Param('connectionId') id: string) { return this.monitor.sync(id); }

  @Post('monitor/:connectionId/incidents/:incidentId/close')
  @RequirePermissions(PERMISSIONS.ISP_INCIDENTS_WRITE)
  closeUnconfirmed(@Param('connectionId') id: string, @Param('incidentId') incidentId: string,
    @Body() body: Record<string, unknown>) {
    return this.monitor.closeUnconfirmed(id, incidentId, body?.confirmed);
  }

  @Get(':connectionId')
  @RequirePermissions(PERMISSIONS.ISP_INCIDENTS_READ)
  analyze(@Param('connectionId') id: string) { return this.structure.analyze(id); }

}
