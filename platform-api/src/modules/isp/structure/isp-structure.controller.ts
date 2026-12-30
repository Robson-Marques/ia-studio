import { Body, Controller, Get, Param, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { RequirePermissions } from '../../../shared/auth/permissions.decorator';
import { PERMISSIONS } from '../../../shared/permissions.constants';
import { IspStructureService } from './isp-structure.service';
import { IspRadioMonitorService } from './isp-radio-monitor.service';
import { IspStructureSyncService } from './isp-structure-sync.service';

@ApiTags('ISP — Estrutura de rádio')
@ApiBearerAuth()
@Controller('isp/structure')
export class IspStructureController {
  constructor(private readonly structure: IspStructureService, private readonly monitor: IspRadioMonitorService,
    private readonly structureSync: IspStructureSyncService) {}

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

  @Get('monitor/:connectionId')
  @RequirePermissions(PERMISSIONS.ISP_INCIDENTS_READ)
  dashboard(@Param('connectionId') id: string, @Query('status') status?: string, @Query('page') page?: string) {
    return this.monitor.dashboard(id, status, page);
  }

  @Post('sync/:connectionId')
  @RequirePermissions(PERMISSIONS.ISP_INCIDENTS_WRITE)
  sync(@Param('connectionId') id: string) { return this.monitor.sync(id); }

  @Get(':connectionId')
  @RequirePermissions(PERMISSIONS.ISP_INCIDENTS_READ)
  analyze(@Param('connectionId') id: string) { return this.structure.analyze(id); }

}
