import { Module } from '@nestjs/common';
import { ActivityLogModule } from '@modules/activity-log/activity-log.module';
import { AuthModule } from '@modules/auth/auth.module';
import { FilesModule } from '@modules/files/files.module';
import { MailModule } from '@modules/mail/mail.module';
import { PreviewModule } from '@modules/preview/preview.module';
import { TenantsModule } from '@modules/tenants/tenants.module';
import { AdminAuthorsController } from './admin/admin-authors.controller';
import { AdminAuthorsService } from './admin/admin-authors.service';
import { AdminCategoriesController } from './admin/admin-categories.controller';
import { AdminCategoriesService } from './admin/admin-categories.service';
import { AdminFeaturedWorksService } from './admin/admin-featured-works.service';
import { AdminWorkFormatsService } from './admin/admin-work-formats.service';
import { AdminWorksController } from './admin/admin-works.controller';
import { AdminWorksService } from './admin/admin-works.service';
import { AuthorsService } from './authors.service';
import { CatalogController } from './catalog.controller';
import { CategoriesService } from './categories.service';
import { WorksService } from './works.service';

/**
 * Auteurs, catégories, œuvres et formats dans un seul module : ces entités se lisent
 * et s'éditent ensemble. Quatre modules séparés produiraient des imports croisés
 * permanents sans rien apporter.
 *
 * Les contrôleurs `admin/*` partagent le module : ce sont les mêmes entités, avec
 * des routes et des guards différents, pas un domaine différent (audit §28).
 */
@Module({
  imports: [
    AuthModule,
    FilesModule,
    TenantsModule,
    MailModule,
    PreviewModule,
    ActivityLogModule,
  ],
  controllers: [
    CatalogController,
    AdminCategoriesController,
    AdminAuthorsController,
    AdminWorksController,
  ],
  providers: [
    WorksService,
    AuthorsService,
    CategoriesService,
    AdminCategoriesService,
    AdminAuthorsService,
    AdminWorksService,
    AdminFeaturedWorksService,
    AdminWorkFormatsService,
  ],
})
export class CatalogModule {}
