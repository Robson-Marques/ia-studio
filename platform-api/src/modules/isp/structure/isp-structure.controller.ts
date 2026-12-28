import { Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { RequirePermissions } from '../../../shared/auth/permissions.decorator';
import { PERMISSIONS } from '../../../shared/permissions.constants';
import { IspStructureService } from './isp-structure.service';
import { IspRadioMonitorService } from './isp-radio-monitor.service';

@ApiTags('ISP — Estrutura de rádio')
@ApiBearerAuth()
@Controller('isp/structure')
export class IspStructureController {
  constructor(private readonly structure: IspStructureService, private readonly monitor: IspRadioMonitorService) {}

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
