import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { RecommendQueryDto } from './dto/recommend-query.dto.js';
import { RecommendationsService } from './recommendations.service.js';

@ApiTags('recommendations')
@Controller('recommendations')
export class RecommendationsController {
  constructor(private readonly recommendationsService: RecommendationsService) {}

  @Get()
  @ApiOperation({
    summary: 'Deterministic explainable property recommendations (no black-box AI)',
  })
  recommend(@Query() query: RecommendQueryDto) {
    return this.recommendationsService.recommend(query);
  }
}
