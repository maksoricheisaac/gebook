import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Query,
  Req,
  Res,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { CurrentUser } from '@modules/auth/decorators/current-user.decorator';
import { AuthGuard } from '@modules/auth/guards/auth.guard';
import type { AuthenticatedUser } from '@modules/auth/auth.types';
import type {
  DownloadableFile,
  LibraryDownloadResponse,
  LibraryEntryResponse,
} from './dto/library.response';
import { ListDownloadsQuery } from './dto/list-downloads.query';
import { ListLibraryQuery } from './dto/list-library.query';
import { LibraryService } from './library.service';

/**
 * Bibliothèque du lecteur.
 *
 * Le fichier d'un ouvrage n'est jamais servi par une route statique : il ne sort
 * que d'ici, après contrôle de propriété, de statut et de quota (règle n° 19).
 * `storage/private` n'est raccordé à aucun `ServeStaticModule`.
 */
@ApiTags('library')
@Controller('library')
@UseGuards(AuthGuard)
export class LibraryController {
  constructor(private readonly library: LibraryService) {}

  @Get()
  list(
    @Query() query: ListLibraryQuery,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<{
    data: LibraryEntryResponse[];
    meta: { page: number; perPage: number; total: number; totalPages: number };
  }> {
    return this.library.listForUser(user.id, query);
  }

  /**
   * Historique des téléchargements (tâche B2).
   *
   * **Déclarée avant `:id/download`** : Nest résout les routes dans l'ordre de
   * déclaration, et plus bas `downloads` serait pris pour un `:id`, que
   * `ParseUUIDPipe` refuserait par un 400.
   */
  @Get('downloads')
  listDownloads(
    @Query() query: ListDownloadsQuery,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<{
    data: LibraryDownloadResponse[];
    meta: { page: number; perPage: number; total: number; totalPages: number };
  }> {
    return this.library.listDownloadsForUser(user.id, query);
  }

  @Get(':id/download')
  async download(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    const file = await this.library.download(id, user.id, {
      ipAddress: request.ip,
      userAgent: request.headers['user-agent'],
    });

    return sendAsAttachment(file, response);
  }
}

/**
 * `Content-Disposition: attachment` : le fichier est enregistré, jamais affiché
 * dans le navigateur — un PDF ouvert dans un onglet se partage d'un clic.
 */
export function sendAsAttachment(
  file: DownloadableFile,
  response: Response,
): StreamableFile {
  response.set({
    'Content-Type': file.mimeType,
    'Content-Disposition': `attachment; filename="${file.fileName}"`,
    'Content-Length': String(file.buffer.length),
    // Un fichier acheté ne doit rester ni dans un cache partagé ni sur disque.
    'Cache-Control': 'private, no-store',
  });

  return new StreamableFile(file.buffer);
}

/**
 * `Content-Disposition: inline` : réservé aux extraits gratuits (brief §2)
 * — un visiteur doit pouvoir lire l'extrait directement dans son navigateur
 * plutôt que se voir imposer un téléchargement pour une simple lecture.
 * Jamais utilisée pour un fichier acheté (`sendAsAttachment` ci-dessus,
 * inchangée) : un extrait est public par nature, un achat ne l'est pas.
 */
export function sendInline(
  file: DownloadableFile,
  response: Response,
): StreamableFile {
  response.set({
    'Content-Type': file.mimeType,
    'Content-Disposition': `inline; filename="${file.fileName}"`,
    'Content-Length': String(file.buffer.length),
    'Cache-Control': 'public, max-age=3600',
  });

  return new StreamableFile(file.buffer);
}
