import { Controller, Get } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { SiteSettingsService } from './site-settings.service';
import type { SiteSettingsResponse } from './dto/site-settings.dto';

/*
 * Lecture publique des coordonnées du site.
 *
 * C'est la **seule** route de réglages ouverte sans authentification, et elle
 * l'est parce que ce qu'elle renvoie est destiné à être affiché en pied de
 * page de chaque page publique. Elle n'expose que les dix clés `site.*`
 * listées par le service : ni le modèle économique, ni les réglages d'aperçu,
 * ni aucune autre entrée de la table `settings` ne peut sortir par ici.
 *
 * L'écriture reste réservée aux administrateurs de la plateforme, dans
 * `AdminSiteSettingsController`.
 */
@ApiTags('settings')
@Controller('site-settings')
export class SiteSettingsController {
  constructor(private readonly settings: SiteSettingsService) {}

  @Get()
  get(): Promise<SiteSettingsResponse> {
    return this.settings.get();
  }
}
