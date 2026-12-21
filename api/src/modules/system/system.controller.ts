import {
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { AuthGuard } from '@modules/auth/guards/auth.guard';
import { RolesGuard } from '@modules/auth/guards/roles.guard';
import { Roles } from '@modules/auth/decorators/roles.decorator';
import { CurrentUser } from '@modules/auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '@modules/auth/auth.types';
import { SystemService } from './system.service';

@ApiTags('system')
@Controller('system')
@UseGuards(AuthGuard, RolesGuard)
export class SystemController {
  constructor(private readonly system: SystemService) {}

  @Post('wipe')
  @Roles('admin')
  @HttpCode(HttpStatus.NO_CONTENT)
  async wipePlatform(@CurrentUser() user: AuthenticatedUser): Promise<void> {
    await this.system.wipePlatform(user.id);
  }
}
