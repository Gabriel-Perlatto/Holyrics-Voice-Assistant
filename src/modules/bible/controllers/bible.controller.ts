import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
} from '@nestjs/common';
import type {
  BibleBooksResponse,
  BibleChaptersResponse,
  BibleSelectionResponse,
  BibleVersesResponse,
  BibleVersionChange,
  BibleVersionsResponse,
} from '../interfaces/bible-content.interface';
import type {
  BibleBookParamsDto,
  BibleChapterParamsDto,
} from '../dto/bible-route-params.dto';
import type { SelectBiblePassageDto } from '../dto/select-bible-passage.dto';
import { BibleService } from '../services/bible.service';
import { BibleVersionService } from '../services/bible-version.service';

@Controller('api/bible')
export class BibleController {
  constructor(
    private readonly bibleService: BibleService,
    private readonly versionService: BibleVersionService,
  ) {}

  @Get('versions')
  getVersions(): Promise<BibleVersionsResponse> {
    return this.bibleService.getVersions();
  }

  @Put('versions/visible')
  async setVisibleVersions(
    @Body() input: { versionIds?: unknown },
  ): Promise<BibleVersionsResponse> {
    await this.versionService.setVisible(input?.versionIds);
    return this.bibleService.getVersions();
  }

  @Post('version')
  @HttpCode(HttpStatus.OK)
  changeVersion(
    @Body() input: { versionId?: unknown },
  ): Promise<BibleVersionChange> {
    return this.versionService.change(input?.versionId, 'manual');
  }

  @Get('books')
  getBooks(): BibleBooksResponse {
    return this.bibleService.getBooks();
  }

  @Get('books/:book/chapters')
  getChapters(
    @Param() params: BibleBookParamsDto,
  ): BibleChaptersResponse {
    return this.bibleService.getChapters(params.book);
  }

  @Get('books/:book/chapters/:chapter/verses')
  getVerses(
    @Param() params: BibleChapterParamsDto,
  ): BibleVersesResponse {
    return this.bibleService.getVerses(params.book, params.chapter);
  }

  @Post('selection')
  @HttpCode(HttpStatus.OK)
  selectPassage(
    @Body() input: SelectBiblePassageDto,
  ): Promise<BibleSelectionResponse> {
    return this.bibleService.selectPassage(input);
  }
}
