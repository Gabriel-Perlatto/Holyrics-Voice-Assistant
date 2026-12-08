import { Module } from '@nestjs/common';
import { HolyricsModule } from '../holyrics/holyrics.module';
import { SettingsModule } from '../settings/settings.module';
import { BibleController } from './controllers/bible.controller';
import { BibleNavigationController } from './controllers/bible-navigation.controller';
import { BIBLE_CONTENT_PROVIDER } from './interfaces/bible-content-provider.interface';
import { LocalBibleContentProvider } from './providers/local-bible-content.provider';
import { BibleContextService } from './services/bible-context.service';
import { BibleNavigationService } from './services/bible-navigation.service';
import { BibleScreenSyncService } from './services/bible-screen-sync.service';
import { BibleService } from './services/bible.service';
import { BibleVersionService } from './services/bible-version.service';
import { BookAliasService } from './services/book-alias.service';

@Module({
  imports: [HolyricsModule, SettingsModule],
  controllers: [BibleController, BibleNavigationController],
  providers: [
    LocalBibleContentProvider,
    {
      provide: BIBLE_CONTENT_PROVIDER,
      useExisting: LocalBibleContentProvider,
    },
    BookAliasService,
    BibleContextService,
    BibleNavigationService,
    BibleService,
    BibleVersionService,
    BibleScreenSyncService,
  ],
  exports: [
    BibleService,
    BibleContextService,
    BibleNavigationService,
    BibleVersionService,
  ],
})
export class BibleModule {}
