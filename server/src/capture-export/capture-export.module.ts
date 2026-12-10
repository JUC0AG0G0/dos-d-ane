import { Module } from '@nestjs/common';
import { CaptureExportController } from './capture-export.controller.js';
import { CaptureExportService } from './capture-export.service.js';

/** Export admin des captures dans le format commun, pour croiser et réanalyser. */
@Module({
  controllers: [CaptureExportController],
  providers: [CaptureExportService],
})
export class CaptureExportModule {}
