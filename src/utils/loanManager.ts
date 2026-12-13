import { ClubLoan } from '../types';
import { getLeagueScaledVal } from '../data/gameConstants';

export interface LoanTermOption {
  termYears: 10 | 15 | 25;
  interestRate: number; // e.g. 0.035 for 3.5%
  annualPayment: number;
  totalRepayment: number;
  totalInterest: number;
}

export const getBaseLoanPrincipal = (tier: number = 1, country: string = 'GER'): number => {
  const baseMap: Record<number, number> = {
    1: 5000000,
    2: 2500000,
    3: 1200000,
    4: 600000,
    5: 350000,
    6: 250000,
  };
  const base = baseMap[tier] || 500000;
  return getLeagueScaledVal(tier, base, country);
};

export const calculateLoanTerms = (principal: number): Record<10 | 15 | 25, LoanTermOption> => {
  const terms: Array<{ termYears: 10 | 15 | 25; interestRate: number }> = [
    { termYears: 10, interestRate: 0.035 },
    { termYears: 15, interestRate: 0.045 },
    { termYears: 25, interestRate: 0.055 },
  ];

  const result = {} as Record<10 | 15 | 25, LoanTermOption>;

  terms.forEach(({ termYears, interestRate }) => {
    // Standard commercial amortization (simplified linear APR formulation for sports management sim)
    const totalInterest = Math.round(principal * interestRate * termYears);
    const totalRepayment = principal + totalInterest;
    const annualPayment = Math.round(totalRepayment / termYears);

    result[termYears] = {
      termYears,
      interestRate,
      annualPayment,
      totalRepayment,
      totalInterest,
    };
  });

  return result;
};

export const createClubLoan = (
  principal: number,
  termYears: 10 | 15 | 25,
  currentYear: number
): ClubLoan => {
  const terms = calculateLoanTerms(principal)[termYears];
  return {
    id: `loan_${Date.now()}_${termYears}y`,
    principal,
    remainingBalance: terms.totalRepayment,
    termYears,
    yearsRemaining: termYears,
    interestRate: terms.interestRate,
    annualPayment: terms.annualPayment,
    totalRepayment: terms.totalRepayment,
    takenInYear: currentYear,
  };
};

export interface EarlyPayoffQuote {
  /** Proportional unearned-interest rebate rate in [0, 0.08] */
  rebateRate: number;
  /** Cash required to retire 100% of remaining balance */
  fullPayoffCost: number;
  /** Unearned interest saved on a 100% payoff */
  fullPayoffSavings: number;
  /** Effective debt cleared for a given partial cash payment */
  calcDebtCleared: (cashPayment: number) => {
    effectiveDebtCleared: number;
    rebateBonus: number;
  };
}

/**
 * Computes a fair, exploit-free early loan settlement quote.
 * Rebate scales strictly with remaining unearned interest (50% of remaining interest share, capped at 8%)
 * and uses the exact same effective rate for full and partial payments so neither is an arbitrage exploit.
 */
export const calculateEarlyPayoffQuote = (loan: Pick<ClubLoan, 'remainingBalance' | 'yearsRemaining' | 'interestRate'>): EarlyPayoffQuote => {
  const remainingBal = Math.max(0, Math.round(loan.remainingBalance || 0));
  const yearsRem = Math.max(1, loan.yearsRemaining || 1);
  const annualRate = Math.max(0.01, loan.interestRate || 0.035);

  // Share of remaining balance that represents unaccrued future interest
  const unearnedInterestShare = (annualRate * yearsRem) / (1 + annualRate * yearsRem);
  // Grant 50% of remaining unaccrued interest back as an early settlement rebate, capped at 8%
  const rebateRate = Math.min(0.08, Math.max(0, Math.round(unearnedInterestShare * 0.5 * 1000) / 1000));

  const fullPayoffCost = Math.max(0, Math.round(remainingBal * (1 - rebateRate)));
  const fullPayoffSavings = Math.max(0, remainingBal - fullPayoffCost);

  const calcDebtCleared = (cashPayment: number) => {
    const cleanCash = Math.max(0, Math.round(cashPayment));
    if (cleanCash >= fullPayoffCost && remainingBal > 0) {
      return {
        effectiveDebtCleared: remainingBal,
        rebateBonus: fullPayoffSavings,
      };
    }
    // Exact inverse of (1 - rebateRate) so partial & full payments yield identical effective savings per euro
    const effectiveDebtCleared = Math.min(
      remainingBal,
      Math.round(cleanCash / Math.max(0.5, 1 - rebateRate))
    );
    const rebateBonus = Math.max(0, effectiveDebtCleared - cleanCash);
    return { effectiveDebtCleared, rebateBonus };
  };

  return {
    rebateRate,
    fullPayoffCost,
    fullPayoffSavings,
    calcDebtCleared,
  };
};

/**
 * Computes fair consolidated loan terms when an arena syndicate deal refinances an existing active loan.
 * Applies proportional term-extension interest if the old loan is stretched over additional years.
 */
export const calculateConsolidatedArenaLoan = (
  existingLoan: ClubLoan | null | undefined,
  newPrincipal: number,
  newTotalRepayment: number,
  newTermYears: 10 | 15 | 25,
  newInterestRate: number
): {
  combinedPrincipal: number;
  combinedTotalRepayment: number;
  combinedAnnualPayment: number;
  combinedMonthlyPayment: number;
  refinanceFee: number;
} => {
  const existingRemaining = existingLoan ? Math.max(0, Math.round(existingLoan.remainingBalance || 0)) : 0;
  const extraYears = existingLoan ? Math.max(0, newTermYears - (existingLoan.yearsRemaining || 0)) : 0;
  // Fair refinancing carrying charge when stretching an existing balance over more years
  const refinanceFee = existingRemaining > 0 && extraYears > 0
    ? Math.round(existingRemaining * Math.min(0.35, extraYears * Math.max(0.015, newInterestRate * 0.45)))
    : 0;

  const combinedPrincipal = Math.round(newPrincipal + existingRemaining);
  const combinedTotalRepayment = Math.round(newTotalRepayment + existingRemaining + refinanceFee);
  const combinedAnnualPayment = Math.max(1000, Math.round(combinedTotalRepayment / newTermYears));
  const combinedMonthlyPayment = Math.round(combinedAnnualPayment / 12);

  return {
    combinedPrincipal,
    combinedTotalRepayment,
    combinedAnnualPayment,
    combinedMonthlyPayment,
    refinanceFee,
  };
};

