import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength, MinLength } from 'class-validator';

export class DeleteAccountDto {
  @ApiProperty({ description: 'Mot de passe actuel, pour confirmer' })
  @IsString()
  @MinLength(1, { message: 'Mot de passe requis' })
  @MaxLength(128)
  password: string;
}
