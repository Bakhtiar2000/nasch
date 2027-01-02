import { Matches } from 'class-validator';

/** A browser's own visitor id (D-114): 32 random hex characters. */
export class GuestJourneyDto {
  @Matches(/^[0-9a-f]{32}$/) visitorId: string;
}
