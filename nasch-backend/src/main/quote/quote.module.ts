import { Module } from '@nestjs/common';
import { CartModule } from 'src/main/cart/cart.module';
import { LeadModule } from 'src/main/lead/lead.module';
import { OrderModule } from 'src/main/order/order.module';
import { QuoteController } from './quote.controller';
import { QuoteRepository } from './quote.repository';
import { QuoteService } from './quote.service';

@Module({
  imports: [CartModule, LeadModule, OrderModule],
  controllers: [QuoteController],
  providers: [QuoteService, QuoteRepository],
})
export class QuoteModule {}
