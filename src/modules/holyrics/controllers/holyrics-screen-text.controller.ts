import { Controller, Get } from '@nestjs/common';
import type { ScreenTextStatus } from '../interfaces/screen-text.interface';
import { HolyricsStageViewService } from '../services/holyrics-stage-view.service';

@Controller('api/holyrics/screen-text')
export class HolyricsScreenTextController {
  constructor(private readonly stageViewService: HolyricsStageViewService) {}

  @Get()
  getScreenText(): ScreenTextStatus {
    return this.stageViewService.getStatus();
  }
}
