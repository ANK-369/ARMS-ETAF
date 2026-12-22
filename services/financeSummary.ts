import { AppData, Manpower, IncomeItem, Expense, Refund, Subsidy, Transfer, ManpowerType } from '../types';
import { ETHIOPIAN_MONTHS, isSameMonth } from './ethiopianDate';
import { isManpowerInMonth } from './db';

export interface MonthlyFinanceSummary {
  monthlyManpower: Manpower[];
  thisMonthIncomeItems: IncomeItem[];
  thisMonthExpenses: Expense[];
  thisMonthRefunds: Refund[];
  thisMonthSubsidies: Subsidy[];
  thisMonthTransfers: Transfer[];
  manpowerMonthlyTotal: number;
  incomeItemsMonthlyTotal: number;
  subsidiesMonthlyTotal: number;
  transfersMonthlyTotal: number;
  totalIncome: number;
  marketCost: number;
  wageCost: number;
  otherCost: number;
  refundCost: number;
  totalExpense: number;
  moneyInHand: number;
}

export const getManpowerAmount = (m: Manpower): number => {
  let amt = Number(m.amount);
  if (!amt) {
    if (m.type === ManpowerType.PAYROLL || m.type === ManpowerType.FULL_CASH) amt = 3000;
    else if (m.type === ManpowerType.HALF_CASH) amt = 1500;
    else amt = 3000;
  }
  return amt;
};

export const calculateMonthlyFinanceSummary = (
  data: AppData,
  selectedYear: string,
  selectedMonth: string
): MonthlyFinanceSummary => {
  const filterDatePrefix = `${selectedYear}-${selectedMonth}`;

  const monthlyManpower = data.manpower.filter(m => isManpowerInMonth(m, selectedYear, selectedMonth));
  const thisMonthIncomeItems = data.incomeItems.filter(i => isSameMonth(i.date, `${filterDatePrefix}-01`));
  const thisMonthExpenses = data.expenses.filter(e => isSameMonth(e.date, `${filterDatePrefix}-01`));
  const thisMonthRefunds = data.refunds.filter(r => isSameMonth(r.stopDate, `${filterDatePrefix}-01`));
  const thisMonthSubsidies = data.subsidies.filter(s => isSameMonth(s.date, `${filterDatePrefix}-01`));

  const selectedMonthIndex = parseInt(selectedMonth) - 1;
  const selectedMonthName = ETHIOPIAN_MONTHS[selectedMonthIndex];
  const thisMonthTransfers = data.transfers.filter(t => t.dateTo === selectedMonthName);

  const manpowerMonthlyTotal = monthlyManpower.reduce((acc, m) => acc + getManpowerAmount(m), 0);

  const incomeItemsMonthlyTotal = thisMonthIncomeItems.reduce(
    (acc, i) => acc + (Number(i.amount || 0) * Number(i.singlePrice || 0)),
    0
  );
  const subsidiesMonthlyTotal = thisMonthSubsidies
    .filter(s => s.type === 'Financial')
    .reduce((acc, s) => acc + (Number(s.amount) || 0), 0);
  const transfersMonthlyTotal = thisMonthTransfers.reduce((acc, t) => acc + (Number(t.amount) || 0), 0);

  const totalIncome =
    manpowerMonthlyTotal + incomeItemsMonthlyTotal + subsidiesMonthlyTotal + transfersMonthlyTotal;

  const marketCost = thisMonthExpenses.reduce(
    (acc, e) => (e.category === 'Market' ? Number(acc) + Number(e.amount) * Number(e.singlePrice || 0) : Number(acc)),
    0
  );
  const wageCost = thisMonthExpenses.reduce(
    (acc, e) => (e.category === 'Wage' ? Number(acc) + Number(e.amount) : Number(acc)),
    0
  );
  const otherCost = thisMonthExpenses.reduce(
    (acc, e) => (e.category === 'Other' ? Number(acc) + Number(e.amount) : Number(acc)),
    0
  );
  const refundCost = thisMonthRefunds.reduce((acc, r) => Number(acc) + Number(r.amount), 0);

  const totalExpense = marketCost + wageCost + otherCost + refundCost;
  const moneyInHand = totalIncome - totalExpense;

  return {
    monthlyManpower,
    thisMonthIncomeItems,
    thisMonthExpenses,
    thisMonthRefunds,
    thisMonthSubsidies,
    thisMonthTransfers,
    manpowerMonthlyTotal,
    incomeItemsMonthlyTotal,
    subsidiesMonthlyTotal,
    transfersMonthlyTotal,
    totalIncome,
    marketCost,
    wageCost,
    otherCost,
    refundCost,
    totalExpense,
    moneyInHand
  };
};
