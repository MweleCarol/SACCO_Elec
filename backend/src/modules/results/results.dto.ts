import { ResultStatus } from "@prisma/client";

export interface ResultDto {
  id: string;
  positionId: string;
  positionName: string;
  candidateId: string;
  candidateName: string;
  voteCount: number;
  isWinner: boolean;
  // Tied for the last seat of the position: nobody tied is declared elected;
  // officials resolve it under the SACCO's by-laws.
  tiedForSeat: boolean;
  seats: number;
  status: ResultStatus;
  computedAt: Date; // when the votes were counted
  publishedAt: Date | null;
}


export interface TurnoutDto {
  votesCast: number;
  // null for elections closed before the eligible-voter count was recorded.
  eligibleVoters: number | null;
  turnoutPercent: number | null; // one decimal place
  // true while voting is still open: the numbers are still changing.
  isLive: boolean;
}