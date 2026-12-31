import { Injectable } from '@nestjs/common';
import { ActivityLogService } from '@modules/activity-log/activity-log.service';
import { PrismaService } from '../../prisma/prisma.service';
import {
  SiteSettingsResponse,
  UpdateSiteSettingsDto,
} from './dto/site-settings.dto';

/*
 * Coordonnées publiques du site.
 *
 * Aucune migration : la table `settings` est déjà un magasin clé/valeur
 * générique. Ce service n'ajoute que des clés, toutes préfixées `site.`.
 *
 * C'est le premier usage réel de la colonne `isPublic`, jusqu'ici écrite et
 * jamais lue. Elle est posée à `true` ici et à `false` partout ailleurs, pour
 * que la frontière entre un réglage lisible par tous et un réglage
 * d'administration se voie dans la base et pas seulement dans le code.
 */
const KEYS = {
  phone: 'site.phone',
  whatsapp: 'site.whatsapp',
  email: 'site.email',
  address: 'site.address',
  facebook: 'site.facebook',
  instagram: 'site.instagram',
  x: 'site.x',
  linkedin: 'site.linkedin',
  youtube: 'site.youtube',
  tiktok: 'site.tiktok',
} as const;

type Field = keyof typeof KEYS;

const FIELDS = Object.keys(KEYS) as Field[];

/**
 * Toutes les valeurs par défaut sont vides, et ce n'est pas un oubli : tant
 * qu'un administrateur n'a rien saisi, le pied de page n'affiche rien. Un
 * numéro ou une adresse d'exemple sortis d'ici seraient affichés aux lecteurs
 * comme s'ils étaient vrais.
 */
const DEFAULTS: SiteSettingsResponse = {
  phone: '',
  whatsapp: '',
  email: '',
  address: '',
  facebook: '',
  instagram: '',
  x: '',
  linkedin: '',
  youtube: '',
  tiktok: '',
};

@Injectable()
export class SiteSettingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly activityLog: ActivityLogService,
  ) {}

  async get(): Promise<SiteSettingsResponse> {
    const rows = await this.prisma.setting.findMany({
      where: { settingKey: { in: Object.values(KEYS) } },
    });
    const byKey = new Map(
      rows.map((row) => [row.settingKey, row.settingValue]),
    );

    const result = { ...DEFAULTS };
    for (const field of FIELDS) {
      result[field] = byKey.get(KEYS[field]) ?? DEFAULTS[field];
    }
    return result;
  }

  async update(
    dto: UpdateSiteSettingsDto,
    adminId: string,
  ): Promise<SiteSettingsResponse> {
    const entries = FIELDS.filter((field) => dto[field] !== undefined).map(
      (field) => [KEYS[field], dto[field] as string] as const,
    );

    const previous = await this.prisma.setting.findMany({
      where: { settingKey: { in: entries.map(([key]) => key) } },
    });
    const previousByKey = new Map(
      previous.map((row) => [row.settingKey, row.settingValue]),
    );

    for (const [settingKey, settingValue] of entries) {
      const oldValue = previousByKey.get(settingKey) ?? null;
      if (oldValue === settingValue) continue;

      await this.prisma.setting.upsert({
        where: { settingKey },
        create: {
          settingKey,
          settingValue,
          valueType: 'string',
          isPublic: true,
        },
        update: { settingValue, valueType: 'string', isPublic: true },
      });

      await this.activityLog.record({
        userId: adminId,
        action: 'admin.site-settings.update',
        entityType: 'setting',
        description: `${settingKey} : ${oldValue ?? '(vide)'} → ${settingValue || '(vide)'}`,
        oldValues: { [settingKey]: oldValue },
        newValues: { [settingKey]: settingValue },
      });
    }

    return this.get();
  }
}
