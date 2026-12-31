import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { RentalApplicationStatus } from '@prisma/client';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

export class CreateApplicationDto {
  @ApiPropertyOptional({ maxLength: 1000 })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  message?: string;
}

export class UpdateApplicationStatusDto {
  @ApiProperty({
    enum: [RentalApplicationStatus.ACCEPTED, RentalApplicationStatus.REJECTED],
  })
  @IsIn([RentalApplicationStatus.ACCEPTED, RentalApplicationStatus.REJECTED], {
    message: 'status must be either ACCEPTED or REJECTED',
  })
  status: 'ACCEPTED' | 'REJECTED';
}
