/**
 * Only a deliverable place takes addresses and orders. A thana is deliverable
 * when it and its district, division and country are all active.
 */
export interface PlaceChain {
  isActive: boolean;
  district: {
    isActive: boolean;
    division: { isActive: boolean; country: { isActive: boolean } };
  };
}

export const isDeliverable = (thana: PlaceChain) =>
  thana.isActive &&
  thana.district.isActive &&
  thana.district.division.isActive &&
  thana.district.division.country.isActive;
