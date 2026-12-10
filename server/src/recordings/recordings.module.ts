import { Module } from '@nestjs/common';
import { RecordingsPurgeService } from './recordings-purge.service.js';
import { RecordingsController } from './recordings.controller.js';
import { RecordingsService } from './recordings.service.js';

@Module({
  controllers: [RecordingsController],
  providers: [RecordingsService, RecordingsPurgeService],
})
export class RecordingsModule {}
