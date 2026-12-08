import { Module } from '@nestjs/common';
import { AuthModule } from '@modules/auth/auth.module';
import { SystemController } from './system.controller';
import { SystemService } from './system.service';

@Module({
  imports: [AuthModule],
  controllers: [SystemController],
  providers: [SystemService],
})
export class SystemModule {}
