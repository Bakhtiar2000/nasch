import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

/** What a browser may report. Money and leads are recorded by the server. */
export const BROWSER_EVENTS = [
  'page_view',
  'view_item_list',
  'view_item',
  'search',
  'select_item',
  'add_to_wishlist',
  'add_to_cart',
  'remove_from_cart',
  'view_cart',
  'begin_checkout',
  'add_shipping_info',
  'add_payment_info',
  // D-114: attention on a page. Several per page view, batched with the rest.
  'scroll',
  'user_engagement',
  // D-117: Coco's greeting was shown, its button used, or Coco was hushed.
  // `listName` carries which greeting (the stage). First-party only.
  'coco_shown',
  'coco_clicked',
  'coco_hushed',
] as const;
export type BrowserEvent = (typeof BROWSER_EVENTS)[number];

const BROWSER_ID = /^[0-9a-f]{32}$/;

export const SCROLL_STEPS = [25, 50, 75, 90] as const;
/** One engagement piece covers at most this much visible time. */
export const MAX_ENGAGED_SECONDS = 1800;

export class TouchDto {
  @IsOptional() @IsString() @MaxLength(200) source?: string;
  @IsOptional() @IsString() @MaxLength(200) medium?: string;
  @IsOptional() @IsString() @MaxLength(200) campaign?: string;
  @IsOptional() @IsString() @MaxLength(200) content?: string;
  @IsOptional() @IsString() @MaxLength(200) term?: string;
  @IsOptional() @IsString() @MaxLength(2000) referrer?: string;
  @IsOptional() @IsString() @MaxLength(2000) landingPath?: string;
  @IsOptional() @IsString() @MaxLength(40) at?: string;
}

/** Sent with the order: who this browser is and how it got here. */
export class AttributionDto {
  @IsOptional() @Matches(BROWSER_ID) visitorId?: string;
  @IsOptional() @Matches(BROWSER_ID) sessionId?: string;
  @IsOptional() @ValidateNested() @Type(() => TouchDto) first?: TouchDto;
  @IsOptional() @ValidateNested() @Type(() => TouchDto) last?: TouchDto;
}

export class BrowserEventDto {
  @IsIn(BROWSER_EVENTS) name: BrowserEvent;
  @IsOptional() @IsString() @MaxLength(2000) path?: string;
  @IsOptional() @IsIn(['bn', 'en']) locale?: 'bn' | 'en';
  @IsOptional() @IsUUID() productId?: string;
  @IsOptional() @IsInt() @Min(1) @Max(999) quantity?: number;
  @IsOptional() @IsString() @MaxLength(100) searchTerm?: string;
  @IsOptional() @IsString() @MaxLength(100) listName?: string;
  /** `scroll` only: how far down the page, in steps. */
  @IsOptional() @IsIn(SCROLL_STEPS) scrollPercent?: number;
  /** `user_engagement` only: seconds the page was on screen since the last piece. */
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(MAX_ENGAGED_SECONDS)
  engagedSeconds?: number;
}

/** A signed-in customer's browser says which visitor id it carries (D-114). */
export class IdentifyDto {
  @Matches(BROWSER_ID) visitorId: string;
}

export class EventBatchDto {
  @Matches(BROWSER_ID) visitorId: string;
  @Matches(BROWSER_ID) sessionId: string;
  /** The session's last touch, stamped on every event for funnel filters. */
  @IsOptional() @ValidateNested() @Type(() => TouchDto) touch?: TouchDto;
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => BrowserEventDto)
  events: BrowserEventDto[];
}

/** One page-speed measure from a real visit (D-86). No ids, no address. */
export class WebVitalDto {
  @IsIn(['LCP', 'INP', 'CLS', 'FCP', 'TTFB'])
  name: 'LCP' | 'INP' | 'CLS' | 'FCP' | 'TTFB';
  @Type(() => Number) @IsNumber() value: number;
  /** A route pattern such as /product/[slug]; unknown ones count as "other". */
  @IsString() @MaxLength(40) route: string;
  @IsIn(['MOBILE', 'DESKTOP']) device: 'MOBILE' | 'DESKTOP';
}

export class WebVitalBatchDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => WebVitalDto)
  samples: WebVitalDto[];
}
