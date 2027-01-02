import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerModule } from '@nestjs/throttler';
import { validateEnvironment } from './common/env.validation';
import { HttpLoggerMiddleware } from './common/http-logger.middleware';
import { LoadSheddingMiddleware } from './common/load-shedding.middleware';
import { AppThrottlerGuard } from './common/throttle';
import { throttlerOptions } from './common/throttler-storage';
import { LibModule } from './lib/lib.module';
import { RevalidationModule } from './main/revalidation/revalidation.module';
import { AuditModule } from './main/audit/audit.module';
import { AuthModule } from './main/auth/auth.module';
import { HealthModule } from './main/health/health.module';
import { MetricsModule } from './main/metrics/metrics.module';
import { LocationModule } from './main/location/location.module';
import { SettingModule } from './main/setting/setting.module';
import { TeamModule } from './main/team/team.module';
import { IntegrationModule } from './main/integration/integration.module';
import { CategoryModule } from './main/category/category.module';
import { PricingModule } from './main/pricing/pricing.module';
import { ProductTypeModule } from './main/product-type/product-type.module';
import { ProductModule } from './main/product/product.module';
import { CartModule } from './main/cart/cart.module';
import { CouponModule } from './main/coupon/coupon.module';
import { InventoryModule } from './main/inventory/inventory.module';
import { CapacityModule } from './main/capacity/capacity.module';
import { NotificationModule } from './main/notification/notification.module';
import { ReturnsModule } from './main/returns/returns.module';
import { PurchasingModule } from './main/purchasing/purchasing.module';
import { StockTakeModule } from './main/stock-take/stock-take.module';
import { ReviewModule } from './main/review/review.module';
import { QuestionModule } from './main/question/question.module';
import { OccasionModule } from './main/occasion/occasion.module';
import { ReferralModule } from './main/referral/referral.module';
import { DeliveryPromiseModule } from './main/delivery-promise/delivery-promise.module';
import { QuoteModule } from './main/quote/quote.module';
import { BlocklistModule } from './main/blocklist/blocklist.module';
import { BotCheckModule } from './main/bot-check/bot-check.module';
import { StockAlertModule } from './main/stock-alert/stock-alert.module';
import { WishlistModule } from './main/wishlist/wishlist.module';
import { LeadModule } from './main/lead/lead.module';
import { ConsentModule } from './main/consent/consent.module';
import { AbandonedCartModule } from './main/abandoned-cart/abandoned-cart.module';
import { CustomerModule } from './main/customer/customer.module';
import { CampaignModule } from './main/campaign/campaign.module';
import { AnalyticsModule } from './main/analytics/analytics.module';
import { JourneyModule } from './main/journey/journey.module';
import { IndexNowModule } from './main/indexnow/indexnow.module';
import { ReportModule } from './main/report/report.module';
import { ConsoleModule } from './main/console/console.module';
import { ContentModule } from './main/content/content.module';
import { PopupModule } from './main/popup/popup.module';
import { OrderModule } from './main/order/order.module';
import { ShippingModule } from './main/shipping/shipping.module';
import { CollectionModule } from './main/collection/collection.module';
import { UploadModule } from './main/upload/upload.module';
import { UserModule } from './main/user/user.module';
import { PrismaModule } from './prisma/prisma.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnvironment }),
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) =>
        throttlerOptions(config.get<string>('REDIS_URL')),
    }),
    EventEmitterModule.forRoot(),
    ScheduleModule.forRoot(),
    PrismaModule,
    LibModule,
    AuthModule,
    AuditModule,
    RevalidationModule,
    SettingModule,
    LocationModule,
    TeamModule,
    UserModule,
    UploadModule,
    IntegrationModule,
    PricingModule,
    CategoryModule,
    ProductTypeModule,
    ProductModule,
    CollectionModule,
    CartModule,
    CouponModule,
    ShippingModule,
    InventoryModule,
    CapacityModule,
    NotificationModule,
    OrderModule,
    ReturnsModule,
    PurchasingModule,
    StockTakeModule,
    ReviewModule,
    QuestionModule,
    OccasionModule,
    ReferralModule,
    DeliveryPromiseModule,
    QuoteModule,
    BlocklistModule,
    BotCheckModule,
    WishlistModule,
    StockAlertModule,
    LeadModule,
    ConsentModule,
    AbandonedCartModule,
    CustomerModule,
    CampaignModule,
    AnalyticsModule,
    JourneyModule,
    IndexNowModule,
    ReportModule,
    ConsoleModule,
    ContentModule,
    PopupModule,
    HealthModule,
    MetricsModule,
  ],
  providers: [{ provide: APP_GUARD, useClass: AppThrottlerGuard }],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    // The logger wraps everything, so a shed request is still logged and
    // counted (as a 503); shedding is the first thing that does any work.
    consumer
      .apply(HttpLoggerMiddleware, LoadSheddingMiddleware)
      .forRoutes('*path');
  }
}
