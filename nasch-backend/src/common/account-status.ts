import { HttpException, HttpStatus } from '@nestjs/common';

/**
 * Whether an account may be used — signing in, refreshing, resetting a
 * password, or making any authenticated request.
 *
 * Only BLOCKED was ever refused. The console's one user-status control is a
 * switch between ACTIVE and INACTIVE, so "deactivating" someone there changed
 * a badge and nothing else: an INACTIVE account signed in as normal
 * (docs/qa/FINDINGS.md Q51). Anything that is not ACTIVE is refused now, in
 * every path, from this one function — five hand-written copies of "is it
 * BLOCKED?" is how the others were missed.
 *
 * Takes a string as well as the enum because the guard reads the raw row.
 */
export function assertAccountUsable(status: string) {
  if (status === 'BLOCKED') {
    throw new HttpException('This user is blocked!', HttpStatus.FORBIDDEN);
  }
  if (status !== 'ACTIVE') {
    throw new HttpException(
      'This account is not active. Please contact the shop if you think this is a mistake.',
      HttpStatus.FORBIDDEN,
    );
  }
}
